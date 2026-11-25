package com.csrflab.security;

import com.csrflab.common.ApiError;
import com.csrflab.common.LabSettingsService;
import com.csrflab.common.TrustedOriginMatcher;
import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Arrays;
import java.util.Set;

public class LabProtectionFilter extends OncePerRequestFilter {

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    private final TrustedOriginMatcher originMatcher;
    private final SignedDoubleSubmitService signedDoubleSubmitService;
    private final LabSettingsService labSettingsService;
    private final ObjectMapper objectMapper;

    public LabProtectionFilter(TrustedOriginMatcher originMatcher,
                               SignedDoubleSubmitService signedDoubleSubmitService,
                               LabSettingsService labSettingsService,
                               ObjectMapper objectMapper) {
        this.originMatcher = originMatcher;
        this.signedDoubleSubmitService = signedDoubleSubmitService;
        this.labSettingsService = labSettingsService;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (SAFE_METHODS.contains(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String uri = request.getRequestURI();
        if (uri.startsWith("/api/lab/protected/double-submit-naive/")) {
            if (!validateNaiveDoubleSubmit(request, response)) return;
        } else if (uri.startsWith("/api/lab/protected/double-submit-signed/")) {
            if (!validateSignedDoubleSubmit(request, response)) return;
        } else if (uri.startsWith("/api/lab/protected/origin/")) {
            if (!validateOrigin(request, response)) return;
        } else if (uri.startsWith("/api/lab/protected/referer/")) {
            if (!validateReferer(request, response)) return;
        } else if (uri.startsWith("/api/lab/protected/fetch-metadata/")) {
            if (!validateFetchMetadata(request, response)) return;
        } else {
            reject(request, response, HttpStatus.FORBIDDEN, "UNKNOWN_LAB_MECHANISM",
                    "Unknown protected lab mechanism path.");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private boolean validateNaiveDoubleSubmit(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String cookieToken = findCookie(request, "XSRF-NAIVE-TOKEN");
        if (cookieToken == null || cookieToken.isBlank()) {
            reject(request, response, HttpStatus.FORBIDDEN, "DOUBLE_SUBMIT_COOKIE_MISSING",
                    "XSRF-NAIVE-TOKEN cookie is missing.");
            return false;
        }
        String submitted = extractSubmittedToken(request);
        if (submitted == null || submitted.isBlank()) {
            reject(request, response, HttpStatus.FORBIDDEN, "CSRF_TOKEN_MISSING",
                    "CSRF token header or parameter is missing.");
            return false;
        }
        if (!constantTimeEquals(cookieToken, submitted)) {
            reject(request, response, HttpStatus.FORBIDDEN, "DOUBLE_SUBMIT_MISMATCH",
                    "Cookie token and submitted CSRF token do not match.");
            return false;
        }
        return true;
    }

    private boolean validateSignedDoubleSubmit(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String cookieToken = findCookie(request, "XSRF-SIGNED-TOKEN");
        if (cookieToken == null || cookieToken.isBlank()) {
            reject(request, response, HttpStatus.FORBIDDEN, "DOUBLE_SUBMIT_COOKIE_MISSING",
                    "XSRF-SIGNED-TOKEN cookie is missing.");
            return false;
        }
        String submitted = extractSubmittedToken(request);
        if (submitted == null || submitted.isBlank()) {
            reject(request, response, HttpStatus.FORBIDDEN, "CSRF_TOKEN_MISSING",
                    "CSRF token header or parameter is missing.");
            return false;
        }
        if (!constantTimeEquals(cookieToken, submitted)) {
            reject(request, response, HttpStatus.FORBIDDEN, "DOUBLE_SUBMIT_MISMATCH",
                    "Signed cookie token and submitted CSRF token do not match.");
            return false;
        }
        HttpSession session = request.getSession(false);
        if (!signedDoubleSubmitService.verifyToken(session, submitted)) {
            reject(request, response, HttpStatus.FORBIDDEN, "DOUBLE_SUBMIT_SIGNATURE_INVALID",
                    "Double-submit HMAC signature or session binding is invalid.");
            return false;
        }
        return true;
    }

    private boolean validateOrigin(HttpServletRequest request, HttpServletResponse response) throws IOException {
        TrustedOriginMatcher.MatchResult result = originMatcher.evaluateOrigin(request.getHeader("Origin"));
        return switch (result) {
            case TRUSTED -> true;
            case MISSING -> {
                reject(request, response, HttpStatus.FORBIDDEN, "ORIGIN_MISSING",
                        "Origin header is required for Origin validation.");
                yield false;
            }
            case NULL_ORIGIN -> {
                reject(request, response, HttpStatus.FORBIDDEN, "ORIGIN_NULL",
                        "Origin: null is unconditionally rejected.");
                yield false;
            }
            case UNTRUSTED -> {
                reject(request, response, HttpStatus.FORBIDDEN, "ORIGIN_UNTRUSTED",
                        "Origin header does not match any configured trusted origin.");
                yield false;
            }
        };
    }

    private boolean validateReferer(HttpServletRequest request, HttpServletResponse response) throws IOException {
        TrustedOriginMatcher.MatchResult result = originMatcher.evaluateReferer(request.getHeader("Referer"));
        return switch (result) {
            case TRUSTED -> true;
            case MISSING -> {
                if (labSettingsService.isAllowMissingReferer()) {
                    yield true;
                }
                reject(request, response, HttpStatus.FORBIDDEN, "REFERER_MISSING",
                        "Referer header is missing (fail-closed default).");
                yield false;
            }
            case NULL_ORIGIN, UNTRUSTED -> {
                reject(request, response, HttpStatus.FORBIDDEN, "REFERER_UNTRUSTED",
                        "Referer header does not match any configured trusted origin.");
                yield false;
            }
        };
    }

    private boolean validateFetchMetadata(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String secFetchSite = request.getHeader("Sec-Fetch-Site");
        if (secFetchSite == null || secFetchSite.isBlank()) {
            if (!labSettingsService.isFetchMetadataFallbackToOrigin()) {
                reject(request, response, HttpStatus.FORBIDDEN, "FETCH_METADATA_MISSING",
                        "Sec-Fetch-Site header is missing and strict mode is active.");
                return false;
            }
            return validateOrigin(request, response);
        }
        if ("same-origin".equalsIgnoreCase(secFetchSite.trim())) {
            return true;
        }
        reject(request, response, HttpStatus.FORBIDDEN, "FETCH_METADATA_CROSS_SITE",
                "Sec-Fetch-Site must be same-origin for state-changing requests (received: " + secFetchSite + ").");
        return false;
    }

    private void reject(HttpServletRequest request, HttpServletResponse response,
                        HttpStatus status, String reasonCode, String message) throws IOException {
        RequestRecordingContext.setOutcome(request, "REJECTED", reasonCode);
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getWriter(), new ApiError(
                Instant.now(),
                status.value(),
                status.getReasonPhrase(),
                reasonCode,
                message,
                request.getRequestURI(),
                RequestRecordingContext.getCorrelationId(request)
        ));
    }

    private static String findCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        return Arrays.stream(cookies)
                .filter(c -> name.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }

    private static String extractSubmittedToken(HttpServletRequest request) {
        String header = request.getHeader("X-CSRF-TOKEN");
        if (header != null && !header.isBlank()) {
            return header;
        }
        String xsrf = request.getHeader("X-XSRF-TOKEN");
        if (xsrf != null && !xsrf.isBlank()) {
            return xsrf;
        }
        return request.getParameter("_csrf");
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
