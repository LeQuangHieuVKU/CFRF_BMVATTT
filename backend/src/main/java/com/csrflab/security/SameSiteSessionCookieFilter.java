package com.csrflab.security;

import com.csrflab.common.LabSettingsService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;
import jakarta.servlet.http.HttpSession;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collection;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 30)
public class SameSiteSessionCookieFilter extends OncePerRequestFilter {

    private final LabSettingsService labSettingsService;

    public SameSiteSessionCookieFilter(LabSettingsService labSettingsService) {
        this.labSettingsService = labSettingsService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        SameSiteResponseWrapper wrapped = new SameSiteResponseWrapper(response, request.isSecure());
        filterChain.doFilter(request, wrapped);
    }

    public void writeSessionCookieHeader(HttpServletRequest request, HttpServletResponse response, HttpSession session) {
        LabSettingsService.SameSiteMode mode = labSettingsService.getSameSiteMode();
        boolean secure = mode == LabSettingsService.SameSiteMode.NONE || request.isSecure();
        ResponseCookie cookie = ResponseCookie.from("JSESSIONID", session.getId())
                .httpOnly(true)
                .secure(secure)
                .path("/")
                .sameSite(mode.getAttributeValue())
                .build();
        response.setHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    public void clearSessionCookieHeader(HttpServletRequest request, HttpServletResponse response) {
        LabSettingsService.SameSiteMode mode = labSettingsService.getSameSiteMode();
        boolean secure = mode == LabSettingsService.SameSiteMode.NONE || request.isSecure();
        ResponseCookie cookie = ResponseCookie.from("JSESSIONID", "")
                .httpOnly(true)
                .secure(secure)
                .path("/")
                .maxAge(0)
                .sameSite(mode.getAttributeValue())
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private String rewriteSessionSetCookie(String headerValue, boolean isSecureRequest) {
        if (headerValue == null || !headerValue.startsWith("JSESSIONID=")) {
            return headerValue;
        }
        String firstSegment = headerValue.split(";", 2)[0];
        String sessionId = firstSegment.substring("JSESSIONID=".length());
        if (sessionId.isEmpty()) {
            return headerValue;
        }
        LabSettingsService.SameSiteMode mode = labSettingsService.getSameSiteMode();
        boolean secure = mode == LabSettingsService.SameSiteMode.NONE || isSecureRequest;
        return ResponseCookie.from("JSESSIONID", sessionId)
                .httpOnly(true)
                .secure(secure)
                .path("/")
                .sameSite(mode.getAttributeValue())
                .build()
                .toString();
    }

    private class SameSiteResponseWrapper extends HttpServletResponseWrapper {
        private final boolean secureRequest;

        SameSiteResponseWrapper(HttpServletResponse response, boolean secureRequest) {
            super(response);
            this.secureRequest = secureRequest;
        }

        @Override
        public void addHeader(String name, String value) {
            if (HttpHeaders.SET_COOKIE.equalsIgnoreCase(name)) {
                super.addHeader(name, rewriteSessionSetCookie(value, secureRequest));
                return;
            }
            super.addHeader(name, value);
        }

        @Override
        public void setHeader(String name, String value) {
            if (HttpHeaders.SET_COOKIE.equalsIgnoreCase(name)) {
                super.setHeader(name, rewriteSessionSetCookie(value, secureRequest));
                return;
            }
            super.setHeader(name, value);
        }

        @Override
        public Collection<String> getHeaders(String name) {
            return super.getHeaders(name);
        }
    }
}
