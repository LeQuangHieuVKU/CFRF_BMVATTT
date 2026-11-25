package com.csrflab.lab;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AttackSimulationRepository extends JpaRepository<AttackSimulation, Long> {

    @Query("""
            SELECT s FROM AttackSimulation s
            JOIN FETCH s.initiatedByUser
            JOIN FETCH s.victimAccount
            JOIN FETCH s.targetAccount
            LEFT JOIN FETCH s.securityEvent
            LEFT JOIN FETCH s.transaction
            ORDER BY s.createdAt DESC, s.id DESC
            """)
    List<AttackSimulation> findAllWithDetailsOrderByCreatedAtDesc();

    @Query("""
            SELECT s FROM AttackSimulation s
            JOIN FETCH s.initiatedByUser
            JOIN FETCH s.victimAccount
            JOIN FETCH s.targetAccount
            LEFT JOIN FETCH s.securityEvent
            LEFT JOIN FETCH s.transaction
            WHERE s.id = :id
            """)
    Optional<AttackSimulation> findByIdWithDetails(@Param("id") Long id);
}
