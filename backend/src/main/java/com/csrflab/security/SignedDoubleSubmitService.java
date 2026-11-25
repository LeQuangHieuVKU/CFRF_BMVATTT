package com.csrflab.security;

import com.csrflab.common.LabProperties;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

@Service
public class SignedDoubleSubmitService {

    public static final String SESSION_BINDING_ATTR = "CSRF_LAB_SESSION_BINDING";
    private static final String HMAC_ALG = "HmacSHA256";
    private final byte[] secretBytes;
    private final SecureRandom secureRandom = new SecureRandom();

    public SignedDoubleSubmitService(LabProperties properties) {
        this.secretBytes = properties.getSecurity().getHmacSecret().getBytes(StandardCharsets.UTF_8);
    }

    public String issueToken(HttpSession session) {
        String bindingId = getOrCreateSessionBinding(session);
        byte[] nonceBytes = new byte[18];
        secureRandom.nextBytes(nonceBytes);
        String nonce = Base64.getUrlEncoder().withoutPadding().encodeToString(nonceBytes);
        String signature = sign(bindingId + ":" + nonce);
        return nonce + "." + signature;
    }

    public boolean verifyToken(HttpSession session, String submittedToken) {
        if (session == null || submittedToken == null || submittedToken.isBlank()) {
            return false;
        }
        Object attr = session.getAttribute(SESSION_BINDING_ATTR);
        if (!(attr instanceof String bindingId) || bindingId.isBlank()) {
            return false;
        }
        int dotIdx = submittedToken.indexOf('.');
        if (dotIdx <= 0 || dotIdx == submittedToken.length() - 1) {
            return false;
        }
        String nonce = submittedToken.substring(0, dotIdx);
        String providedSig = submittedToken.substring(dotIdx + 1);
        String expectedSig = sign(bindingId + ":" + nonce);
        return MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                providedSig.getBytes(StandardCharsets.UTF_8)
        );
    }

    public String getOrCreateSessionBinding(HttpSession session) {
        Object existing = session.getAttribute(SESSION_BINDING_ATTR);
        if (existing instanceof String id && !id.isBlank()) {
            return id;
        }
        String created = UUID.randomUUID().toString();
        session.setAttribute(SESSION_BINDING_ATTR, created);
        return created;
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(new SecretKeySpec(secretBytes, HMAC_ALG));
            byte[] raw = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to compute HMAC signature", ex);
        }
    }
}
