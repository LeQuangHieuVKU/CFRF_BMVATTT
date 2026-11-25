package com.csrflab.lab;

import com.csrflab.auth.User;
import com.csrflab.auth.UserRepository;
import com.csrflab.banking.Account;
import com.csrflab.banking.AccountRepository;
import com.csrflab.banking.Transaction;
import com.csrflab.banking.TransactionRepository;
import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import com.csrflab.inspector.SecurityEvent;
import com.csrflab.inspector.SecurityEventRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/simulations")
public class AttackSimulationController {

    private final AttackSimulationRepository simulationRepository;
    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final SecurityEventRepository securityEventRepository;

    public AttackSimulationController(AttackSimulationRepository simulationRepository,
                                      UserRepository userRepository,
                                      AccountRepository accountRepository,
                                      TransactionRepository transactionRepository,
                                      SecurityEventRepository securityEventRepository) {
        this.simulationRepository = simulationRepository;
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.securityEventRepository = securityEventRepository;
    }

    public record CreateSimulationRequest(
            @NotBlank(message = "Victim account is required") String victimAccountNumber,
            @NotBlank(message = "Target account is required") String targetAccountNumber,
            @NotNull(message = "Amount is required")
            @DecimalMin(value = "0.01", message = "Amount must be at least 0.01") BigDecimal amount,
            @NotBlank(message = "Attack vector is required") String attackVector,
            @NotBlank(message = "Target mode is required") String targetMode
    ) {}

    public record SimulationDto(
            Long id,
            String initiatedBy,
            String victimAccountNumber,
            String targetAccountNumber,
            String attackVector,
            String targetMode,
            BigDecimal amount,
            BigDecimal victimBalanceBefore,
            BigDecimal victimBalanceAfter,
            String verdict,
            Long securityEventId,
            Long transactionId,
            String reasonCode,
            Integer httpStatus,
            Instant createdAt
    ) {}

    @PostMapping
    @Transactional
    public ResponseEntity<SimulationDto> create(@Valid @RequestBody CreateSimulationRequest req,
                                                Authentication auth) {
        User user = userRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new LabDomainException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED_OR_EXPIRED", "User not found."));

        String victimNum = req.victimAccountNumber().trim();
        String targetNum = req.targetAccountNumber().trim();
        if (victimNum.equals(targetNum)) {
            throw new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Victim and target accounts must differ.");
        }

        Account victimAccount = accountRepository.findByAccountNumber(victimNum)
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Victim account not found."));
        Account targetAccount = accountRepository.findByAccountNumber(targetNum)
                .orElseThrow(() -> new LabDomainException(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", "Target account not found."));

        AttackSimulation sim = new AttackSimulation();
        sim.setInitiatedByUser(user);
        sim.setVictimAccount(victimAccount);
        sim.setTargetAccount(targetAccount);
        sim.setAttackVector(truncate(req.attackVector().trim(), 32));
        sim.setTargetMode(truncate(normalizeMode(req.targetMode()), 48));
        sim.setAmount(req.amount());
        sim.setVictimBalanceBefore(victimAccount.getBalance());
        sim.setVerdict("PENDING");
        sim.setCreatedAt(Instant.now());

        AttackSimulation saved = simulationRepository.save(sim);
        return ResponseEntity.status(HttpStatus.CREATED).body(toDto(saved));
    }

    @PostMapping("/{id}/evaluate")
    @Transactional
    public ResponseEntity<SimulationDto> evaluate(@PathVariable Long id) {
        AttackSimulation sim = simulationRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new LabDomainException(HttpStatus.NOT_FOUND, "SIMULATION_NOT_FOUND", "Simulation not found."));

        Account victim = accountRepository.findById(sim.getVictimAccount().getId())
                .orElseThrow(() -> new LabDomainException(HttpStatus.NOT_FOUND, "SIMULATION_NOT_FOUND", "Victim account not found."));

        BigDecimal balanceAfter = victim.getBalance();
        boolean exploited = balanceAfter.compareTo(sim.getVictimBalanceBefore()) < 0;
        sim.setVictimBalanceAfter(balanceAfter);
        sim.setVerdict(exploited ? "EXPLOITED" : "BLOCKED");

        Instant windowStart = sim.getCreatedAt().minusMillis(100);
        Long victimId = sim.getVictimAccount().getId();
        Long targetId = sim.getTargetAccount().getId();

        Transaction matchedTx = transactionRepository.findRecentForUser(victim.getUser().getId()).stream()
                .filter(tx -> !tx.getCreatedAt().isBefore(windowStart))
                .filter(tx -> tx.getFromAccount().getId().equals(victimId) && tx.getToAccount().getId().equals(targetId))
                .findFirst()
                .orElse(null);

        if (matchedTx != null) {
            sim.setTransaction(matchedTx);
            if (matchedTx.getSecurityEvent() != null) {
                sim.setSecurityEvent(matchedTx.getSecurityEvent());
            }
        }

        if (sim.getSecurityEvent() == null) {
            String expectedMode = normalizeMode(sim.getTargetMode());
            List<SecurityEvent> recent = securityEventRepository.findTop200ByOrderByOccurredAtDesc().stream()
                    .filter(e -> !e.getOccurredAt().isBefore(windowStart))
                    .toList();

            SecurityEvent matchedEvent = recent.stream()
                    .filter(e -> expectedMode.equalsIgnoreCase(e.getProtectionMode()))
                    .findFirst()
                    .orElseGet(() -> recent.stream()
                            .filter(e -> !"AUTH_SESSION".equalsIgnoreCase(e.getProtectionMode()))
                            .findFirst()
                            .orElse(null));
            if (matchedEvent != null) {
                sim.setSecurityEvent(matchedEvent);
            }
        }

        AttackSimulation saved = simulationRepository.save(sim);
        return ResponseEntity.ok(toDto(saved));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<SimulationDto> list() {
        return simulationRepository.findAllWithDetailsOrderByCreatedAtDesc().stream()
                .map(this::toDto)
                .toList();
    }

    private SimulationDto toDto(AttackSimulation s) {
        SecurityEvent event = s.getSecurityEvent();
        Transaction tx = s.getTransaction();
        return new SimulationDto(
                s.getId(),
                s.getInitiatedByUser().getUsername(),
                s.getVictimAccount().getAccountNumber(),
                s.getTargetAccount().getAccountNumber(),
                s.getAttackVector(),
                s.getTargetMode(),
                s.getAmount(),
                s.getVictimBalanceBefore(),
                s.getVictimBalanceAfter(),
                s.getVerdict(),
                event != null ? event.getId() : null,
                tx != null ? tx.getId() : null,
                event != null ? event.getReasonCode() : null,
                event != null ? event.getHttpStatus() : null,
                s.getCreatedAt()
        );
    }

    private static String normalizeMode(String mode) {
        return mode.trim().toUpperCase().replace('-', '_');
    }

    private static String truncate(String val, int max) {
        return val.length() <= max ? val : val.substring(0, max);
    }
}
