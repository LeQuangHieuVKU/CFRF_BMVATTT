package com.csrflab.monitoring;

import com.csrflab.inspector.SecurityEvent;
import com.csrflab.inspector.SecurityEventRepository;
import com.csrflab.lab.AttackSimulation;
import com.csrflab.lab.AttackSimulationRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/monitoring")
public class MonitoringController {

    private static final Set<String> MISSING_TOKEN_REASONS = Set.of(
            "CSRF_TOKEN_MISSING",
            "DOUBLE_SUBMIT_COOKIE_MISSING"
    );

    private static final Set<String> INVALID_OR_MISMATCHED_REASONS = Set.of(
            "CSRF_TOKEN_INVALID",
            "CSRF_TOKEN_MISMATCH",
            "DOUBLE_SUBMIT_MISMATCH",
            "DOUBLE_SUBMIT_SIGNATURE_INVALID"
    );

    private static final Set<String> UNTRUSTED_ORIGIN_REASONS = Set.of(
            "ORIGIN_MISSING",
            "ORIGIN_NULL",
            "ORIGIN_UNTRUSTED",
            "REFERER_MISSING",
            "REFERER_UNTRUSTED",
            "FETCH_METADATA_CROSS_SITE",
            "FETCH_METADATA_MISSING"
    );

    private static final List<String> CANONICAL_MODES = List.of(
            "VULNERABLE",
            "SYNCHRONIZER_TOKEN",
            "DOUBLE_SUBMIT_NAIVE",
            "DOUBLE_SUBMIT_SIGNED",
            "ORIGIN_VALIDATION",
            "REFERER_VALIDATION",
            "FETCH_METADATA",
            "PRODUCTION_LAYERED"
    );

    private final SecurityEventRepository securityEventRepository;
    private final AttackSimulationRepository simulationRepository;

    public MonitoringController(SecurityEventRepository securityEventRepository,
                                AttackSimulationRepository simulationRepository) {
        this.securityEventRepository = securityEventRepository;
        this.simulationRepository = simulationRepository;
    }

    public record MonitoringSummaryDto(
            long totalRequests,
            long acceptedRequests,
            long rejectedRequests,
            long missingTokenCount,
            long invalidOrMismatchedTokenCount,
            long untrustedOriginCount,
            Map<String, Long> byReasonCode,
            Map<String, Long> byProtectionMode
    ) {}

    public record ModeComparisonDto(
            String mode,
            long total,
            long allowed,
            long rejected,
            long exploitedSimulations,
            long blockedSimulations
    ) {}

    @GetMapping("/summary")
    public MonitoringSummaryDto summary() {
        List<SecurityEvent> events = securityEventRepository.findAll();

        long accepted = 0;
        long rejected = 0;
        long missingToken = 0;
        long invalidOrMismatched = 0;
        long untrustedOrigin = 0;
        Map<String, Long> byReason = new LinkedHashMap<>();
        Map<String, Long> byMode = new LinkedHashMap<>();

        for (SecurityEvent e : events) {
            if ("ALLOWED".equalsIgnoreCase(e.getDecision())) {
                accepted++;
            } else if ("REJECTED".equalsIgnoreCase(e.getDecision())) {
                rejected++;
            }

            String reason = e.getReasonCode() != null ? e.getReasonCode() : "UNKNOWN";
            if (MISSING_TOKEN_REASONS.contains(reason)) {
                missingToken++;
            }
            if (INVALID_OR_MISMATCHED_REASONS.contains(reason)) {
                invalidOrMismatched++;
            }
            if (UNTRUSTED_ORIGIN_REASONS.contains(reason)) {
                untrustedOrigin++;
            }
            byReason.merge(reason, 1L, Long::sum);

            String mode = e.getProtectionMode() != null ? e.getProtectionMode() : "UNKNOWN";
            byMode.merge(mode, 1L, Long::sum);
        }

        return new MonitoringSummaryDto(
                events.size(),
                accepted,
                rejected,
                missingToken,
                invalidOrMismatched,
                untrustedOrigin,
                byReason,
                byMode
        );
    }

    @GetMapping("/comparison")
    public List<ModeComparisonDto> comparison() {
        List<SecurityEvent> events = securityEventRepository.findAll();
        List<AttackSimulation> simulations = simulationRepository.findAll();

        Set<String> orderedModes = new LinkedHashSet<>(CANONICAL_MODES);
        for (SecurityEvent e : events) {
            if (e.getProtectionMode() != null && !"AUTH_SESSION".equalsIgnoreCase(e.getProtectionMode())) {
                orderedModes.add(normalizeMode(e.getProtectionMode()));
            }
        }
        for (AttackSimulation s : simulations) {
            if (s.getTargetMode() != null) {
                orderedModes.add(normalizeMode(s.getTargetMode()));
            }
        }

        Map<String, long[]> stats = new LinkedHashMap<>();
        for (String mode : orderedModes) {
            stats.put(mode, new long[5]); // [total, allowed, rejected, exploited, blocked]
        }

        for (SecurityEvent e : events) {
            if (e.getProtectionMode() == null) {
                continue;
            }
            long[] bucket = stats.get(normalizeMode(e.getProtectionMode()));
            if (bucket == null) {
                continue;
            }
            bucket[0]++;
            if ("ALLOWED".equalsIgnoreCase(e.getDecision())) {
                bucket[1]++;
            } else if ("REJECTED".equalsIgnoreCase(e.getDecision())) {
                bucket[2]++;
            }
        }

        for (AttackSimulation s : simulations) {
            if (s.getTargetMode() == null) {
                continue;
            }
            long[] bucket = stats.get(normalizeMode(s.getTargetMode()));
            if (bucket == null) {
                continue;
            }
            if ("EXPLOITED".equalsIgnoreCase(s.getVerdict())) {
                bucket[3]++;
            } else if ("BLOCKED".equalsIgnoreCase(s.getVerdict())) {
                bucket[4]++;
            }
        }

        List<ModeComparisonDto> result = new ArrayList<>(stats.size());
        for (Map.Entry<String, long[]> entry : stats.entrySet()) {
            long[] c = entry.getValue();
            result.add(new ModeComparisonDto(entry.getKey(), c[0], c[1], c[2], c[3], c[4]));
        }
        return result;
    }

    private static String normalizeMode(String mode) {
        return mode.trim().toUpperCase().replace('-', '_');
    }
}
