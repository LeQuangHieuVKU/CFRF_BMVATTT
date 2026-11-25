package com.csrflab.common;

import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.InetAddress;
import java.time.Instant;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class LoopbackGuardFilter extends OncePerRequestFilter {

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/lab/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (!isLoopback(request.getRemoteAddr())) {
            RequestRecordingContext.setOutcome(request, "REJECTED", "NON_LOOPBACK_CLIENT");
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            String corrId = RequestRecordingContext.getCorrelationId(request);
            response.getWriter().write("""
                    {"timestamp":"%s","status":403,"error":"Forbidden","reasonCode":"NON_LOOPBACK_CLIENT","message":"Lab endpoints are restricted to local loopback addresses.","path":"%s","correlationId":"%s"}
                    """.formatted(Instant.now(), request.getRequestURI(), corrId));
            return;
        }
        filterChain.doFilter(request, response);
    }

    private static boolean isLoopback(String remoteAddr) {
        if (remoteAddr == null || remoteAddr.isBlank()) {
            return false;
        }
        try {
            return InetAddress.getByName(remoteAddr).isLoopbackAddress();
        } catch (Exception ex) {
            return false;
        }
    }
}
