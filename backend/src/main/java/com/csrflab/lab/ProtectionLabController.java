package com.csrflab.lab;

import com.csrflab.banking.BankingService;
import com.csrflab.inspector.RequestRecordingContext;
import com.csrflab.security.SignedDoubleSubmitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/lab/protected")
@Profile("lab")
public class ProtectionLabController {

    private final BankingService bankingService;
    private final LabPayloadParser payloadParser;
    private final SignedDoubleSubmitService signedDoubleSubmitService;

    public ProtectionLabController(BankingService bankingService,
                                   LabPayloadParser payloadParser,
                                   SignedDoubleSubmitService signedDoubleSubmitService) {
        this.bankingService = bankingService;
        this.payloadParser = payloadParser;
        this.signedDoubleSubmitService = signedDoubleSubmitService;
    }

    public record MechanismSpec(
            String id,
            String name,
            String classification,
            String enforcementLayer,
            String endpoint,
            String summary,
            String limitations
    ) {}

    @GetMapping("/mechanisms")
    public List<MechanismSpec> mechanisms() {
        return List.of(
                new MechanismSpec("SYNCHRONIZER_TOKEN", "Synchronizer Token Pattern", "PRODUCTION_RECOMMENDED",
                        "Server Filter (Chain 2)", "/api/lab/protected/synchronizer/transfer",
                        "CSPRNG token stored in server HttpSession and verified via Spring Security CsrfFilter.",
                        "Requires server session state; defeated if application suffers from same-origin XSS."),
                new MechanismSpec("DOUBLE_SUBMIT_NAIVE", "Naive Double Submit Cookie", "RESEARCH_COMPARISON_ONLY",
                        "Server Filter (Chain 3)", "/api/lab/protected/double-submit-naive/transfer",
                        "Checks raw equality between readable cookie XSRF-NAIVE-TOKEN and X-CSRF-TOKEN header/param.",
                        "Discouraged by OWASP: vulnerable to cookie fixation/injection if sibling subdomain is compromised."),
                new MechanismSpec("DOUBLE_SUBMIT_SIGNED", "Signed Double Submit Cookie (HMAC)", "PRODUCTION_RECOMMENDED",
                        "Server Filter (Chain 3)", "/api/lab/protected/double-submit-signed/transfer",
                        "HMAC-SHA256 binds nonce to an opaque server session binding ID; rejects forged or replayed tokens.",
                        "Requires secure secret management for APP_HMAC_SECRET."),
                new MechanismSpec("SAMESITE_COOKIE", "SameSite Cookie Attribute (Strict / Lax / None)", "DEFENSE_IN_DEPTH",
                        "Browser Cookie Issuance (Set-Cookie)", "/api/lab/vulnerable/transfer",
                        "Configured on JSESSIONID at login; browser withholds or sends cookies cross-site.",
                        "Not a server filter; Lax allows top-level cross-site GET; None provides zero CSRF protection."),
                new MechanismSpec("ORIGIN_VALIDATION", "Origin Header Validation", "DEFENSE_IN_DEPTH",
                        "Server Filter (Chain 3)", "/api/lab/protected/origin/transfer",
                        "Strict URI scheme + host + normalized port match against configured trusted origins; rejects null/missing.",
                        "Depends on client sending Origin header; older/stripped clients fail closed."),
                new MechanismSpec("REFERER_VALIDATION", "Referer Header Validation", "RESEARCH_COMPARISON_ONLY",
                        "Server Filter (Chain 3)", "/api/lab/protected/referer/transfer",
                        "Checks Referer origin against trusted allowlist; fails closed on missing Referer by default.",
                        "Stripped by Referrer-Policy: no-referrer or privacy proxies; allowing missing Referer causes bypass."),
                new MechanismSpec("FETCH_METADATA", "Fetch Metadata (Sec-Fetch-Site)", "DEFENSE_IN_DEPTH",
                        "Server Filter (Chain 3)", "/api/lab/protected/fetch-metadata/transfer",
                        "Enforces Sec-Fetch-Site: same-origin on state changes; rejects cross-site and same-site.",
                        "Unsupported legacy browsers or non-browser tools omit Sec-Fetch-Site and require strict Origin/CSRF fallback.")
        );
    }

    @GetMapping("/double-submit-naive/token")
    public ResponseEntity<Map<String, String>> issueNaiveToken(HttpServletResponse response) {
        String token = UUID.randomUUID().toString();
        ResponseCookie cookie = ResponseCookie.from("XSRF-NAIVE-TOKEN", token)
                .httpOnly(false)
                .path("/")
                .sameSite("Lax")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        return ResponseEntity.ok(Map.of(
                "token", token,
                "cookieName", "XSRF-NAIVE-TOKEN",
                "headerName", "X-CSRF-TOKEN",
                "classification", "RESEARCH_COMPARISON_ONLY"
        ));
    }

    @GetMapping("/double-submit-signed/token")
    public ResponseEntity<Map<String, String>> issueSignedToken(HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(true);
        String token = signedDoubleSubmitService.issueToken(session);
        ResponseCookie cookie = ResponseCookie.from("XSRF-SIGNED-TOKEN", token)
                .httpOnly(false)
                .path("/")
                .sameSite("Lax")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        return ResponseEntity.ok(Map.of(
                "token", token,
                "cookieName", "XSRF-SIGNED-TOKEN",
                "headerName", "X-CSRF-TOKEN",
                "classification", "PRODUCTION_RECOMMENDED"
        ));
    }

    @PostMapping("/{mechanism}/transfer")
    public ResponseEntity<Map<String, Object>> protectedTransfer(@PathVariable String mechanism,
                                                                 Authentication auth,
                                                                 HttpServletRequest request) {
        LabPayloadParser.TransferInput input = payloadParser.parse(request);
        Long eventId = RequestRecordingContext.getEventId(request);
        String mode = mechanism.toUpperCase().replace('-', '_');
        BankingService.TransferReceipt receipt = bankingService.transfer(
                auth.getName(),
                input.fromAccountNumber(),
                input.toAccountNumber(),
                input.amount(),
                "LAB_" + mode,
                input.note() != null ? input.note() : "Protected lab transfer (" + mode + ")",
                eventId
        );
        RequestRecordingContext.setOutcome(request, "ALLOWED", "VALID");
        return ResponseEntity.ok(Map.of(
                "executed", true,
                "mode", mode,
                "transactionId", receipt.transactionId(),
                "fromBalanceAfter", receipt.fromBalanceAfter(),
                "securityEventId", eventId != null ? eventId : 0L
        ));
    }
}
