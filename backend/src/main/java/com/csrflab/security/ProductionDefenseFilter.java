package com.csrflab.security;

import com.csrflab.common.ApiError;
import com.csrflab.common.TrustedOriginMatcher;
import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.time.Instant;
import java.util.Set;

public class ProductionDefenseFilter extends OncePerRequestFilter {

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    private final TrustedOriginMatcher originMatcher;
    private final ObjectMapper objectMapper;

    public ProductionDefenseFilter(TrustedOriginMatcher originMatcher, ObjectMapper objectMapper) {
        this.originMatcher = originMatcher;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String uri = request.getRequestURI();
        if (SAFE_METHODS.contains(request.getMethod()) || !uri.startsWith("/api/bank/")) {
            filterChain.doFilter(request, response);
            return;
        }

        // 1. Unconditionally reject Origin: null and any untrusted Origin when present
        TrustedOriginMatcher.MatchResult originResult = originMatcher.evaluateOrigin(request.getHeader("Origin"));
        if (originResult == TrustedOriginMatcher.MatchResult.NULL_ORIGIN) {
            reject(request, response, HttpStatus.FORBIDDEN, "ORIGIN_NULL",
                    "Origin: null is unconditionally rejected on production endpoints.");
            return;
        }
        if (originResult == TrustedOriginMatcher.MatchResult.UNTRUSTED) {
            reject(request, response, HttpStatus.FORBIDDEN, "ORIGIN_UNTRUSTED",
                    "Untrusted Origin header rejected by production defense-in-depth.");
            return;
        }

        // 2. Reject cross-site Fetch Metadata when present
        String secFetchSite = request.getHeader("Sec-Fetch-Site");
        if (secFetchSite != null && !secFetchSite.isBlank() && !"same-origin".equalsIgnoreCase(secFetchSite.trim())) {
            reject(request, response, HttpStatus.FORBIDDEN, "FETCH_METADATA_CROSS_SITE",
                    "Cross-site Sec-Fetch-Site rejected on production banking endpoint.");
            return;
        }

        // 3. Enforce application/json on banking transfers so simple HTML form/text types fail fast
        if ("/api/bank/transfers".equals(uri)) {
            String ct = request.getContentType();
            if (ct == null || !ct.toLowerCase().startsWith(MediaType.APPLICATION_JSON_VALUE)) {
                reject(request, response, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "CONTENT_TYPE_INVALID",
                        "Production banking transfers require application/json.");
                return;
            }
        }

        filterChain.doFilter(request, response);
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
}
