package com.csrflab.lab;

import com.csrflab.banking.BankingService;
import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.Map;

@RestController
@RequestMapping("/api/lab/vulnerable")
@Profile("lab")
@ConditionalOnProperty(name = "app.lab.vulnerable-enabled", havingValue = "true")
public class VulnerableLabController {

    private final BankingService bankingService;
    private final LabPayloadParser payloadParser;

    public VulnerableLabController(BankingService bankingService, LabPayloadParser payloadParser) {
        this.bankingService = bankingService;
        this.payloadParser = payloadParser;
    }

    @PostMapping("/transfer")
    public ResponseEntity<Map<String, Object>> vulnerablePostTransfer(Authentication auth, HttpServletRequest request) {
        LabPayloadParser.TransferInput input = payloadParser.parse(request);
        Long eventId = RequestRecordingContext.getEventId(request);
        BankingService.TransferReceipt receipt = bankingService.transfer(
                auth.getName(),
                input.fromAccountNumber(),
                input.toAccountNumber(),
                input.amount(),
                "LAB_VULNERABLE_POST",
                input.note() != null ? input.note() : "Vulnerable POST endpoint transfer",
                eventId
        );
        RequestRecordingContext.setOutcome(request, "ALLOWED", "VALID");
        return ResponseEntity.ok(Map.of(
                "executed", true,
                "mode", "VULNERABLE",
                "transactionId", receipt.transactionId(),
                "fromBalanceAfter", receipt.fromBalanceAfter(),
                "securityEventId", eventId != null ? eventId : 0L
        ));
    }

    @GetMapping("/transfer-get")
    public ResponseEntity<Map<String, Object>> vulnerableGetTransfer(@RequestParam String fromAccountNumber,
                                                                     @RequestParam String toAccountNumber,
                                                                     @RequestParam BigDecimal amount,
                                                                     @RequestParam(required = false) String note,
                                                                     Authentication auth,
                                                                     HttpServletRequest request) {
        Long eventId = RequestRecordingContext.getEventId(request);
        BankingService.TransferReceipt receipt = bankingService.transfer(
                auth.getName(),
                fromAccountNumber,
                toAccountNumber,
                amount,
                "LAB_VULNERABLE_GET",
                note != null ? note : "Unsafe state-changing GET endpoint transfer",
                eventId
        );
        RequestRecordingContext.setOutcome(request, "ALLOWED", "VALID");
        return ResponseEntity.ok(Map.of(
                "executed", true,
                "mode", "VULNERABLE",
                "transactionId", receipt.transactionId(),
                "fromBalanceAfter", receipt.fromBalanceAfter(),
                "securityEventId", eventId != null ? eventId : 0L
        ));
    }
}
