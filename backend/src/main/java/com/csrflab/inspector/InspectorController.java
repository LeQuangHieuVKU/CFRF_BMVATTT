package com.csrflab.inspector;

import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/inspector")
public class InspectorController {

    private final SecurityEventRepository securityEventRepository;

    public InspectorController(SecurityEventRepository securityEventRepository) {
        this.securityEventRepository = securityEventRepository;
    }

    public record SecurityEventDto(
            Long id,
            String correlationId,
            Instant occurredAt,
            String httpMethod,
            String requestPath,
            String chainName,
            String protectionMode,
            String originHeader,
            String refererHeader,
            String secFetchSite,
            String secFetchMode,
            String secFetchDest,
            String contentType,
            boolean sessionCookiePresent,
            boolean authenticatedPrincipalPresent,
            boolean csrfCookiePresent,
            boolean csrfTokenSubmitted,
            String csrfTokenTransport,
            String configuredSamesiteMode,
            int httpStatus,
            String decision,
            String reasonCode,
            long latencyMs
    ) {}

    @GetMapping("/events")
    public List<SecurityEventDto> listEvents(
            @RequestParam(required = false) String protectionMode,
            @RequestParam(required = false) String decision,
            @RequestParam(required = false) String reasonCode,
            @RequestParam(required = false) String search) {
        String modeFilter = normalizeFilter(protectionMode);
        String decisionFilter = normalizeFilter(decision);
        String reasonFilter = normalizeFilter(reasonCode);
        String searchFilter = search != null && !search.isBlank() ? search.trim().toLowerCase(Locale.ROOT) : null;

        // ponytail: in-memory filter over local lab events; ceiling ~10k rows before switching to JPA Specifications + Pageable
        return securityEventRepository.findAll(Sort.by(Sort.Direction.DESC, "occurredAt", "id")).stream()
                .filter(e -> modeFilter == null || modeFilter.equalsIgnoreCase(e.getProtectionMode()))
                .filter(e -> decisionFilter == null || decisionFilter.equalsIgnoreCase(e.getDecision()))
                .filter(e -> reasonFilter == null || reasonFilter.equalsIgnoreCase(e.getReasonCode()))
                .filter(e -> searchFilter == null || matchesSearch(e, searchFilter))
                .limit(200)
                .map(InspectorController::toDto)
                .toList();
    }

    @GetMapping("/events/{id}")
    public SecurityEventDto getEvent(@PathVariable Long id) {
        SecurityEvent event = securityEventRepository.findById(id)
                .orElseThrow(() -> new LabDomainException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Security event not found."));
        return toDto(event);
    }

    private static String normalizeFilter(String value) {
        if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.trim())) {
            return null;
        }
        return value.trim();
    }

    private static boolean matchesSearch(SecurityEvent e, String q) {
        return contains(e.getCorrelationId(), q)
                || contains(e.getRequestPath(), q)
                || contains(e.getHttpMethod(), q)
                || contains(e.getProtectionMode(), q)
                || contains(e.getChainName(), q)
                || contains(e.getOriginHeader(), q)
                || contains(e.getRefererHeader(), q)
                || contains(e.getSecFetchSite(), q)
                || contains(e.getDecision(), q)
                || contains(e.getReasonCode(), q);
    }

    private static boolean contains(String field, String q) {
        return field != null && field.toLowerCase(Locale.ROOT).contains(q);
    }

    private static SecurityEventDto toDto(SecurityEvent e) {
        return new SecurityEventDto(
                e.getId(),
                e.getCorrelationId(),
                e.getOccurredAt(),
                e.getHttpMethod(),
                e.getRequestPath(),
                e.getChainName(),
                e.getProtectionMode(),
                e.getOriginHeader(),
                e.getRefererHeader(),
                e.getSecFetchSite(),
                e.getSecFetchMode(),
                e.getSecFetchDest(),
                e.getContentType(),
                e.isSessionCookiePresent(),
                e.isAuthenticatedPrincipalPresent(),
                e.isCsrfCookiePresent(),
                e.isCsrfTokenSubmitted(),
                e.getCsrfTokenTransport(),
                e.getConfiguredSamesiteMode(),
                e.getHttpStatus(),
                e.getDecision(),
                e.getReasonCode(),
                e.getLatencyMs()
        );
    }
}
