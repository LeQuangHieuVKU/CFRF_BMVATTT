package com.csrflab.research;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/research")
public class ResearchController {

    public record OverviewSection(
            String title,
            String cwe,
            String owaspReference,
            String summary,
            List<String> keyPrinciples
    ) {}

    public record AttackVectorRow(
            String vector,
            String contentType,
            boolean triggersPreflight,
            boolean reachesVulnerableServer,
            boolean attackerReadsResponse,
            String note
    ) {}

    public record CorsVsCsrfSection(
            String title,
            String summary,
            List<AttackVectorRow> vectors
    ) {}

    public record MissingHeaderRule(
            String header,
            String defaultPolicy,
            String fallbackPolicy,
            String securityRationale
    ) {}

    public record MissingHeaderPolicySection(
            String title,
            String summary,
            List<MissingHeaderRule> rules
    ) {}

    public record MechanismGuide(
            String id,
            String name,
            String classification,
            String enforcementLayer,
            String howItWorks,
            List<String> strengths,
            List<String> limitations,
            String bypassScenario,
            String recommendedUsage
    ) {}

    public record ResearchTopicsDto(
            OverviewSection overview,
            CorsVsCsrfSection corsVsCsrf,
            MissingHeaderPolicySection missingHeaderPolicy,
            List<MechanismGuide> mechanisms
    ) {}

    @GetMapping("/topics")
    public ResearchTopicsDto topics() {
        OverviewSection overview = new OverviewSection(
                "Cross-Site Request Forgery (CSRF) Fundamentals",
                "CWE-352",
                "OWASP CSRF Prevention Cheat Sheet / OWASP ASVS 5.0 / OWASP Top 10 A01",
                "CSRF tricks an authenticated victim's browser into sending an unintended state-changing request carrying ambient session cookies to a target application that fails to verify request intent.",
                List.of(
                        "Cookies prove which browser session sent the request, not which origin authorized the action.",
                        "An attacker does not need to read the HTTP response for state mutation to succeed.",
                        "Safe HTTP methods (GET, HEAD, OPTIONS) must never mutate server state.",
                        "Production applications should layer cryptographic anti-CSRF tokens with SameSite cookies, Fetch Metadata, Origin validation, strict Content-Type, and authorization checks."
                )
        );

        CorsVsCsrfSection corsVsCsrf = new CorsVsCsrfSection(
                "Why CORS Is Not a General CSRF Defense",
                "CORS restricts cross-origin response reads and gates non-simple requests behind an OPTIONS preflight, but it does not block native HTML form POSTs, top-level GET navigations, or CORS-safelisted simple fetch() requests from executing state changes on a permissive server.",
                List.of(
                        new AttackVectorRow("HTML <form> POST", "application/x-www-form-urlencoded / multipart/form-data / text/plain", false, true, false,
                                "Bypasses CORS preflight completely; browser attaches cookies per SameSite policy."),
                        new AttackVectorRow("Top-Level Navigation (GET)", "None (query string)", false, true, false,
                                "SameSite=Lax still attaches cookies on cross-site top-level GET navigations, exploiting unsafe GET handlers."),
                        new AttackVectorRow("Simple fetch() POST", "application/x-www-form-urlencoded or text/plain", false, true, false,
                                "No preflight is sent; server executes transfer even though browser blocks JavaScript from reading the response."),
                        new AttackVectorRow("Preflighted fetch() POST", "application/json or custom header (X-CSRF-TOKEN)", true, false, false,
                                "Browser issues OPTIONS preflight first and aborts the POST unless the server explicitly allows the attacker origin.")
                )
        );

        MissingHeaderPolicySection missingHeaderPolicy = new MissingHeaderPolicySection(
                "Fail-Closed Policy for Missing or Null Browser Headers",
                "Header-based controls must never treat absent or null headers as implicitly trusted because attackers can intentionally strip Referer or trigger Origin: null via sandboxed iframes and redirects.",
                List.of(
                        new MissingHeaderRule("Origin", "Reject 403 (ORIGIN_MISSING / ORIGIN_NULL)",
                                "No allow-on-missing bypass; exact scheme + host + normalized port match only.",
                                "Sandboxed iframes and data: URLs send Origin: null; prefix-based matching is defeated by domains like http://localhost:5173.evil.local."),
                        new MissingHeaderRule("Referer", "Reject 403 (REFERER_MISSING)",
                                "Optional lab-only anti-pattern toggle (allowMissingReferer) demonstrates trivial bypass via <meta name=\"referrer\" content=\"no-referrer\">.",
                                "Privacy proxies and referrer policies strip Referer; failing open turns Referer validation into a no-op."),
                        new MissingHeaderRule("Sec-Fetch-Site", "Reject 403 (FETCH_METADATA_MISSING)",
                                "Optional strict fallback delegates exclusively to exact TrustedOriginMatcher when enabled; missing Origin still fails closed.",
                                "Legacy browsers and CLI tools omit Fetch Metadata, so missing headers must be verified by exact Origin and cryptographic CSRF tokens.")
                )
        );

        List<MechanismGuide> mechanisms = List.of(
                new MechanismGuide(
                        "SYNCHRONIZER_TOKEN",
                        "Synchronizer Token Pattern",
                        "PRODUCTION_RECOMMENDED",
                        "Server Filter (Spring Security CsrfFilter)",
                        "Generates a high-entropy CSPRNG token bound to the server HttpSession and requires the client to echo it in X-CSRF-TOKEN or _csrf on state-changing requests (XOR-masked against BREACH).",
                        List.of(
                                "Cryptographically bound to server-side session state.",
                                "Immune to subdomain cookie injection and header stripping.",
                                "First-class native integration in Spring Security."
                        ),
                        List.of(
                                "Requires server-side session storage or shared session store.",
                                "Defeated if the application has same-origin XSS capable of reading the token."
                        ),
                        "Cross-origin attacker cannot read the victim's token due to Same-Origin Policy; missing, forged, or cross-session tokens fail with 403.",
                        "Primary CSRF defense for stateful session-based web applications and Spring Security APIs."
                ),
                new MechanismGuide(
                        "DOUBLE_SUBMIT_NAIVE",
                        "Naive Double Submit Cookie",
                        "RESEARCH_COMPARISON_ONLY",
                        "Server Filter (Custom Lab Comparison)",
                        "Sets an unsigned random value in a readable cookie and verifies only that the cookie equals the submitted header or form parameter without server session validation.",
                        List.of(
                                "Stateless on the server side.",
                                "Simple to prototype and inspect."
                        ),
                        List.of(
                                "Explicitly discouraged by OWASP for new applications.",
                                "Vulnerable to cookie fixation/injection from compromised sibling subdomains or MitM."
                        ),
                        "An attacker who plants a known cookie value (e.g., XSRF-NAIVE-TOKEN=fixed) and submits the same value in the request bypasses raw equality checks.",
                        "Educational comparison only; replace with Signed Session-Bound Double Submit Cookie or Synchronizer Token in production."
                ),
                new MechanismGuide(
                        "DOUBLE_SUBMIT_SIGNED",
                        "Signed Session-Bound Double Submit Cookie (HMAC)",
                        "PRODUCTION_RECOMMENDED",
                        "Server Filter (Custom HMAC Validator)",
                        "Signs a random nonce with HMAC-SHA256 using a server secret and an opaque server session binding ID, then checks both double-submit equality and constant-time MAC validity.",
                        List.of(
                                "Blocks cookie-injection forgery because attackers lack the server HMAC key.",
                                "Prevents cross-session token replay via cryptographic session binding.",
                                "Avoids storing per-request CSRF token tables."
                        ),
                        List.of(
                                "Requires proper secret management and rotation for the HMAC key.",
                                "Still bypassed if same-origin XSS can call the token endpoint or read the cookie."
                        ),
                        "Forged static cookie/header pairs and tokens minted for another session fail HMAC verification with DOUBLE_SUBMIT_SIGNATURE_INVALID.",
                        "Recommended pattern when stateless token verification is required without sacrificing session binding."
                ),
                new MechanismGuide(
                        "SAMESITE_COOKIE",
                        "SameSite Cookie Attribute (Strict / Lax / None)",
                        "DEFENSE_IN_DEPTH",
                        "Browser Cookie Policy (Set-Cookie)",
                        "Instructs the browser via Set-Cookie whether to attach JSESSIONID on cross-site requests: Strict blocks all cross-site cookies, Lax allows top-level safe navigations, None sends cookies cross-site (requires Secure).",
                        List.of(
                                "Enforced natively by modern browsers with zero server parsing overhead.",
                                "SameSite=Lax blocks cross-site HTML form POST and simple fetch() cookies by default."
                        ),
                        List.of(
                                "Not a standalone CSRF replacement: Lax permits cross-site top-level GET navigations.",
                                "Does not protect against compromised same-site subdomains or port-only differences (localhost:5173 vs localhost:5174 are same-site).",
                                "SameSite=None disables browser CSRF cookie withholding completely."
                        ),
                        "Under SameSite=Lax, a cross-site top-level GET navigation still carries JSESSIONID and exploits unsafe state-changing GET routes.",
                        "Configure SameSite=Lax (or Strict for high-sensitivity sessions) alongside cryptographic CSRF tokens."
                ),
                new MechanismGuide(
                        "ORIGIN_VALIDATION",
                        "Origin Header Validation",
                        "DEFENSE_IN_DEPTH",
                        "Server Filter (Strict URI Matcher)",
                        "Parses the Origin header as a URI and verifies exact equality of scheme, host, and normalized default port against an explicit allowlist of trusted origins.",
                        List.of(
                                "Stateless and lightweight to evaluate.",
                                "Blocks cross-origin HTML forms and fetch() requests when browsers include Origin."
                        ),
                        List.of(
                                "Sandboxed iframes, redirects, and data: URLs send Origin: null.",
                                "Non-browser tools or legacy clients may omit Origin entirely."
                        ),
                        "Naive startsWith() checks are bypassed by prefix-spoofed hosts (http://localhost:5173.evil.local); strict parsing and rejecting null/missing prevents bypass.",
                        "Deploy as a defense-in-depth layer alongside Synchronizer or Signed Double Submit tokens."
                ),
                new MechanismGuide(
                        "REFERER_VALIDATION",
                        "Referer Header Validation",
                        "RESEARCH_COMPARISON_ONLY",
                        "Server Filter (Legacy Comparison)",
                        "Extracts the origin component of the Referer URL and verifies it matches the trusted origin allowlist, failing closed when Referer is absent.",
                        List.of(
                                "Available on legacy browsers that predate Origin or Fetch Metadata headers."
                        ),
                        List.of(
                                "Fragile because Referrer-Policy: no-referrer, privacy extensions, and proxies routinely strip Referer.",
                                "Allowing missing Referer introduces a trivial one-line bypass from attacker pages."
                        ),
                        "When configured to fail open on missing Referer, adding <meta name=\"referrer\" content=\"no-referrer\"> on the attacker page bypasses the check completely.",
                        "Legacy fallback or research comparison only; prefer cryptographic CSRF tokens, Fetch Metadata, and strict Origin validation."
                ),
                new MechanismGuide(
                        "FETCH_METADATA",
                        "Fetch Metadata (Sec-Fetch-Site)",
                        "DEFENSE_IN_DEPTH",
                        "Server Filter (Fetch Metadata Policy)",
                        "Inspects the browser-managed Sec-Fetch-Site forbidden header and permits state changes only for same-origin requests while rejecting cross-site and same-site callers.",
                        List.of(
                                "Forbidden header name cannot be spoofed by browser JavaScript.",
                                "Distinguishes same-origin from cross-subdomain same-site and cross-site contexts."
                        ),
                        List.of(
                                "Omitted by older browsers and non-browser HTTP clients.",
                                "Must never auto-allow missing headers; requires fail-closed rejection or strict Origin/token fallback."
                        ),
                        "Cross-site forms and scripts receive Sec-Fetch-Site: cross-site and are blocked immediately; missing headers fail closed unless explicitly backed by exact Origin verification.",
                        "Strong modern defense-in-depth control paired with Synchronizer Token or Signed Double Submit Cookie."
                )
        );

        return new ResearchTopicsDto(overview, corsVsCsrf, missingHeaderPolicy, mechanisms);
    }
}
