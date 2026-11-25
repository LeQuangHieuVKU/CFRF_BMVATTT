package com.csrflab.security;

import jakarta.servlet.Filter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles({"lab", "test"})
class SecurityFilterChainRoutingTest {

    @Autowired
    private FilterChainProxy filterChainProxy;

    @Test
    void st01_registersExactlyFourOrderedDisjointSecurityFilterChains() {
        List<SecurityFilterChain> chains = filterChainProxy.getFilterChains();
        assertThat(chains).hasSize(4);

        // Chain 1: /api/lab/vulnerable/** (CSRF filter disabled)
        List<Filter> vulnFilters = filterChainProxy.getFilters("/api/lab/vulnerable/transfer");
        assertThat(vulnFilters).noneMatch(f -> f instanceof CsrfFilter);

        // Chain 2: /api/lab/protected/synchronizer/** (Native Spring CsrfFilter active, no LabProtectionFilter)
        List<Filter> syncFilters = filterChainProxy.getFilters("/api/lab/protected/synchronizer/transfer");
        assertThat(syncFilters).anyMatch(f -> f instanceof CsrfFilter);
        assertThat(syncFilters).noneMatch(f -> f instanceof LabProtectionFilter);

        // Chain 3: /api/lab/protected/** (LabProtectionFilter active, no Spring CsrfFilter)
        List<Filter> customFilters = filterChainProxy.getFilters("/api/lab/protected/double-submit-signed/transfer");
        assertThat(customFilters).anyMatch(f -> f instanceof LabProtectionFilter);
        assertThat(customFilters).noneMatch(f -> f instanceof CsrfFilter);

        // Chain 4: /api/bank/** (Both native CsrfFilter AND ProductionDefenseFilter active)
        List<Filter> bankFilters = filterChainProxy.getFilters("/api/bank/transfers");
        assertThat(bankFilters).anyMatch(f -> f instanceof CsrfFilter);
        assertThat(bankFilters).anyMatch(f -> f instanceof ProductionDefenseFilter);
    }

    @Test
    void st01_eachChainMatchesOnlyItsDesignatedPath() {
        List<SecurityFilterChain> chains = filterChainProxy.getFilterChains();
        assertThat(chains.get(0).matches(new MockHttpServletRequest("POST", "/api/lab/vulnerable/transfer"))).isTrue();
        assertThat(chains.get(0).matches(new MockHttpServletRequest("POST", "/api/bank/transfers"))).isFalse();

        assertThat(chains.get(1).matches(new MockHttpServletRequest("POST", "/api/lab/protected/synchronizer/transfer"))).isTrue();
        assertThat(chains.get(1).matches(new MockHttpServletRequest("POST", "/api/lab/protected/origin/transfer"))).isFalse();

        assertThat(chains.get(2).matches(new MockHttpServletRequest("POST", "/api/lab/protected/origin/transfer"))).isTrue();
        assertThat(chains.get(2).matches(new MockHttpServletRequest("POST", "/api/bank/transfers"))).isFalse();

        assertThat(chains.get(3).matches(new MockHttpServletRequest("POST", "/api/bank/transfers"))).isTrue();
    }
}
