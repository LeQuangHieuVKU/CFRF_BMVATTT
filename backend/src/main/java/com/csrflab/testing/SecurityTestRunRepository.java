package com.csrflab.testing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface SecurityTestRunRepository extends JpaRepository<SecurityTestRun, Long> {

    @Query("""
            SELECT r FROM SecurityTestRun r
            JOIN FETCH r.testCase
            LEFT JOIN FETCH r.securityEvent
            ORDER BY r.executedAt DESC, r.id DESC
            """)
    List<SecurityTestRun> findAllWithDetailsOrderByExecutedAtDesc();
}
