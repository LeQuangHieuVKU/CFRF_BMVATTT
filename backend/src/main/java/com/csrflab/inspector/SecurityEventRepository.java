package com.csrflab.inspector;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SecurityEventRepository extends JpaRepository<SecurityEvent, Long> {
    Optional<SecurityEvent> findByCorrelationId(String correlationId);
    List<SecurityEvent> findTop200ByOrderByOccurredAtDesc();
}
