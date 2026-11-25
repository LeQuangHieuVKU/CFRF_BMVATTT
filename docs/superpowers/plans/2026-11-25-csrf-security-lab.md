# CSRF Security Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or superpowers:subagent-driven-development) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify the complete local CSRF Security Lab (Spring Boot 4.1 backend, React/TypeScript/Vite SOC frontend, isolated `127.0.0.1:5174` attacker site, Flyway migrations, Postman suite, and `docs/01`–`08` evidence).

**Architecture:** One Spring Boot backend with 4 strictly ordered `@Order(1)`–`@Order(4)` `SecurityFilterChain` beans separating Vulnerable Lab, Synchronizer Lab, Custom Isolated Protection Lab, and Production Layered Banking/Management, wrapped by a zero-secret/zero-fingerprint `RequestRecordingFilter`. One React SPA on `http://localhost:5173` proxying `/api` with `changeOrigin: false` and one static Node attacker server on `http://127.0.0.1:5174` for true cross-site browser verification.

**Tech Stack:** Java 21 LTS, Spring Boot 4.1.x, Spring Security 7.x, Hibernate 7.x, Flyway (`flyway-mysql`), MariaDB 10.4 (`lab`) / MySQL 8 (`mysql8`), H2 (tests), React 19, TypeScript, Vite, Tailwind CSS v4.2.2+, `@phosphor-icons/react`, Recharts, JUnit 5, Mockito, Postman, Chrome DevTools MCP.

**Spec:** [docs/01-proposal-and-srs.md](../../01-proposal-and-srs.md), [docs/03-system-design.md](../../03-system-design.md), [docs/04-database-and-api.md](../../04-database-and-api.md)

## Global Constraints

- Zero secrets and zero derived hashes/fingerprints of cookies, `JSESSIONID`, or CSRF tokens in `security_events` or logs.
- `SameSite` is configured solely as a `Set-Cookie` issuance policy (`STRICT`/`LAX`/`NONE`), never as an endpoint filter.
- Exactly 4 disjoint `SecurityFilterChain` beans (`@Order(1)`–`@Order(4)`), returning JSON `401`/`403` (never `302` HTML redirects).
- Fail-closed handling on `Origin: null`, missing `Origin`, missing `Referer` (unless `allowMissingReferer` research toggle is on), and missing `Sec-Fetch-Site` (unless fallback delegates strictly to exact `TrustedOriginMatcher`).
- Exact URI `scheme + host + effectivePort` Origin matching; `app.security.trusted-origins=http://localhost:5173`.
- Transfers lock accounts in canonical ascending `account.id` order (`PESSIMISTIC_WRITE`) with `balance >= 0`.
- Zero fabricated rows in `security_events`, `attack_simulations`, or `security_test_runs`.
- Zero placeholder comments (`// TODO`, `// ...`) in completed code.

## Review Focus

- `Origin: null` and prefix-spoofed origins (`http://localhost:5173.evil.local`) must be rejected `403` across Origin-isolated, Production, and Fetch-Metadata fallback paths.
- Opposite-direction concurrent transfers (`A -> B` and `B -> A`) must acquire locks in ascending `account.id` order without deadlocking or violating total balance conservation.
- Canary `JSESSIONID` and CSRF token strings must never appear raw or hashed anywhere in persisted `security_events` rows.
- Disabling `app.lab.vulnerable-enabled=false` must completely disable Chain 1 so `/api/lab/vulnerable/**` cannot execute transfers.
- Post-logout or expired-session API calls must return JSON `401 UNAUTHENTICATED_OR_EXPIRED` without `302` redirects.

---

### Task 1: Database Provisioning & Project Scaffolding (Phase 3)
**Files:** `backend/pom.xml`, `backend/src/main/resources/application*.yml`, `backend/src/main/resources/db/migration/V1__init_schema.sql`, `backend/src/main/resources/db/migration/V2__seed_demo_data.sql`, `frontend/package.json`, `frontend/vite.config.ts`, `attacker-site/server.mjs`, `attacker-site/public/*`
- [ ] Create `csrf_lab` schema in local MariaDB and scaffold Spring Boot 4.1.x + React/Vite/Tailwind `>=4.2.2` + `127.0.0.1:5174` attacker server.
- [ ] Verify `./mvnw.cmd test` runs Flyway + H2 cleanly, backend boots against live MariaDB `csrf_lab`, and `npm run build` exits 0.

### Task 2: Common Security Utilities & Zero-Secret Request Recorder (TDD)
**Files:** `common/TrustedOriginMatcher.java`, `common/LabSettingsService.java`, `common/LoopbackGuardFilter.java`, `common/GlobalExceptionHandler.java`, `inspector/SecurityEvent.java`, `inspector/SecurityEventRepository.java`, `inspector/RequestRecordingFilter.java`
- [ ] Write failing tests for `TrustedOriginMatcher` (exact scheme/host/port, `Origin: null`, prefix spoof) and `ZeroSecretLoggingTest` (`ST02`).
- [ ] Implement minimal utilities & `RequestRecordingFilter`, verify RED → GREEN (`./mvnw.cmd test`).

### Task 3: Authentication, Dynamic SameSite Cookies & 4-Chain SecurityConfig (TDD)
**Files:** `auth/*`, `security/SecurityConfig.java`, `security/RestAuthenticationEntryPoint.java`, `security/RestAccessDeniedHandler.java`, `security/SameSiteSessionCookieFilter.java`, `security/SignedDoubleSubmitService.java`, `security/LabProtectionFilter.java`, `security/ProductionDefenseFilter.java`
- [ ] Write failing tests for `TC01`–`TC06`, `TC11`–`TC14`, and `ST01` (`SecurityFilterChainRoutingTest`).
- [ ] Implement 4-chain security configuration, isolated filters, and auth endpoints; verify full suite green.

### Task 4: Banking ACID Engine, Vulnerable Lab, Protection Lab, Simulations & Telemetry APIs (TDD)
**Files:** `banking/*`, `lab/*`, `monitoring/*`, `research/*`, `testing/*`
- [ ] Write failing tests for `TC08`, `TC09`, `TC10`, `TC15` (canonical ascending lock concurrency test), simulations, monitoring aggregations, and test export.
- [ ] Implement controllers & services; verify full `./mvnw.cmd test` green.

### Task 5: SOC Frontend UI & Isolated Attacker Site (Phase 5)
**Files:** `frontend/src/*`, `attacker-site/public/*`
- [ ] Implement design tokens (`IBM Plex Sans/Mono`, slate/graphite SOC palette, `@phosphor-icons/react`), API client, and all 9 pages (`Overview`, `Banking`, `Attack Lab`, `Protection Lab`, `Request Inspector`, `Monitoring`, `Comparison`, `Research`, `Tests & Settings`).
- [ ] Verify `npm run build` exits 0.

### Task 6: End-to-End Postman, Live Chrome DevTools Verification & Doc Sync (Phases 6–7)
**Files:** `postman/*`, `docs/07-testing-and-evaluation.md`, `README.md`, `docs/01`–`08`
- [ ] Create Postman collection with `pm.test` assertions.
- [ ] Launch full local stack, verify `TC07` (`SameSite=Strict/Lax/None`), `TC10` (Form, Simple `fetch()`, Preflighted `fetch()`), Inspector/Monitoring, and `a11y` via `chrome-devtools-mcp`.
- [ ] Populate `docs/07-testing-and-evaluation.md` with verified outputs, audit `docs/01`–`08`, write `README.md`, and run final `./mvnw.cmd test` + `npm run build`.
