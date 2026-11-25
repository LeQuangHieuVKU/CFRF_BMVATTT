package com.csrflab.lab;

import com.csrflab.auth.User;
import com.csrflab.banking.Account;
import com.csrflab.banking.Transaction;
import com.csrflab.inspector.SecurityEvent;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "attack_simulations")
public class AttackSimulation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "initiated_by_user_id", nullable = false)
    private User initiatedByUser;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "victim_account_id", nullable = false)
    private Account victimAccount;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "target_account_id", nullable = false)
    private Account targetAccount;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "security_event_id")
    private SecurityEvent securityEvent;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "transaction_id")
    private Transaction transaction;

    @Column(name = "attack_vector", nullable = false, length = 32)
    private String attackVector;

    @Column(name = "target_mode", nullable = false, length = 48)
    private String targetMode;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "victim_balance_before", nullable = false, precision = 15, scale = 2)
    private BigDecimal victimBalanceBefore;

    @Column(name = "victim_balance_after", precision = 15, scale = 2)
    private BigDecimal victimBalanceAfter;

    @Column(nullable = false, length = 16)
    private String verdict;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public User getInitiatedByUser() { return initiatedByUser; }
    public void setInitiatedByUser(User initiatedByUser) { this.initiatedByUser = initiatedByUser; }
    public Account getVictimAccount() { return victimAccount; }
    public void setVictimAccount(Account victimAccount) { this.victimAccount = victimAccount; }
    public Account getTargetAccount() { return targetAccount; }
    public void setTargetAccount(Account targetAccount) { this.targetAccount = targetAccount; }
    public SecurityEvent getSecurityEvent() { return securityEvent; }
    public void setSecurityEvent(SecurityEvent securityEvent) { this.securityEvent = securityEvent; }
    public Transaction getTransaction() { return transaction; }
    public void setTransaction(Transaction transaction) { this.transaction = transaction; }
    public String getAttackVector() { return attackVector; }
    public void setAttackVector(String attackVector) { this.attackVector = attackVector; }
    public String getTargetMode() { return targetMode; }
    public void setTargetMode(String targetMode) { this.targetMode = targetMode; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public BigDecimal getVictimBalanceBefore() { return victimBalanceBefore; }
    public void setVictimBalanceBefore(BigDecimal victimBalanceBefore) { this.victimBalanceBefore = victimBalanceBefore; }
    public BigDecimal getVictimBalanceAfter() { return victimBalanceAfter; }
    public void setVictimBalanceAfter(BigDecimal victimBalanceAfter) { this.victimBalanceAfter = victimBalanceAfter; }
    public String getVerdict() { return verdict; }
    public void setVerdict(String verdict) { this.verdict = verdict; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
