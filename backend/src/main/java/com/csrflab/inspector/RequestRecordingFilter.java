package com.csrflab.inspector;

import com.csrflab.common.LabSettingsService;
import com.csrflab.common.TrustedOriginMatcher;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Arrays;
import java.util.Set;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RequestRecordingFilter extends OncePerRequestFilter {

    private static final Set<String> CSRF_COOKIE_NAMES = Set.of("XSRF-TOKEN", "XSRF-NAIVE-TOKEN", "XSRF-SIGNED-TOKEN");

    private final SecurityEventRepository securityEventRepository;
    private final LabSettingsService labSettingsService;

    public RequestRecordingFilter(SecurityEventRepository securityEventRepository,
                                  LabSettingsService labSettingsService) {
        this.securityEventRepository = securityEventRepository;
        this.labSettingsService = labSettingsService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if ("/api/lab/protected/mechanisms".equals(uri) && "GET".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        return !(uri.startsWith("/api/bank/")
                || uri.startsWith("/api/lab/")
                || "/api/auth/login".equals(uri)
                || "/api/auth/logout".equals(uri));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        long startNanos = System.nanoTime();
        String correlationId = RequestRecordingContext.getOrInitCorrelationId(request);
        RoutingInfo routing = inferRouting(request.getRequestURI());
        RequestRecordingContext.setRouting(request, routing.chainName(), routing.protectionMode());

        SecurityEvent event = buildInitialEvent(request, correlationId, routing);
        SecurityEvent saved = securityEventRepository.save(event);
        RequestRecordingContext.setEventId(request, saved.getId());

        try {
            filterChain.doFilter(request, response);
        } finally {
            long latencyMs = Math.max(0L, (System.nanoTime() - startNanos) / 1_000_000L);
            finalizeEvent(saved, request, response, routing, latencyMs);
        }
    }

    private SecurityEvent buildInitialEvent(HttpServletRequest request, String correlationId, RoutingInfo routing) {
        Cookie[] cookies = request.getCookies();
        boolean sessionCookiePresent = cookies != null && Arrays.stream(cookies)
                .anyMatch(c -> "JSESSIONID".equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank());
        boolean csrfCookiePresent = cookies != null && Arrays.stream(cookies)
                .anyMatch(c -> CSRF_COOKIE_NAMES.contains(c.getName()) && c.getValue() != null && !c.getValue().isBlank());

        String headerToken = request.getHeader("X-CSRF-TOKEN");
        if (headerToken == null || headerToken.isBlank()) {
            headerToken = request.getHeader("X-XSRF-TOKEN");
        }
        String ct = request.getContentType();
        String query = request.getQueryString();
        String paramToken = null;
        if ((ct != null && ct.toLowerCase().startsWith("application/x-www-form-urlencoded"))
                || (query != null && query.contains("_csrf="))) {
            paramToken = request.getParameter("_csrf");
        }
        boolean csrfTokenSubmitted;
        String csrfTokenTransport;
        if (headerToken != null && !headerToken.isBlank()) {
            csrfTokenSubmitted = true;
            csrfTokenTransport = "HEADER";
        } else if (paramToken != null && !paramToken.isBlank()) {
            csrfTokenSubmitted = true;
            csrfTokenTransport = "FORM_PARAM";
        } else {
            csrfTokenSubmitted = false;
            csrfTokenTransport = "NONE";
        }

        SecurityEvent event = new SecurityEvent();
        event.setCorrelationId(correlationId);
        event.setOccurredAt(Instant.now());
        event.setHttpMethod(request.getMethod());
        event.setRequestPath(truncate(request.getRequestURI(), 255));
        event.setChainName(routing.chainName());
        event.setProtectionMode(routing.protectionMode());
        event.setOriginHeader(truncate(request.getHeader("Origin"), 255));
        event.setRefererHeader(TrustedOriginMatcher.sanitizeReferer(request.getHeader("Referer")));
        event.setSecFetchSite(truncate(request.getHeader("Sec-Fetch-Site"), 32));
        event.setSecFetchMode(truncate(request.getHeader("Sec-Fetch-Mode"), 32));
        event.setSecFetchDest(truncate(request.getHeader("Sec-Fetch-Dest"), 32));
        event.setContentType(truncate(request.getContentType(), 128));
        event.setSessionCookiePresent(sessionCookiePresent);
        event.setAuthenticatedPrincipalPresent(false);
        event.setCsrfCookiePresent(csrfCookiePresent);
        event.setCsrfTokenSubmitted(csrfTokenSubmitted);
        event.setCsrfTokenTransport(csrfTokenTransport);
        event.setConfiguredSamesiteMode(labSettingsService.getSameSiteMode().name());
        event.setHttpStatus(0);
        event.setDecision("PENDING");
        event.setReasonCode("IN_PROGRESS");
        event.setLatencyMs(0L);
        return event;
    }

    private void finalizeEvent(SecurityEvent event,
                               HttpServletRequest request,
                               HttpServletResponse response,
                               RoutingInfo routing,
                               long latencyMs) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean principalPresent = auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal());

        int status = response.getStatus();
        String decision = (String) request.getAttribute(RequestRecordingContext.ATTR_DECISION);
        if (decision == null) {
            decision = status >= 200 && status < 400 ? "ALLOWED" : "REJECTED";
        }
        String reasonCode = (String) request.getAttribute(RequestRecordingContext.ATTR_REASON_CODE);
        if (reasonCode == null) {
            reasonCode = status >= 200 && status < 400 ? "VALID" : "HTTP_" + status;
        }
        String chainName = (String) request.getAttribute(RequestRecordingContext.ATTR_CHAIN_NAME);
        String protectionMode = (String) request.getAttribute(RequestRecordingContext.ATTR_PROTECTION_MODE);

        event.setChainName(chainName != null ? chainName : routing.chainName());
        event.setProtectionMode(protectionMode != null ? protectionMode : routing.protectionMode());
        event.setAuthenticatedPrincipalPresent(principalPresent);
        event.setHttpStatus(status);
        event.setDecision(decision);
        event.setReasonCode(reasonCode);
        event.setLatencyMs(latencyMs);

        securityEventRepository.save(event);
    }

    private static RoutingInfo inferRouting(String uri) {
        if (uri.startsWith("/api/lab/vulnerable/")) {
            return new RoutingInfo("CHAIN_1_VULNERABLE_LAB", "VULNERABLE");
        }
        if (uri.startsWith("/api/lab/protected/synchronizer/")) {
            return new RoutingInfo("CHAIN_2_SYNCHRONIZER_LAB", "SYNCHRONIZER_TOKEN");
        }
        if (uri.startsWith("/api/lab/protected/double-submit-naive/")) {
            return new RoutingInfo("CHAIN_3_CUSTOM_LAB", "DOUBLE_SUBMIT_NAIVE");
        }
        if (uri.startsWith("/api/lab/protected/double-submit-signed/")) {
            return new RoutingInfo("CHAIN_3_CUSTOM_LAB", "DOUBLE_SUBMIT_SIGNED");
        }
        if (uri.startsWith("/api/lab/protected/origin/")) {
            return new RoutingInfo("CHAIN_3_CUSTOM_LAB", "ORIGIN_VALIDATION");
        }
        if (uri.startsWith("/api/lab/protected/referer/")) {
            return new RoutingInfo("CHAIN_3_CUSTOM_LAB", "REFERER_VALIDATION");
        }
        if (uri.startsWith("/api/lab/protected/fetch-metadata/")) {
            return new RoutingInfo("CHAIN_3_CUSTOM_LAB", "FETCH_METADATA");
        }
        if (uri.startsWith("/api/lab/protected/")) {
            return new RoutingInfo("CHAIN_3_CUSTOM_LAB", "LAB_CUSTOM_UNKNOWN");
        }
        if (uri.startsWith("/api/bank/")) {
            return new RoutingInfo("CHAIN_4_CORE_APP", "PRODUCTION_LAYERED");
        }
        return new RoutingInfo("CHAIN_4_CORE_APP", "AUTH_SESSION");
    }

    private static String truncate(String val, int max) {
        if (val == null) {
            return null;
        }
        return val.length() <= max ? val : val.substring(0, max);
    }

    private record RoutingInfo(String chainName, String protectionMode) {
    }
}
