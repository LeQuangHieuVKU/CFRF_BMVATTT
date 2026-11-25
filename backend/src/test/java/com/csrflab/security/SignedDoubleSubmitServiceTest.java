package com.csrflab.security;

import com.csrflab.common.LabProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

import static org.assertj.core.api.Assertions.assertThat;

class SignedDoubleSubmitServiceTest {

    private final SignedDoubleSubmitService service;

    SignedDoubleSubmitServiceTest() {
        LabProperties props = new LabProperties();
        props.getSecurity().setHmacSecret("test-only-hmac-secret-at-least-32-characters-long");
        this.service = new SignedDoubleSubmitService(props);
    }

    @Test
    void validatesSessionBoundHmacTokenAndRejectsTamperedOrCrossSessionTokens() {
        MockHttpSession sessionAlice = new MockHttpSession();
        MockHttpSession sessionBob = new MockHttpSession();

        String aliceToken = service.issueToken(sessionAlice);
        assertThat(aliceToken).contains(".");
        assertThat(service.verifyToken(sessionAlice, aliceToken)).isTrue();

        // Tampered signature
        String tampered = aliceToken.substring(0, aliceToken.length() - 2) + "xx";
        assertThat(service.verifyToken(sessionAlice, tampered)).isFalse();

        // Forged static token
        assertThat(service.verifyToken(sessionAlice, "attacker-fixed-token")).isFalse();

        // Cross-session replay
        assertThat(service.verifyToken(sessionBob, aliceToken)).isFalse();
    }
}
