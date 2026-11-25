package com.csrflab.testing;

import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import com.csrflab.inspector.SecurityEvent;
import com.csrflab.inspector.SecurityEventRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/tests")
public class TestManagementController {

    private static final Set<String> VALID_RUN_STATUSES = Set.of("PASS", "FAIL", "BLOCKED", "SKIPPED");

    private final SecurityTestCaseRepository testCaseRepository;
    private final SecurityTestRunRepository testRunRepository;
    private final SecurityEventRepository securityEventRepository;

    public TestManagementController(SecurityTestCaseRepository testCaseRepository,
                                    SecurityTestRunRepository testRunRepository,
                                    SecurityEventRepository securityEventRepository) {
        this.testCaseRepository = testCaseRepository;
        this.testRunRepository = testRunRepository;
        this.securityEventRepository = securityEventRepository;
    }

    public record CreateTestRunRequest(
            @NotBlank(message = "Test ID is required") String testId,
            Long securityEventId,
            @NotNull(message = "Actual HTTP status is required") Integer actualHttpStatus,
            @NotBlank(message = "Run status is required") String status,
            String browserEnvironment,
            String evidenceNotes
    ) {}

    public record TestRunDto(
            Long id,
            String testId,
            String testTitle,
            Long securityEventId,
            String correlationId,
            int actualHttpStatus,
            String status,
            String browserEnvironment,
            String evidenceNotes,
            Instant executedAt
    ) {}

    public record TestCaseWithLatestRunDto(
            String testId,
            String category,
            String title,
            String objective,
            int expectedHttpStatus,
            String expectedDecision,
            String latestStatus,
            Integer latestActualHttpStatus,
            Long latestRunId,
            Long latestSecurityEventId,
            Instant latestExecutedAt,
            long runCount
    ) {}

    @GetMapping("/cases")
    @Transactional(readOnly = true)
    public List<TestCaseWithLatestRunDto> listCases() {
        List<SecurityTestCase> cases = testCaseRepository.findAllByOrderByTestIdAsc();
        List<SecurityTestRun> runs = testRunRepository.findAllWithDetailsOrderByExecutedAtDesc();

        Map<String, SecurityTestRun> latestByTestId = new LinkedHashMap<>();
        Map<String, Long> countByTestId = new LinkedHashMap<>();
        for (SecurityTestRun run : runs) {
            String tid = run.getTestCase().getTestId();
            latestByTestId.putIfAbsent(tid, run);
            countByTestId.merge(tid, 1L, Long::sum);
        }

        return cases.stream()
                .map(tc -> {
                    SecurityTestRun latest = latestByTestId.get(tc.getTestId());
                    return new TestCaseWithLatestRunDto(
                            tc.getTestId(),
                            tc.getCategory(),
                            tc.getTitle(),
                            tc.getObjective(),
                            tc.getExpectedHttpStatus(),
                            tc.getExpectedDecision(),
                            latest != null ? latest.getStatus() : "NOT_RUN",
                            latest != null ? latest.getActualHttpStatus() : null,
                            latest != null ? latest.getId() : null,
                            latest != null && latest.getSecurityEvent() != null ? latest.getSecurityEvent().getId() : null,
                            latest != null ? latest.getExecutedAt() : null,
                            countByTestId.getOrDefault(tc.getTestId(), 0L)
                    );
                })
                .toList();
    }

    @GetMapping("/runs")
    @Transactional(readOnly = true)
    public List<TestRunDto> listRuns() {
        return testRunRepository.findAllWithDetailsOrderByExecutedAtDesc().stream()
                .map(TestManagementController::toRunDto)
                .toList();
    }

    @PostMapping("/runs")
    @Transactional
    public ResponseEntity<TestRunDto> createRun(@Valid @RequestBody CreateTestRunRequest req) {
        String normalizedTestId = req.testId().trim().toUpperCase();
        SecurityTestCase testCase = testCaseRepository.findById(normalizedTestId)
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TEST_CASE",
                        "Unknown security test case: " + req.testId()));

        String normalizedStatus = req.status().trim().toUpperCase();
        if (!VALID_RUN_STATUSES.contains(normalizedStatus)) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TEST_RUN",
                    "Status must be one of PASS, FAIL, BLOCKED, SKIPPED.");
        }

        SecurityEvent linkedEvent = null;
        if (req.securityEventId() != null) {
            linkedEvent = securityEventRepository.findById(req.securityEventId())
                    .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "EVENT_NOT_FOUND",
                            "Referenced securityEventId does not exist."));
        }

        SecurityTestRun run = new SecurityTestRun();
        run.setTestCase(testCase);
        run.setSecurityEvent(linkedEvent);
        run.setActualHttpStatus(req.actualHttpStatus());
        run.setStatus(normalizedStatus);
        run.setBrowserEnvironment(req.browserEnvironment() != null
                ? truncate(req.browserEnvironment().trim(), 128) : null);
        run.setEvidenceNotes(req.evidenceNotes());
        run.setExecutedAt(Instant.now());

        SecurityTestRun saved = testRunRepository.save(run);
        return ResponseEntity.status(HttpStatus.CREATED).body(toRunDto(saved));
    }

    @GetMapping("/export")
    @Transactional(readOnly = true)
    public ResponseEntity<?> export(@RequestParam(defaultValue = "markdown") String format) {
        List<TestCaseWithLatestRunDto> cases = listCases();
        List<TestRunDto> runs = listRuns();

        if ("json".equalsIgnoreCase(format.trim())) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("generatedAt", Instant.now());
            payload.put("totalCases", cases.size());
            payload.put("totalRuns", runs.size());
            payload.put("cases", cases);
            payload.put("runs", runs);
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload);
        }

        if (!"markdown".equalsIgnoreCase(format.trim())) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_EXPORT_FORMAT",
                    "Supported export formats are markdown and json.");
        }

        StringBuilder md = new StringBuilder();
        md.append("# CSRF Security Lab — Verification Evidence Report\n\n");
        md.append("Generated at: ").append(Instant.now()).append("\n\n");
        md.append("## Test Case Summary (TC01–TC15)\n\n");
        md.append("| Test ID | Category | Title | Expected | Latest Status | Actual HTTP | Event ID | Runs |\n");
        md.append("|---|---|---|---|---|---:|---:|---:|\n");
        for (TestCaseWithLatestRunDto tc : cases) {
            md.append("| ").append(tc.testId())
                    .append(" | ").append(escapeMd(tc.category()))
                    .append(" | ").append(escapeMd(tc.title()))
                    .append(" | ").append(tc.expectedHttpStatus()).append(" ").append(tc.expectedDecision())
                    .append(" | ").append(tc.latestStatus())
                    .append(" | ").append(tc.latestActualHttpStatus() != null ? tc.latestActualHttpStatus() : "-")
                    .append(" | ").append(tc.latestSecurityEventId() != null ? tc.latestSecurityEventId() : "-")
                    .append(" | ").append(tc.runCount())
                    .append(" |\n");
        }

        md.append("\n## Recorded Test Runs\n\n");
        if (runs.isEmpty()) {
            md.append("_No verification runs recorded yet._\n");
        } else {
            md.append("| Run ID | Test ID | Status | Actual HTTP | Event ID | Environment | Notes | Executed At |\n");
            md.append("|---:|---|---|---:|---:|---|---|---|\n");
            for (TestRunDto r : runs) {
                md.append("| ").append(r.id())
                        .append(" | ").append(r.testId())
                        .append(" | ").append(r.status())
                        .append(" | ").append(r.actualHttpStatus())
                        .append(" | ").append(r.securityEventId() != null ? r.securityEventId() : "-")
                        .append(" | ").append(escapeMd(r.browserEnvironment()))
                        .append(" | ").append(escapeMd(r.evidenceNotes()))
                        .append(" | ").append(r.executedAt())
                        .append(" |\n");
            }
        }

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/markdown; charset=UTF-8"))
                .body(md.toString());
    }

    private static TestRunDto toRunDto(SecurityTestRun r) {
        SecurityEvent ev = r.getSecurityEvent();
        return new TestRunDto(
                r.getId(),
                r.getTestCase().getTestId(),
                r.getTestCase().getTitle(),
                ev != null ? ev.getId() : null,
                ev != null ? ev.getCorrelationId() : null,
                r.getActualHttpStatus(),
                r.getStatus(),
                r.getBrowserEnvironment(),
                r.getEvidenceNotes(),
                r.getExecutedAt()
        );
    }

    private static String truncate(String val, int max) {
        return val.length() <= max ? val : val.substring(0, max);
    }

    private static String escapeMd(String value) {
        if (value == null || value.isBlank()) {
            return "-";
        }
        return value.replace("|", "\\|").replace("\r", " ").replace("\n", " ");
    }
}
