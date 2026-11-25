package com.csrflab.auth;

import com.csrflab.common.LabSettingsService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"lab", "test"})
class AuthAndSessionTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private LabSettingsService labSettingsService;

    @Test
    void tc05_unauthenticatedAndLoggedOutRequestsReturnJson401WithoutRedirect() throws Exception {
        MvcResult unauthBankRes = mockMvc.perform(post("/api/bank/transfers")
                        .header("Accept", "text/html,application/xhtml+xml")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccountNumber\":\"ACC-ALICE-001\",\"toAccountNumber\":\"ACC-BOB-001\",\"amount\":10}"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("Location"))
                .andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.reasonCode").value("UNAUTHENTICATED_OR_EXPIRED"))
                .andReturn();
        assertThat(unauthBankRes.getRequest().getSession(false)).isNull();

        MvcResult unauthVulnRes = mockMvc.perform(post("/api/lab/vulnerable/transfer")
                        .header("Accept", "text/html,application/xhtml+xml")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "50"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.reasonCode").value("UNAUTHENTICATED_OR_EXPIRED"))
                .andReturn();
        assertThat(unauthVulnRes.getRequest().getSession(false)).isNull();

        // Login as alice
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"alice\",\"password\":\"Password123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value("alice"))
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertThat(session).isNotNull();

        // Fetch CSRF token
        MvcResult csrfResult = mockMvc.perform(get("/api/auth/csrf").session(session))
                .andExpect(status().isOk())
                .andReturn();
        String csrfJson = csrfResult.getResponse().getContentAsString();
        String token = com.jayway.jsonpath.JsonPath.read(csrfJson, "$.token");

        // Logout invalidates session
        mockMvc.perform(post("/api/auth/logout")
                        .session(session)
                        .header("X-CSRF-TOKEN", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loggedOut").value(true));

        assertThat(session.isInvalid()).isTrue();

        // Subsequent API call without valid session returns JSON 401
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("Location"))
                .andExpect(jsonPath("$.reasonCode").value("UNAUTHENTICATED_OR_EXPIRED"));
    }

    @Test
    void issuesDynamicSameSiteCookieAttributesOnLogin() throws Exception {
        try {
            labSettingsService.setSameSiteMode(LabSettingsService.SameSiteMode.STRICT);
            MvcResult strictRes = mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"alice\",\"password\":\"Password123!\"}"))
                    .andExpect(status().isOk())
                    .andReturn();
            String strictSetCookie = String.join(";", strictRes.getResponse().getHeaders("Set-Cookie"));
            assertThat(strictSetCookie).contains("HttpOnly").contains("SameSite=Strict");

            labSettingsService.setSameSiteMode(LabSettingsService.SameSiteMode.NONE);
            MvcResult noneRes = mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"alice\",\"password\":\"Password123!\"}"))
                    .andExpect(status().isOk())
                    .andReturn();
            String noneSetCookie = String.join(";", noneRes.getResponse().getHeaders("Set-Cookie"));
            assertThat(noneSetCookie).contains("HttpOnly").contains("Secure").contains("SameSite=None");
        } finally {
            labSettingsService.setSameSiteMode(LabSettingsService.SameSiteMode.LAX);
        }
    }

    @Test
    void registersNewUserAndRejectsDuplicateUsername() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"charlie_test\",\"password\":\"StrongPass123!\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.username").value("charlie_test"))
                .andExpect(jsonPath("$.starterAccount.balance").value(5000.00));

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"alice\",\"password\":\"StrongPass123!\"}"))
                .andExpect(status().isConflict());
    }
}
