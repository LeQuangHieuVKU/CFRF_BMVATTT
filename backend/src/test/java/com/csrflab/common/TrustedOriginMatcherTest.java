package com.csrflab.common;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class TrustedOriginMatcherTest {

    private final TrustedOriginMatcher matcher = new TrustedOriginMatcher(List.of("http://localhost:5173"));

    @Test
    void acceptsExactTrustedOrigin() {
        assertThat(matcher.evaluateOrigin("http://localhost:5173")).isEqualTo(TrustedOriginMatcher.MatchResult.TRUSTED);
    }

    @Test
    void rejectsMissingOriginAsMissing() {
        assertThat(matcher.evaluateOrigin(null)).isEqualTo(TrustedOriginMatcher.MatchResult.MISSING);
        assertThat(matcher.evaluateOrigin("   ")).isEqualTo(TrustedOriginMatcher.MatchResult.MISSING);
    }

    @Test
    void rejectsLiteralNullOrigin() {
        assertThat(matcher.evaluateOrigin("null")).isEqualTo(TrustedOriginMatcher.MatchResult.NULL_ORIGIN);
    }

    @Test
    void rejectsUntrustedPrefixSpoofPortAndSchemeMismatches() {
        assertThat(matcher.evaluateOrigin("http://127.0.0.1:5174")).isEqualTo(TrustedOriginMatcher.MatchResult.UNTRUSTED);
        assertThat(matcher.evaluateOrigin("http://localhost:5173.evil.local")).isEqualTo(TrustedOriginMatcher.MatchResult.UNTRUSTED);
        assertThat(matcher.evaluateOrigin("http://localhost:8080")).isEqualTo(TrustedOriginMatcher.MatchResult.UNTRUSTED);
        assertThat(matcher.evaluateOrigin("https://localhost:5173")).isEqualTo(TrustedOriginMatcher.MatchResult.UNTRUSTED);
        assertThat(matcher.evaluateOrigin("not a valid uri")).isEqualTo(TrustedOriginMatcher.MatchResult.UNTRUSTED);
    }

    @Test
    void extractsAndValidatesRefererOriginIgnoringPathAndQuery() {
        assertThat(matcher.evaluateReferer("http://localhost:5173/attack-lab?token=secret"))
                .isEqualTo(TrustedOriginMatcher.MatchResult.TRUSTED);
        assertThat(matcher.evaluateReferer("http://127.0.0.1:5174/index.html"))
                .isEqualTo(TrustedOriginMatcher.MatchResult.UNTRUSTED);
        assertThat(matcher.evaluateReferer(null))
                .isEqualTo(TrustedOriginMatcher.MatchResult.MISSING);
    }
}
