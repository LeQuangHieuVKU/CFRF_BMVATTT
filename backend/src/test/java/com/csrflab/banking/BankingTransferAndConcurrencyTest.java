package com.csrflab.banking;

import com.csrflab.common.LabSettingsService;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"lab", "test"})
class BankingTransferAndConcurrencyTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private BankingService bankingService;

    @BeforeEach
    void resetSeedBalances() {
        setBalance("ACC-ALICE-001", new BigDecimal("10000.00"));
        setBalance("ACC-ALICE-002", new BigDecimal("2500.00"));
        setBalance("ACC-BOB-001", new BigDecimal("5000.00"));
        setBalance("ACC-MALLORY-001", new BigDecimal("1000.00"));
    }

    private void setBalance(String accNum, BigDecimal amount) {
        Account acc = accountRepository.findByAccountNumber(accNum).orElseThrow();
        acc.setBalance(amount);
        accountRepository.save(acc);
    }

    private record AuthSession(MockHttpSession session, String csrfToken) {}

    private AuthSession login(String username, String password) throws Exception {
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        MockHttpSession session = (MockHttpSession) loginRes.getRequest().getSession(false);
        MvcResult csrfRes = mockMvc.perform(get("/api/auth/csrf").session(session))
                .andExpect(status().isOk())
                .andReturn();
        String token = JsonPath.read(csrfRes.getResponse().getContentAsString(), "$.token");
        return new AuthSession(session, token);
    }

    @Test
    void tc09_enforcesOwnershipAndAdminRoleIndependentOfCsrf() throws Exception {
        AuthSession alice = login("alice", "Password123!");

        // User A with valid CSRF token cannot transfer out of User B's account
        mockMvc.perform(post("/api/bank/transfers")
                        .session(alice.session())
                        .header("X-CSRF-TOKEN", alice.csrfToken())
                        .header("Origin", "http://localhost:5173")
                        .header("Sec-Fetch-Site", "same-origin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccountNumber\":\"ACC-BOB-001\",\"toAccountNumber\":\"ACC-ALICE-001\",\"amount\":50}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("UNAUTHORIZED_ACCOUNT_ACCESS"));

        // Standard USER cannot access /api/admin/**
        mockMvc.perform(put("/api/admin/settings")
                        .session(alice.session())
                        .header("X-CSRF-TOKEN", alice.csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sameSiteMode\":\"STRICT\",\"allowMissingReferer\":false,\"fetchMetadataFallbackToOrigin\":false}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.reasonCode").value("INSUFFICIENT_ROLE"));
    }

    @Test
    void tc10_productionBankingSucceedsLegitimatelyAndBlocksCrossSiteVectors() throws Exception {
        AuthSession alice = login("alice", "Password123!");

        // Valid layered production transfer
        mockMvc.perform(post("/api/bank/transfers")
                        .session(alice.session())
                        .header("X-CSRF-TOKEN", alice.csrfToken())
                        .header("Origin", "http://localhost:5173")
                        .header("Sec-Fetch-Site", "same-origin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccountNumber\":\"ACC-ALICE-001\",\"toAccountNumber\":\"ACC-BOB-001\",\"amount\":250.00,\"note\":\"Rent\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fromBalanceAfter").value(9750.00))
                .andExpect(jsonPath("$.securityEventId").isNumber());

        // Cross-site simple form POST blocked
        mockMvc.perform(post("/api/bank/transfers")
                        .session(alice.session())
                        .header("Origin", "http://127.0.0.1:5174")
                        .header("Sec-Fetch-Site", "cross-site")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "100"))
                .andExpect(status().isForbidden());

        // Form-urlencoded even with valid CSRF token rejected as 415 CONTENT_TYPE_INVALID
        mockMvc.perform(post("/api/bank/transfers")
                        .session(alice.session())
                        .header("X-CSRF-TOKEN", alice.csrfToken())
                        .header("Origin", "http://localhost:5173")
                        .header("Sec-Fetch-Site", "same-origin")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("fromAccountNumber", "ACC-ALICE-001")
                        .param("toAccountNumber", "ACC-MALLORY-001")
                        .param("amount", "100"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.reasonCode").value("CONTENT_TYPE_INVALID"));

        assertThat(accountRepository.findByAccountNumber("ACC-ALICE-001").orElseThrow().getBalance())
                .isEqualByComparingTo("9750.00");
        assertThat(accountRepository.findByAccountNumber("ACC-BOB-001").orElseThrow().getBalance())
                .isEqualByComparingTo("5250.00");
    }

    @Test
    void tc15_validatesAmountsPreventsOverdraftAndDeadlocksUnderOppositeDirectionConcurrency() throws Exception {
        AuthSession alice = login("alice", "Password123!");

        // Non-positive and self-transfer rejected
        mockMvc.perform(post("/api/bank/transfers")
                        .session(alice.session())
                        .header("X-CSRF-TOKEN", alice.csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccountNumber\":\"ACC-ALICE-001\",\"toAccountNumber\":\"ACC-BOB-001\",\"amount\":0}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/bank/transfers")
                        .session(alice.session())
                        .header("X-CSRF-TOKEN", alice.csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccountNumber\":\"ACC-ALICE-001\",\"toAccountNumber\":\"ACC-ALICE-001\",\"amount\":50}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.reasonCode").value("INVALID_TRANSFER_REQUEST"));

        // Parallel debits from Alice ($10,000): 10 threads x $2,000 -> at most 5 succeed, balance never negative
        ExecutorService pool = Executors.newFixedThreadPool(10);
        CountDownLatch latch1 = new CountDownLatch(1);
        List<Callable<Boolean>> debitTasks = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            debitTasks.add(() -> {
                latch1.await();
                try {
                    bankingService.transfer("alice", "ACC-ALICE-001", "ACC-BOB-001", new BigDecimal("2000.00"), "BANK_UI", "parallel", null);
                    return true;
                } catch (Exception ex) {
                    return false;
                }
            });
        }
        List<Future<Boolean>> debitFutures = new ArrayList<>();
        for (Callable<Boolean> task : debitTasks) {
            debitFutures.add(pool.submit(task));
        }
        latch1.countDown();
        long successes = 0;
        for (Future<Boolean> f : debitFutures) {
            if (f.get()) successes++;
        }
        assertThat(successes).isEqualTo(5L);
        assertThat(accountRepository.findByAccountNumber("ACC-ALICE-001").orElseThrow().getBalance())
                .isEqualByComparingTo("0.00");
        assertThat(accountRepository.findByAccountNumber("ACC-BOB-001").orElseThrow().getBalance())
                .isEqualByComparingTo("15000.00");

        // Opposite-direction concurrent transfers (Alice <-> Bob) acquire ascending locks with zero deadlocks
        setBalance("ACC-ALICE-001", new BigDecimal("10000.00"));
        setBalance("ACC-BOB-001", new BigDecimal("5000.00"));

        CountDownLatch latch2 = new CountDownLatch(1);
        List<Callable<Void>> oppTasks = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            oppTasks.add(() -> {
                latch2.await();
                bankingService.transfer("alice", "ACC-ALICE-001", "ACC-BOB-001", new BigDecimal("100.00"), "BANK_UI", "A->B", null);
                return null;
            });
            oppTasks.add(() -> {
                latch2.await();
                bankingService.transfer("bob", "ACC-BOB-001", "ACC-ALICE-001", new BigDecimal("50.00"), "BANK_UI", "B->A", null);
                return null;
            });
        }
        List<Future<Void>> oppFutures = new ArrayList<>();
        for (Callable<Void> t : oppTasks) {
            oppFutures.add(pool.submit(t));
        }
        latch2.countDown();
        for (Future<Void> f : oppFutures) {
            f.get(); // Must complete with zero deadlocks or exceptions
        }
        pool.shutdown();

        BigDecimal aliceAfter = accountRepository.findByAccountNumber("ACC-ALICE-001").orElseThrow().getBalance();
        BigDecimal bobAfter = accountRepository.findByAccountNumber("ACC-BOB-001").orElseThrow().getBalance();
        assertThat(aliceAfter).isEqualByComparingTo("9500.00");
        assertThat(bobAfter).isEqualByComparingTo("5500.00");
        assertThat(aliceAfter.add(bobAfter)).isEqualByComparingTo("15000.00");
    }
}
