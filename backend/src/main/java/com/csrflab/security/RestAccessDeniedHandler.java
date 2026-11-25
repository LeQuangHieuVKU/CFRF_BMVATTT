package com.csrflab.security;

import com.csrflab.common.ApiError;
import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.MissingCsrfTokenException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

@Component
public class RestAccessDeniedHandler implements AccessDeniedHandler {

    private final ObjectMapper objectMapper;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;

    public RestAccessDeniedHandler(ObjectMapper objectMapper,
                                   RestAuthenticationEntryPoint authenticationEntryPoint) {
        this.objectMapper = objectMapper;
        this.authenticationEntryPoint = authenticationEntryPoint;
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response, AccessDeniedException accessDeniedException)
            throws IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            authenticationEntryPoint.commence(
                    request,
                    response,
                    new InsufficientAuthenticationException("Authentication is required or the session has expired.")
            );
            return;
        }

        String existingReason = (String) request.getAttribute(RequestRecordingContext.ATTR_REASON_CODE);
        String reasonCode = existingReason != null ? existingReason : classifyAccessDenied(request, accessDeniedException);
        RequestRecordingContext.setOutcome(request, "REJECTED", reasonCode);

        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiError error = new ApiError(
                Instant.now(),
                HttpStatus.FORBIDDEN.value(),
                HttpStatus.FORBIDDEN.getReasonPhrase(),
                reasonCode,
                accessDeniedException.getMessage() != null ? accessDeniedException.getMessage() : "Forbidden",
                request.getRequestURI(),
                RequestRecordingContext.getCorrelationId(request)
        );
        objectMapper.writeValue(response.getWriter(), error);
    }

    private String classifyAccessDenied(HttpServletRequest request, AccessDeniedException ex) {
        if (ex instanceof MissingCsrfTokenException) {
            return "CSRF_TOKEN_MISSING";
        }
        if (ex instanceof CsrfException) {
            String submitted = extractSubmittedToken(request);
            if (submitted == null || submitted.isBlank()) {
                return "CSRF_TOKEN_MISSING";
            }
            return isWellFormedCsrfToken(submitted) ? "CSRF_TOKEN_MISMATCH" : "CSRF_TOKEN_INVALID";
        }
        if (request.getRequestURI().startsWith("/api/admin/")) {
            return "INSUFFICIENT_ROLE";
        }
        return "ACCESS_DENIED";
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

    private static boolean isWellFormedCsrfToken(String token) {
        try {
            UUID.fromString(token);
            return true;
        } catch (IllegalArgumentException ignored) {
            // Check Spring Security XorCsrfTokenRequestAttributeHandler Base64URL masked format (72 bytes)
            try {
                byte[] decoded = Base64.getUrlDecoder().decode(token);
                return decoded.length == 72;
            } catch (IllegalArgumentException e) {
                return false;
            }
        }
    }
}
