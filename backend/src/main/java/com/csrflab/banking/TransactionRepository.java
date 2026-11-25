package com.csrflab.banking;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    @Query("""
            SELECT t FROM Transaction t
            JOIN FETCH t.fromAccount fa
            JOIN FETCH t.toAccount ta
            WHERE fa.user.id = :userId OR ta.user.id = :userId
            ORDER BY t.createdAt DESC
            """)
    List<Transaction> findRecentForUser(@Param("userId") Long userId);
}
