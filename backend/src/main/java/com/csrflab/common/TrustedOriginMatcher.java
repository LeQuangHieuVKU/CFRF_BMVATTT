package com.csrflab.common;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class TrustedOriginMatcher {

    public enum MatchResult {
        TRUSTED,
        MISSING,
        NULL_ORIGIN,
        UNTRUSTED
    }

    private record NormalizedOrigin(String scheme, String host, int port) {
    }

    private final Set<NormalizedOrigin> trustedOrigins;

    @Autowired
    public TrustedOriginMatcher(LabProperties properties) {
        this(properties.getSecurity().getTrustedOrigins());
    }

    public TrustedOriginMatcher(List<String> origins) {
        this.trustedOrigins = origins.stream()
                .map(TrustedOriginMatcher::parseOrigin)
                .filter(Objects::nonNull)
                .collect(Collectors.toUnmodifiableSet());
    }

    public MatchResult evaluateOrigin(String originHeader) {
        if (originHeader == null || originHeader.isBlank()) {
            return MatchResult.MISSING;
        }
        String trimmed = originHeader.trim();
        if ("null".equalsIgnoreCase(trimmed)) {
            return MatchResult.NULL_ORIGIN;
        }
        NormalizedOrigin parsed = parseOrigin(trimmed);
        if (parsed == null) {
            return MatchResult.UNTRUSTED;
        }
        return trustedOrigins.contains(parsed) ? MatchResult.TRUSTED : MatchResult.UNTRUSTED;
    }

    public MatchResult evaluateReferer(String refererHeader) {
        if (refererHeader == null || refererHeader.isBlank()) {
            return MatchResult.MISSING;
        }
        try {
            URI uri = URI.create(refererHeader.trim());
            NormalizedOrigin parsed = toNormalizedOrigin(uri);
            if (parsed == null) {
                return MatchResult.UNTRUSTED;
            }
            return trustedOrigins.contains(parsed) ? MatchResult.TRUSTED : MatchResult.UNTRUSTED;
        } catch (IllegalArgumentException ex) {
            return MatchResult.UNTRUSTED;
        }
    }

    public static String sanitizeReferer(String refererHeader) {
        if (refererHeader == null || refererHeader.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(refererHeader.trim());
            if (uri.getScheme() == null || uri.getHost() == null) {
                return null;
            }
            String portPart = uri.getPort() != -1 ? ":" + uri.getPort() : "";
            String path = uri.getRawPath() != null ? uri.getRawPath() : "";
            String sanitized = uri.getScheme().toLowerCase(Locale.ROOT) + "://"
                    + uri.getHost().toLowerCase(Locale.ROOT) + portPart + path;
            return sanitized.length() > 512 ? sanitized.substring(0, 512) : sanitized;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static NormalizedOrigin parseOrigin(String raw) {
        try {
            URI uri = URI.create(raw.trim());
            if ((uri.getRawPath() != null && !uri.getRawPath().isEmpty() && !"/".equals(uri.getRawPath()))
                    || uri.getRawQuery() != null || uri.getRawFragment() != null || uri.getUserInfo() != null) {
                return null;
            }
            return toNormalizedOrigin(uri);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static NormalizedOrigin toNormalizedOrigin(URI uri) {
        if (uri.getScheme() == null || uri.getHost() == null) {
            return null;
        }
        String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            return null;
        }
        int port = uri.getPort();
        if (port == -1) {
            port = "https".equals(scheme) ? 443 : 80;
        }
        return new NormalizedOrigin(scheme, uri.getHost().toLowerCase(Locale.ROOT), port);
    }
}
