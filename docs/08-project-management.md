# 08. Project Management, Backlog, Acceptance Criteria & Risk Register

**Team / Roles:** `[TO BE FILLED BY AUTHOR]`  
**Target Deadline:** `[TO BE FILLED BY AUTHOR]`  
**Execution Plan Reference:** [2026-11-25-csrf-security-lab.md](superpowers/plans/2026-11-25-csrf-security-lab.md)

---

## 1. Phase-Gated Milestones

| Phase | Milestone | Key Deliverables | Exit Gate |
|---|---|---|---|
| **Phase 0** | Repo Initialization | Git repo, `.gitignore`, `.env.example` | Initialized & committed (`done`) |
| **Phase 1–2** | Specs, Research & Design | `docs/01`–`08`, implementation plan | All 8 design docs + plan complete |
| **Phase 3** | Foundation & Spike | `csrf_lab` DB, Spring Boot 4.1.x skeleton, Flyway `V1`/`V2`, React/Vite/Tailwind UI shell, `127.0.0.1:5174` attacker server | `mvnw test` + `npm run build` + live MariaDB boot green |
| **Phase 4** | Backend Core (TDD) | 4-chain SecurityConfig, Auth + `SameSite` filter, ACID Banking, Vulnerable Lab, 6 Isolated Protections, Zero-Secret Recorder, Monitoring/Tests APIs | Full backend JUnit/MockMvc/Concurrency/Security suite 100% green |
| **Phase 5** | Frontend SOC UI | All 9 navigable views (M01–M08 + Settings), interactive Attack/Protection labs, Recharts telemetry | `npm run build` exits 0 with zero TS errors |
| **Phase 6** | Verification & Evidence | Postman collection, Chrome DevTools MCP verification (`TC07`, `TC10`, `a11y`), `docs/07` populated with real results | `TC01`–`TC15` + `ST01`–`ST02` 100% verified |
| **Phase 7** | Doc Sync & Handover | Doc-to-code audit across `docs/01`–`08`, `README.md`, clean git tree | Final verification commands pass cleanly |
| **Post-MVP** | Portfolio Polish & M07/M08 Advanced | Zero-warning `oxlint` cleanup, `React.lazy` route code splitting + vendor chunks (`< 500 kB`), M07 Interactive Guided Walkthrough, M08 Printable HTML/PDF Evaluation Report | `npm run lint` (`0 warnings, 0 errors`), `npm run build` (0 chunk warnings), live Chromium verification green |

---

## 2. Work Breakdown & Dependencies

| Task ID | Work Item | Depends On | Priority |
|---|---|---|---|
| **W01** | Provision `csrf_lab` database & scaffold Spring Boot 4.1.x + Flyway `V1`/`V2` | Phase 1–2 | Critical |
| **W02** | Scaffold Vite + React + Tailwind v4.2.2+ (`proxy: /api` with `changeOrigin: false`) & `127.0.0.1:5174` Attacker Site | Phase 1–2 | Critical |
| **W03** | Implement `TrustedOriginMatcher`, `LabSettingsService`, `LoopbackGuardFilter`, `GlobalExceptionHandler` (TDD) | W01 | Critical |
| **W04** | Implement Zero-Secret `RequestRecordingFilter` + `SecurityEvent` + `ST02` audit test (TDD) | W03 | Critical |
| **W05** | Implement `AuthController`, `SameSiteSessionCookieFilter`, JSON `401`/`403` handlers (TC05) | W04 | Critical |
| **W06** | Implement 4-Chain `SecurityConfig`, `SignedDoubleSubmitService`, `LabProtectionFilter`, `ProductionDefenseFilter` + `ST01` (TC01–TC04, TC06, TC11–TC14) | W05 | Critical |
| **W07** | Implement `BankingService` (canonical ascending lock ordering), `BankingController` (TC09, TC10, TC15) | W06 | Critical |
| **W08** | Implement `VulnerableLabController`, `ProtectionLabController`, `AttackSimulationController`, `AdminController` (TC08) | W07 | Critical |
| **W09** | Implement `InspectorController`, `MonitoringController`, `ResearchController`, `TestManagementController` | W08 | Critical |
| **W10** | Implement complete React SOC UI (9 sections) + finalize `attacker-site/` 4-vector harness | W02, W09 | Critical |
| **W11** | Create Postman collection & run full live Chrome DevTools MCP verification (`TC07`, `TC10`, `a11y`) | W10 | Critical |
| **W12** | Populate `docs/07` with verified results, sync all `docs/01`–`08`, write `README.md` | W11 | Critical |

---

## 3. Master Acceptance Criteria

- [x] **Safety:** Vulnerable Mode gated behind `lab` profile + flag + loopback-only guard; zero external targets.
- [x] **Zero-Secret Hygiene:** `ST02` (`ZeroSecretLoggingTest`) proves zero passwords, raw cookies, raw CSRF tokens, or derived fingerprints in `security_events`.
- [x] **Chain Isolation:** `ST01` (`SecurityFilterChainRoutingTest` + `VulnerableChainDisabledTest`) proves 4-chain routing order and complete absence of Chain 1 when disabled.
- [x] **Authentic Telemetry:** Zero fabricated rows; all M06 counts/charts match persisted DB records.
- [x] **Full Verification:** `TC01`–`TC15` executed across automated JUnit/MockMvc (`23/23` passed), Postman collection, and live Chromium `158.0.4370.33` DevTools verification (`SameSite`, CORS/Fetch, and 9-route UI/a11y audit) with 100% pass rate.
- [x] **Documentation Sync:** `docs/01`–`08` and `README.md` match implemented schema, endpoints, and verified command outputs.

---

## 4. Risk Register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| **R01** | Local XAMPP MariaDB 10.4 vs. MySQL 8 SQL/Flyway dialect difference | High | High | Bundle both `mariadb-java-client` and `mysql-connector-j` + `flyway-mysql`; test Flyway `V1`/`V2` directly against local MariaDB in Phase 3. |
| **R02** | Vite proxy modifying `Origin` or backend checking `:8080` | High | High | Set `changeOrigin: false` in Vite proxy; configure `app.security.trusted-origins=http://localhost:5173`; prove live in Chrome. |
| **R03** | Chrome `SameSite=None` requiring `Secure` on plain HTTP `localhost` | High | Medium | Test `SameSite=None; Secure` empirically in Chrome via `chrome-devtools-mcp`; document exact Chrome behavior and `CookieIssue` telemetry in `docs/07`. |
| **R04** | Spring Security 7 BREACH masked CSRF tokens breaking SPA headers | Medium | Medium | Expose `/api/auth/csrf` cleanly and verify SPA token round-trip in MockMvc + live Chrome. |
| **R05** | Deadlocks during concurrent opposite-direction bank transfers | Medium | High | Enforce canonical ascending `account.id` `PESSIMISTIC_WRITE` lock acquisition (`TC15`). |
| **R06** | Accidental secret/fingerprint logging in Request Inspector | Low | High | Enforce presence-flag-only schema and automated canary test (`ST02`). |
| **R07** | Documentation drifting from final code | Medium | Medium | Phase 7 doc-to-code audit before final commit. |
