package com.csrflab.auth;

import com.csrflab.banking.Account;
import com.csrflab.banking.AccountRepository;
import com.csrflab.common.GlobalExceptionHandler.LabDomainException;
import com.csrflab.common.LabSettingsService;
import com.csrflab.inspector.RequestRecordingContext;
import com.csrflab.security.SameSiteSessionCookieFilter;
import com.csrflab.security.SignedDoubleSubmitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final PasswordEncoder passwordEncoder;
    private final LabSettingsService labSettingsService;
    private final SameSiteSessionCookieFilter sameSiteCookieFilter;
    private final SignedDoubleSubmitService signedDoubleSubmitService;

    public AuthController(AuthenticationManager authenticationManager,
                          SecurityContextRepository securityContextRepository,
                          UserRepository userRepository,
                          AccountRepository accountRepository,
                          PasswordEncoder passwordEncoder,
                          LabSettingsService labSettingsService,
                          SameSiteSessionCookieFilter sameSiteCookieFilter,
                          SignedDoubleSubmitService signedDoubleSubmitService) {
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.passwordEncoder = passwordEncoder;
        this.labSettingsService = labSettingsService;
        this.sameSiteCookieFilter = sameSiteCookieFilter;
        this.signedDoubleSubmitService = signedDoubleSubmitService;
    }

    public record LoginRequest(
            @NotBlank(message = "Username is required") String username,
            @NotBlank(message = "Password is required") String password
    ) {}

    public record RegisterRequest(
            @NotBlank(message = "Username is required")
            @Size(min = 3, max = 32, message = "Username must be 3-32 characters") String username,
            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 72, message = "Password must be 8-72 characters") String password
    ) {}

    public record UserDto(Long id, String username, String role) {}

    public record CookiePolicyDto(
            String cookieName,
            String configuredSameSite,
            boolean httpOnly,
            boolean secureFlagActive,
            String path,
            boolean sessionActive,
            int maxInactiveIntervalSeconds
    ) {}

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@Valid @RequestBody LoginRequest body,
                                                     HttpServletRequest request,
                                                     HttpServletResponse response) {
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(body.username().trim(), body.password())
            );
        } catch (BadCredentialsException ex) {
            throw new LabDomainException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid username or password.");
        }

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);

        HttpSession session = request.getSession(true);
        if (!session.isNew()) {
            request.changeSessionId();
        }
        signedDoubleSubmitService.getOrCreateSessionBinding(session);
        securityContextRepository.saveContext(context, request, response);
        sameSiteCookieFilter.writeSessionCookieHeader(request, response, session);

        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new LabDomainException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "User not found."));

        RequestRecordingContext.setOutcome(request, "ALLOWED", "VALID");
        return ResponseEntity.ok(Map.of(
                "user", new UserDto(user.getId(), user.getUsername(), user.getRole().name()),
                "cookiePolicy", buildCookiePolicy(request, session)
        ));
    }

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<Map<String, Object>> register(@Valid @RequestBody RegisterRequest body) {
        String normalized = body.username().trim().toLowerCase();
        if (userRepository.existsByUsername(normalized)) {
            throw new LabDomainException(HttpStatus.CONFLICT, "USERNAME_EXISTS", "Username is already registered.");
        }

        User user = new User();
        user.setUsername(normalized);
        user.setPasswordHash(passwordEncoder.encode(body.password()));
        user.setRole(UserRole.USER);
        user.setEnabled(true);
        User savedUser = userRepository.save(user);

        Account starter = new Account();
        starter.setUser(savedUser);
        starter.setAccountNumber("ACC-" + normalized.toUpperCase().replaceAll("[^A-Z0-9]", "")
                + "-" + ThreadLocalRandom.current().nextInt(100, 999));
        starter.setBalance(new BigDecimal("5000.00"));
        starter.setCurrency("USD");
        starter.setStatus("ACTIVE");
        Account savedAccount = accountRepository.save(starter);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "user", new UserDto(savedUser.getId(), savedUser.getUsername(), savedUser.getRole().name()),
                "starterAccount", Map.of(
                        "id", savedAccount.getId(),
                        "accountNumber", savedAccount.getAccountNumber(),
                        "balance", savedAccount.getBalance(),
                        "currency", savedAccount.getCurrency()
                )
        ));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, Object>> logout(HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        sameSiteCookieFilter.clearSessionCookieHeader(request, response);
        RequestRecordingContext.setOutcome(request, "ALLOWED", "VALID");
        return ResponseEntity.ok(Map.of("loggedOut", true));
    }

    @GetMapping("/me")
    public ResponseEntity<UserDto> me(Authentication authentication) {
        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new LabDomainException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED_OR_EXPIRED", "Session invalid."));
        return ResponseEntity.ok(new UserDto(user.getId(), user.getUsername(), user.getRole().name()));
    }

    @GetMapping("/csrf")
    public ResponseEntity<Map<String, String>> csrf(CsrfToken csrfToken) {
        return ResponseEntity.ok(Map.of(
                "token", csrfToken.getToken(),
                "headerName", csrfToken.getHeaderName(),
                "parameterName", csrfToken.getParameterName()
        ));
    }

    @GetMapping("/cookie-info")
    public ResponseEntity<CookiePolicyDto> cookieInfo(HttpServletRequest request) {
        return ResponseEntity.ok(buildCookiePolicy(request, request.getSession(false)));
    }

    private CookiePolicyDto buildCookiePolicy(HttpServletRequest request, HttpSession session) {
        LabSettingsService.SameSiteMode mode = labSettingsService.getSameSiteMode();
        boolean secure = mode == LabSettingsService.SameSiteMode.NONE || request.isSecure();
        return new CookiePolicyDto(
                "JSESSIONID",
                mode.getAttributeValue(),
                true,
                secure,
                "/",
                session != null,
                session != null ? session.getMaxInactiveInterval() : 1800
        );
    }
}
