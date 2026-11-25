package com.csrflab.banking;

import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/bank")
public class BankingController {

    private final BankingService bankingService;
    private final AccountRepository accountRepository;

    public BankingController(BankingService bankingService, AccountRepository accountRepository) {
        this.bankingService = bankingService;
        this.accountRepository = accountRepository;
    }

    public record AccountDto(Long id, String accountNumber, BigDecimal balance, String currency, String status) {}
    public record DirectoryEntryDto(String accountNumber, String ownerUsername) {}
    public record TransactionDto(
            Long id,
            String fromAccountNumber,
            String toAccountNumber,
            BigDecimal amount,
            String status,
            String initiatedVia,
            String note,
            Long securityEventId,
            Instant createdAt
    ) {}

    public record BankTransferRequest(
            @NotBlank(message = "Source account is required") String fromAccountNumber,
            @NotBlank(message = "Destination account is required") String toAccountNumber,
            @NotNull(message = "Amount is required")
            @DecimalMin(value = "0.01", message = "Amount must be at least 0.01") BigDecimal amount,
            String note
    ) {}

    @GetMapping("/accounts")
    public List<AccountDto> accounts(Authentication auth) {
        return bankingService.listUserAccounts(auth.getName()).stream()
                .map(a -> new AccountDto(a.getId(), a.getAccountNumber(), a.getBalance(), a.getCurrency(), a.getStatus()))
                .toList();
    }

    @GetMapping("/accounts/directory")
    @Transactional(readOnly = true)
    public List<DirectoryEntryDto> directory() {
        return accountRepository.findAllByOrderByIdAsc().stream()
                .map(a -> new DirectoryEntryDto(a.getAccountNumber(), a.getUser().getUsername()))
                .toList();
    }

    @GetMapping("/transactions")
    public List<TransactionDto> transactions(Authentication auth) {
        return bankingService.listUserTransactions(auth.getName()).stream()
                .limit(100)
                .map(t -> new TransactionDto(
                        t.getId(),
                        t.getFromAccount().getAccountNumber(),
                        t.getToAccount().getAccountNumber(),
                        t.getAmount(),
                        t.getStatus(),
                        t.getInitiatedVia(),
                        t.getNote(),
                        t.getSecurityEvent() != null ? t.getSecurityEvent().getId() : null,
                        t.getCreatedAt()
                ))
                .toList();
    }

    @PostMapping("/transfers")
    public ResponseEntity<BankingService.TransferReceipt> transfer(@Valid @RequestBody BankTransferRequest req,
                                                                   Authentication auth,
                                                                   HttpServletRequest request) {
        Long eventId = RequestRecordingContext.getEventId(request);
        BankingService.TransferReceipt receipt = bankingService.transfer(
                auth.getName(),
                req.fromAccountNumber(),
                req.toAccountNumber(),
                req.amount(),
                "BANK_UI_PRODUCTION",
                req.note(),
                eventId
        );
        RequestRecordingContext.setOutcome(request, "ALLOWED", "VALID");
        return ResponseEntity.ok(receipt);
    }
}
