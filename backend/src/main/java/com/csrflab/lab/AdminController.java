package com.csrflab.lab;

import com.csrflab.banking.Account;
import com.csrflab.banking.AccountRepository;
import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import com.csrflab.common.LabSettingsService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private static final Map<String, BigDecimal> SEEDED_BALANCES = new LinkedHashMap<>();

    static {
        SEEDED_BALANCES.put("ACC-ALICE-001", new BigDecimal("10000.00"));
        SEEDED_BALANCES.put("ACC-ALICE-002", new BigDecimal("2500.00"));
        SEEDED_BALANCES.put("ACC-BOB-001", new BigDecimal("5000.00"));
        SEEDED_BALANCES.put("ACC-MALLORY-001", new BigDecimal("1000.00"));
        SEEDED_BALANCES.put("ACC-ADMIN-001", new BigDecimal("25000.00"));
    }

    private final LabSettingsService labSettingsService;
    private final AccountRepository accountRepository;

    public AdminController(LabSettingsService labSettingsService, AccountRepository accountRepository) {
        this.labSettingsService = labSettingsService;
        this.accountRepository = accountRepository;
    }

    public record AdminSettingsDto(
            String sameSiteMode,
            boolean allowMissingReferer,
            boolean fetchMetadataFallbackToOrigin,
            boolean vulnerableEnabled
    ) {}

    public record UpdateSettingsRequest(
            String sameSiteMode,
            Boolean allowMissingReferer,
            Boolean fetchMetadataFallbackToOrigin
    ) {}

    @GetMapping("/settings")
    public AdminSettingsDto getSettings() {
        return currentSettings();
    }

    @PutMapping("/settings")
    public ResponseEntity<AdminSettingsDto> updateSettings(@RequestBody UpdateSettingsRequest req) {
        if (req.sameSiteMode() != null && !req.sameSiteMode().isBlank()) {
            try {
                LabSettingsService.SameSiteMode parsed =
                        LabSettingsService.SameSiteMode.valueOf(req.sameSiteMode().trim().toUpperCase());
                labSettingsService.setSameSiteMode(parsed);
            } catch (IllegalArgumentException ex) {
                throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST",
                        "Unsupported SameSite mode: " + req.sameSiteMode());
            }
        }
        if (req.allowMissingReferer() != null) {
            labSettingsService.setAllowMissingReferer(req.allowMissingReferer());
        }
        if (req.fetchMetadataFallbackToOrigin() != null) {
            labSettingsService.setFetchMetadataFallbackToOrigin(req.fetchMetadataFallbackToOrigin());
        }
        return ResponseEntity.ok(currentSettings());
    }

    @PostMapping("/reset-demo")
    @Transactional
    public ResponseEntity<Map<String, Object>> resetDemo() {
        Map<String, BigDecimal> restored = new LinkedHashMap<>();
        for (Map.Entry<String, BigDecimal> entry : SEEDED_BALANCES.entrySet()) {
            accountRepository.findByAccountNumber(entry.getKey()).ifPresent(acc -> {
                acc.setBalance(entry.getValue());
                accountRepository.save(acc);
                restored.put(entry.getKey(), entry.getValue());
            });
        }
        return ResponseEntity.ok(Map.of(
                "reset", true,
                "accountsReset", restored.size(),
                "balances", restored
        ));
    }

    private AdminSettingsDto currentSettings() {
        return new AdminSettingsDto(
                labSettingsService.getSameSiteMode().name(),
                labSettingsService.isAllowMissingReferer(),
                labSettingsService.isFetchMetadataFallbackToOrigin(),
                labSettingsService.isVulnerableEnabled()
        );
    }
}
