package com.csrflab.testing;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SecurityTestCaseRepository extends JpaRepository<SecurityTestCase, String> {
    List<SecurityTestCase> findAllByOrderByTestIdAsc();
}
