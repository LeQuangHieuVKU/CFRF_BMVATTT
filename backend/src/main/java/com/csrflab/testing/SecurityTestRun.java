package com.csrflab.testing;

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

import java.time.Instant;

@Entity
@Table(name = "security_test_runs")
public class SecurityTestRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "test_id", nullable = false)
    private SecurityTestCase testCase;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "security_event_id")
    private SecurityEvent securityEvent;

    @Column(name = "actual_http_status", nullable = false)
    private int actualHttpStatus;

    @Column(nullable = false, length = 16)
    private String status;

    @Column(name = "browser_environment", length = 128)
    private String browserEnvironment;

    @Column(name = "evidence_notes", columnDefinition = "TEXT")
    private String evidenceNotes;

    @Column(name = "executed_at", nullable = false)
    private Instant executedAt = Instant.now();

    public Long getId() { return id; }
    public SecurityTestCase getTestCase() { return testCase; }
    public void setTestCase(SecurityTestCase testCase) { this.testCase = testCase; }
    public SecurityEvent getSecurityEvent() { return securityEvent; }
    public void setSecurityEvent(SecurityEvent securityEvent) { this.securityEvent = securityEvent; }
    public int getActualHttpStatus() { return actualHttpStatus; }
    public void setActualHttpStatus(int actualHttpStatus) { this.actualHttpStatus = actualHttpStatus; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getBrowserEnvironment() { return browserEnvironment; }
    public void setBrowserEnvironment(String browserEnvironment) { this.browserEnvironment = browserEnvironment; }
    public String getEvidenceNotes() { return evidenceNotes; }
    public void setEvidenceNotes(String evidenceNotes) { this.evidenceNotes = evidenceNotes; }
    public Instant getExecutedAt() { return executedAt; }
    public void setExecutedAt(Instant executedAt) { this.executedAt = executedAt; }
}
