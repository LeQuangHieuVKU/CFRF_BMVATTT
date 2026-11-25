package com.csrflab.security;

import com.csrflab.common.LabProperties;
import com.csrflab.common.LabSettingsService;
import com.csrflab.common.TrustedOriginMatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.CorsUtils;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);

    private final RestAuthenticationEntryPoint authEntryPoint;
    private final RestAccessDeniedHandler accessDeniedHandler;
    private final TrustedOriginMatcher originMatcher;
    private final SignedDoubleSubmitService signedDoubleSubmitService;
    private final LabSettingsService labSettingsService;
    private final LabProperties labProperties;
    private final ObjectMapper objectMapper;

    public SecurityConfig(RestAuthenticationEntryPoint authEntryPoint,
                          RestAccessDeniedHandler accessDeniedHandler,
                          TrustedOriginMatcher originMatcher,
                          SignedDoubleSubmitService signedDoubleSubmitService,
                          LabSettingsService labSettingsService,
                          LabProperties labProperties,
                          ObjectMapper objectMapper) {
        this.authEntryPoint = authEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
        this.originMatcher = originMatcher;
        this.signedDoubleSubmitService = signedDoubleSubmitService;
        this.labSettingsService = labSettingsService;
        this.labProperties = labProperties;
        this.objectMapper = objectMapper;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(10);
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(labProperties.getSecurity().getTrustedOrigins());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Content-Type", "X-CSRF-TOKEN", "X-XSRF-TOKEN"));
        config.setAllowCredentials(true);
        return request -> {
            if (CorsUtils.isPreFlightRequest(request)
                    || originMatcher.evaluateOrigin(request.getHeader("Origin")) == TrustedOriginMatcher.MatchResult.TRUSTED) {
                return config;
            }
            return null;
        };
    }

    /**
     * Prevents unauthenticated cross-site requests (whose cookies were withheld by SameSite=Lax/Strict)
     * from creating a new empty HttpSession and emitting Set-Cookie: JSESSIONID on a 401 response,
     * which would overwrite the victim's active browser session.
     */
    private CsrfTokenRepository createSessionSafeCsrfTokenRepository() {
        HttpSessionCsrfTokenRepository delegate = new HttpSessionCsrfTokenRepository();
        delegate.setHeaderName("X-CSRF-TOKEN");
        return new CsrfTokenRepository() {
            @Override
            public CsrfToken generateToken(HttpServletRequest request) {
                return delegate.generateToken(request);
            }

            @Override
            public void saveToken(CsrfToken token, HttpServletRequest request, HttpServletResponse response) {
                if (token == null || request.getSession(false) != null || "/api/auth/csrf".equals(request.getRequestURI())) {
                    delegate.saveToken(token, request, response);
                }
            }

            @Override
            public CsrfToken loadToken(HttpServletRequest request) {
                return delegate.loadToken(request);
            }
        };
    }

    /**
     * Chain 1 (@Order(1)): Intentionally Vulnerable Lab Chain.
     * Registered ONLY when both 'lab' Spring profile and app.lab.vulnerable-enabled=true are active.
     */
    @Bean
    @Order(1)
    @Profile("lab")
    @ConditionalOnProperty(name = "app.lab.vulnerable-enabled", havingValue = "true")
    public SecurityFilterChain vulnerableLabFilterChain(HttpSecurity http) throws Exception {
        log.warn("SECURITY WARNING: Vulnerable CSRF Lab Chain (/api/lab/vulnerable/**) is ACTIVE for isolated local research only.");
        http
                .securityMatcher("/api/lab/vulnerable/**")
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .securityContext(sc -> sc.securityContextRepository(securityContextRepository()))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .anyRequest().authenticated());
        return http.build();
    }

    /**
     * Chain 2 (@Order(2)): Isolated Native Spring Security Synchronizer Token Lab Chain.
     */
    @Bean
    @Order(2)
    @Profile("lab")
    public SecurityFilterChain synchronizerLabFilterChain(HttpSecurity http) throws Exception {
        CsrfTokenRepository repo = createSessionSafeCsrfTokenRepository();
        XorCsrfTokenRequestAttributeHandler handler = new XorCsrfTokenRequestAttributeHandler();
        handler.setCsrfRequestAttributeName(null);

        http
                .securityMatcher("/api/lab/protected/synchronizer/**")
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(repo)
                        .csrfTokenRequestHandler(handler))
                .requestCache(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .securityContext(sc -> sc.securityContextRepository(securityContextRepository()))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .anyRequest().authenticated());
        return http.build();
    }

    /**
     * Chain 3 (@Order(3)): Isolated Custom Lab Mechanisms Chain.
     * Dispatches strictly via LabProtectionFilter and fails closed on unknown subpaths.
     */
    @Bean
    @Order(3)
    @Profile("lab")
    public SecurityFilterChain customLabFilterChain(HttpSecurity http) throws Exception {
        LabProtectionFilter labFilter = new LabProtectionFilter(
                originMatcher, signedDoubleSubmitService, labSettingsService, objectMapper);

        http
                .securityMatcher("/api/lab/protected/**")
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .securityContext(sc -> sc.securityContextRepository(securityContextRepository()))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .anyRequest().authenticated())
                .addFilterAfter(labFilter, AuthorizationFilter.class);
        return http.build();
    }

    /**
     * Chain 4 (@Order(4)): Core Application, Production Layered Banking & Management Chain.
     */
    @Bean
    @Order(4)
    public SecurityFilterChain coreAppFilterChain(HttpSecurity http) throws Exception {
        CsrfTokenRepository repo = createSessionSafeCsrfTokenRepository();
        XorCsrfTokenRequestAttributeHandler handler = new XorCsrfTokenRequestAttributeHandler();
        handler.setCsrfRequestAttributeName(null);

        ProductionDefenseFilter productionDefenseFilter = new ProductionDefenseFilter(originMatcher, objectMapper);

        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(repo)
                        .csrfTokenRequestHandler(handler)
                        .ignoringRequestMatchers("/api/auth/login", "/api/auth/register"))
                .requestCache(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .securityContext(sc -> sc.securityContextRepository(securityContextRepository()))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/register").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/api/auth/cookie-info", "/api/research/**").permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/auth/me", "/api/auth/logout").authenticated()
                        .requestMatchers("/api/bank/**", "/api/inspector/**", "/api/monitoring/**", "/api/simulations/**", "/api/tests/**")
                        .hasAnyRole("USER", "ADMIN")
                        .anyRequest().denyAll())
                .addFilterAfter(productionDefenseFilter, AuthorizationFilter.class);
        return http.build();
    }
}
