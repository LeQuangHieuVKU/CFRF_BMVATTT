package com.csrflab.inspector;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockCookie;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"lab", "test"})
class ZeroSecretLoggingTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SecurityEventRepository securityEventRepository;

    @Test
    void neverPersistsRawSecretsOrDerivedFingerprintsInSecurityEvents() throws Exception {
        String canarySession = "CANARY-SESSION-SECRET-9876543210";
        String canaryCsrf = "CANARY-CSRF-TOKEN-ABCDEF-123456";

        mockMvc.perform(post("/api/lab/vulnerable/transfer")
                        .cookie(new MockCookie("JSESSIONID", canarySession),
                                new MockCookie("XSRF-TOKEN", canaryCsrf))
                        .header("X-CSRF-TOKEN", canaryCsrf)
                        .header("Origin", "http://localhost:5173")
                        .header("Referer", "http://localhost:5173/banking?csrf=" + canaryCsrf + "&pw=SecretPass"))
                .andReturn();

        List<SecurityEvent> events = securityEventRepository.findAll();
        assertThat(events).isNotEmpty();

        String shaSessionHex = sha256Hex(canarySession);
        String shaCsrfHex = sha256Hex(canaryCsrf);
        String b64Session = Base64.getEncoder().encodeToString(canarySession.getBytes(StandardCharsets.UTF_8));
        String b64Csrf = Base64.getEncoder().encodeToString(canaryCsrf.getBytes(StandardCharsets.UTF_8));

        for (SecurityEvent event : events) {
            String serialized = event.toString();
            assertThat(serialized).doesNotContain(canarySession);
            assertThat(serialized).doesNotContain(canaryCsrf);
            assertThat(serialized).doesNotContain("SecretPass");
            assertThat(serialized).doesNotContain(shaSessionHex.substring(0, 8));
            assertThat(serialized).doesNotContain(shaCsrfHex.substring(0, 8));
            assertThat(serialized).doesNotContain(b64Session);
            assertThat(serialized).doesNotContain(b64Csrf);
        }

        SecurityEvent latest = events.get(events.size() - 1);
        assertThat(latest.isSessionCookiePresent()).isTrue();
        assertThat(latest.isCsrfCookiePresent()).isTrue();
        assertThat(latest.isCsrfTokenSubmitted()).isTrue();
        assertThat(latest.getCsrfTokenTransport()).isEqualTo("HEADER");
        assertThat(latest.getRefererHeader()).isEqualTo("http://localhost:5173/banking");
    }

    private static String sha256Hex(String input) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(digest);
    }
}
