package com.csrflab.lab;

import com.csrflab.banking.Account;
import com.csrflab.banking.AccountRepository;
import com.csrflab.common.LabSettingsService;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockCookie;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"lab", "test"})
class CsrfProtectionMechanismsTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private LabSettingsService labSettingsService;

    @BeforeEach
    void resetState() {
        setBalance("ACC-ALICE-001", new BigDecimal("10000.00"));
        setBalance("ACC-BOB-001", new BigDecimal("5000.00"));
        setBalance("ACC-MALLORY-001", new BigDecimal("1000.00"));
        labSettingsService.setAllowMissingReferer(false);
        labSettingsService.setFetchMetadataFallbackToOrigin(false);
    }

    @AfterEach
    void cleanupFlags() {
        labSettingsService.setAllowMissingReferer(false);
        labSettingsService.setFetchMetadataFallbackToOrigin(false);
    }

    private void setBalance(String accNum, BigDecimal amount) {
        Account acc = accountRepository.findByAccountNumber(accNum).orElseThrow();
        acc.setBalance(amount);
        accountRepository.save(acc);
    }

    private MockHttpSession login(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return (MockHttpSession) res.getRequest().getSession(false);
    }

    private String fetchSynchronizerToken(MockHttpSession session) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/auth/csrf").session(session))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(res.getResponse().getContentAsString(), "$.token");
    }

    @Test
    void tc01_to_tc04_synchronizerTokenValidMissingInvalidAndMismatched() throws Exception {
        MockHttpSession alice = login("alice", "Password123!");
        MockHttpSession bob = login("bob", "Password123!");
        String aliceToken = fetchSynchronizerToken(alice);
        String bobToken = fetchSynchronizerToken(bob);

        // TC01: Valid token -> 200
        mockMvc.perform(post("/api/lab/protected/synchronizer/transfer")
                        .session(alice)
                        .header("X-CSRF-TOKEN", aliceToken)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-BOB-001")
                        .param("amount", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.executed").value(true));

        // TC02: Missing token -> 403 CSRF_TOKEN_MISSING
        mockMvc.perform(post("/api/lab/protected/synchronizer/transfer")
                        .session(alice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "100"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("CSRF_TOKEN_MISSING"));

        // TC03: Malformed invalid token -> 403 CSRF_TOKEN_INVALID
        mockMvc.perform(post("/api/lab/protected/synchronizer/transfer")
                        .session(alice)
                        .header("X-CSRF-TOKEN", "forged-invalid-token-123")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "100"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("CSRF_TOKEN_INVALID"));

        // TC04: Valid token from Bob's session replayed in Alice's session -> 403 CSRF_TOKEN_MISMATCH
        mockMvc.perform(post("/api/lab/protected/synchronizer/transfer")
                        .session(alice)
                        .header("X-CSRF-TOKEN", bobToken)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "100"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("CSRF_TOKEN_MISMATCH"));
    }

    @Test
    void tc06_originValidationExactMatchPrefixSpoofNullAndMissing() throws Exception {
        MockHttpSession alice = login("alice", "Password123!");

        mockMvc.perform(post("/api/lab/protected/origin/transfer")
                        .session(alice)
                        .header("Origin", "http://localhost:5173")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-BOB-001")
                        .param("amount", "25"))
                .andExpect(status().isOk());

        for (String badOrigin : new String[]{"http://127.0.0.1:5174", "http://localhost:5173.evil.local", "https://localhost:5173"}) {
            mockMvc.perform(post("/api/lab/protected/origin/transfer")
                            .session(alice)
                            .header("Origin", badOrigin)
                            .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                            .param("fromAccountNumber", "ACC-ALICE-001")
                            .param("toAccountNumber", "ACC-MALLORY-001")
                            .param("amount", "25"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.reasonCode").value("ORIGIN_UNTRUSTED"));
        }

        mockMvc.perform(post("/api/lab/protected/origin/transfer")
                        .session(alice)
                        .header("Origin", "null")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "25"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("ORIGIN_NULL"));

        mockMvc.perform(post("/api/lab/protected/origin/transfer")
                        .session(alice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "25"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("ORIGIN_MISSING"));
    }

    @Test
    void tc08_getStateChangeExecutesInVulnerableLabButIsBlockedOnProtectedBanking() throws Exception {
        MockHttpSession alice = login("alice", "Password123!");

        mockMvc.perform(get("/api/lab/vulnerable/transfer-get")
                        .session(alice)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "75"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("VULNERABLE"));

        mockMvc.perform(get("/api/bank/transfers")
                        .session(alice)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "75"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.reasonCode").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void tc11_and_tc12_naiveVsSignedDoubleSubmitCookie() throws Exception {
        MockHttpSession alice = login("alice", "Password123!");
        MockHttpSession bob = login("bob", "Password123!");

        // TC11 Naive: issued token works, mismatch rejected, attacker-fixed matching pair bypasses!
        MvcResult naiveTokRes = mockMvc.perform(get("/api/lab/protected/double-submit-naive/token").session(alice))
                .andExpect(status().isOk())
                .andReturn();
        String naiveToken = JsonPath.read(naiveTokRes.getResponse().getContentAsString(), "$.token");

        mockMvc.perform(post("/api/lab/protected/double-submit-naive/transfer")
                        .session(alice)
                        .cookie(new MockCookie("XSRF-NAIVE-TOKEN", naiveToken))
                        .header("X-CSRF-TOKEN", "different")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "10"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("DOUBLE_SUBMIT_MISMATCH"));

        mockMvc.perform(post("/api/lab/protected/double-submit-naive/transfer")
                        .session(alice)
                        .cookie(new MockCookie("XSRF-NAIVE-TOKEN", "attacker-fixed-cookie"))
                        .header("X-CSRF-TOKEN", "attacker-fixed-cookie")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "10"))
                .andExpect(status().isOk());

        // TC12 Signed: issued token works; forged/tampered/cross-session rejected
        MvcResult signedAliceRes = mockMvc.perform(get("/api/lab/protected/double-submit-signed/token").session(alice))
                .andExpect(status().isOk())
                .andReturn();
        String signedAlice = JsonPath.read(signedAliceRes.getResponse().getContentAsString(), "$.token");

        MvcResult signedBobRes = mockMvc.perform(get("/api/lab/protected/double-submit-signed/token").session(bob))
                .andExpect(status().isOk())
                .andReturn();
        String signedBob = JsonPath.read(signedBobRes.getResponse().getContentAsString(), "$.token");

        mockMvc.perform(post("/api/lab/protected/double-submit-signed/transfer")
                        .session(alice)
                        .cookie(new MockCookie("XSRF-SIGNED-TOKEN", signedAlice))
                        .header("X-CSRF-TOKEN", signedAlice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-BOB-001")
                        .param("amount", "20"))
                .andExpect(status().isOk());

        // Forged matching static pair fails HMAC verification
        mockMvc.perform(post("/api/lab/protected/double-submit-signed/transfer")
                        .session(alice)
                        .cookie(new MockCookie("XSRF-SIGNED-TOKEN", "attacker-fixed"))
                        .header("X-CSRF-TOKEN", "attacker-fixed")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "20"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("DOUBLE_SUBMIT_SIGNATURE_INVALID"));

        // Cross-session replay of Bob's valid signed token in Alice's session fails
        mockMvc.perform(post("/api/lab/protected/double-submit-signed/transfer")
                        .session(alice)
                        .cookie(new MockCookie("XSRF-SIGNED-TOKEN", signedBob))
                        .header("X-CSRF-TOKEN", signedBob)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "20"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("DOUBLE_SUBMIT_SIGNATURE_INVALID"));
    }

    @Test
    void tc13_and_tc14_refererAndFetchMetadataFailClosedAndFallbackPolicies() throws Exception {
        MockHttpSession alice = login("alice", "Password123!");

        // TC13 Referer
        mockMvc.perform(post("/api/lab/protected/referer/transfer")
                        .session(alice)
                        .header("Referer", "http://localhost:5173/protection-lab")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-BOB-001")
                        .param("amount", "15"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/lab/protected/referer/transfer")
                        .session(alice)
                        .header("Referer", "http://127.0.0.1:5174/")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "15"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("REFERER_UNTRUSTED"));

        mockMvc.perform(post("/api/lab/protected/referer/transfer")
                        .session(alice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "15"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("REFERER_MISSING"));

        // Explicit research anti-pattern toggle allows missing Referer
        labSettingsService.setAllowMissingReferer(true);
        mockMvc.perform(post("/api/lab/protected/referer/transfer")
                        .session(alice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "15"))
                .andExpect(status().isOk());

        // TC14 Fetch Metadata
        mockMvc.perform(post("/api/lab/protected/fetch-metadata/transfer")
                        .session(alice)
                        .header("Sec-Fetch-Site", "same-origin")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-BOB-001")
                        .param("amount", "15"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/lab/protected/fetch-metadata/transfer")
                        .session(alice)
                        .header("Sec-Fetch-Site", "cross-site")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "15"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("FETCH_METADATA_CROSS_SITE"));

        mockMvc.perform(post("/api/lab/protected/fetch-metadata/transfer")
                        .session(alice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "15"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("FETCH_METADATA_MISSING"));

        // With fallback enabled: missing Sec-Fetch-Site + missing Origin STILL fails closed; trusted Origin passes
        labSettingsService.setFetchMetadataFallbackToOrigin(true);
        mockMvc.perform(post("/api/lab/protected/fetch-metadata/transfer")
                        .session(alice)
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "15"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("ORIGIN_MISSING"));

        mockMvc.perform(post("/api/lab/protected/fetch-metadata/transfer")
                        .session(alice)
                        .header("Origin", "http://localhost:5173")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-BOB-001")
                        .param("amount", "15"))
                .andExpect(status().isOk());

        // Unknown subpath under /api/lab/protected/** fails closed
        mockMvc.perform(post("/api/lab/protected/unknown-mechanism/transfer")
                        .session(alice))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("UNKNOWN_LAB_MECHANISM"));
    }
}
