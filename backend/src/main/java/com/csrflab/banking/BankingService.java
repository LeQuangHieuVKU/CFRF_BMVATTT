package com.csrflab.banking;

import com.csrflab.auth.User;
import com.csrflab.auth.UserRepository;
import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import com.csrflab.inspector.SecurityEvent;
import com.csrflab.inspector.SecurityEventRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
public class BankingService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final SecurityEventRepository securityEventRepository;

    public BankingService(AccountRepository accountRepository,
                          TransactionRepository transactionRepository,
                          UserRepository userRepository,
                          SecurityEventRepository securityEventRepository) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.userRepository = userRepository;
        this.securityEventRepository = securityEventRepository;
    }

    public record TransferReceipt(
            Long transactionId,
            String fromAccountNumber,
            String toAccountNumber,
            BigDecimal amount,
            BigDecimal fromBalanceAfter,
            Long securityEventId
    ) {}

    @Transactional(readOnly = true)
    public List<Account> listUserAccounts(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new LabDomainException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED_OR_EXPIRED", "User not found."));
        return accountRepository.findByUserIdOrderByIdAsc(user.getId());
    }

    @Transactional(readOnly = true)
    public List<Transaction> listUserTransactions(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new LabDomainException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED_OR_EXPIRED", "User not found."));
        return transactionRepository.findRecentForUser(user.getId());
    }

    @Transactional
    public TransferReceipt transfer(String actorUsername,
                                    String fromAccountNumber,
                                    String toAccountNumber,
                                    BigDecimal amount,
                                    String initiatedVia,
                                    String note,
                                    Long securityEventId) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Transfer amount must be positive.");
        }
        if (fromAccountNumber == null || toAccountNumber == null
                || fromAccountNumber.isBlank() || toAccountNumber.isBlank()
                || fromAccountNumber.trim().equals(toAccountNumber.trim())) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Source and destination accounts must differ.");
        }

        Long fromId = accountRepository.findIdByAccountNumber(fromAccountNumber.trim())
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Source account not found."));
        Long toId = accountRepository.findIdByAccountNumber(toAccountNumber.trim())
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Destination account not found."));

        // Canonical ascending account.id lock order eliminates circular wait deadlocks under opposite-direction concurrency
        long firstId = Math.min(fromId, toId);
        long secondId = Math.max(fromId, toId);
        Account firstLocked = accountRepository.findByIdForUpdate(firstId)
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Account not found."));
        Account secondLocked = accountRepository.findByIdForUpdate(secondId)
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Account not found."));

        Account fromAccount = firstLocked.getId().equals(fromId) ? firstLocked : secondLocked;
        Account toAccount = firstLocked.getId().equals(toId) ? firstLocked : secondLocked;

        if (!fromAccount.getUser().getUsername().equals(actorUsername)) {
            throw new LabDomainException(HttpStatus.FORBIDDEN, "UNAUTHORIZED_ACCOUNT_ACCESS",
                    "Authenticated user does not own source account " + fromAccount.getAccountNumber());
        }

        if (fromAccount.getBalance().compareTo(amount) < 0) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INSUFFICIENT_FUNDS", "Insufficient account balance.");
        }

        fromAccount.setBalance(fromAccount.getBalance().subtract(amount));
        toAccount.setBalance(toAccount.getBalance().add(amount));
        accountRepository.save(fromAccount);
        accountRepository.save(toAccount);

        SecurityEvent secEvent = securityEventId != null
                ? securityEventRepository.findById(securityEventId).orElse(null)
                : null;

        Transaction tx = new Transaction();
        tx.setFromAccount(fromAccount);
        tx.setToAccount(toAccount);
        tx.setSecurityEvent(secEvent);
        tx.setAmount(amount);
        tx.setStatus("COMPLETED");
        tx.setInitiatedVia(initiatedVia);
        tx.setNote(note != null && note.length() > 255 ? note.substring(0, 255) : note);
        Transaction savedTx = transactionRepository.save(tx);

        return new TransferReceipt(
                savedTx.getId(),
                fromAccount.getAccountNumber(),
                toAccount.getAccountNumber(),
                amount,
                fromAccount.getBalance(),
                securityEventId
        );
    }
}
