package com.csrflab.testing;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "security_test_cases")
public class SecurityTestCase {

    @Id
    @Column(name = "test_id", nullable = false, length = 16)
    private String testId;

    @Column(nullable = false, length = 48)
    private String category;

    @Column(nullable = false, length = 160)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String objective;

    @Column(name = "expected_http_status", nullable = false)
    private int expectedHttpStatus;

    @Column(name = "expected_decision", nullable = false, length = 16)
    private String expectedDecision;

    public String getTestId() { return testId; }
    public void setTestId(String testId) { this.testId = testId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getObjective() { return objective; }
    public void setObjective(String objective) { this.objective = objective; }
    public int getExpectedHttpStatus() { return expectedHttpStatus; }
    public void setExpectedHttpStatus(int expectedHttpStatus) { this.expectedHttpStatus = expectedHttpStatus; }
    public String getExpectedDecision() { return expectedDecision; }
    public void setExpectedDecision(String expectedDecision) { this.expectedDecision = expectedDecision; }
}
