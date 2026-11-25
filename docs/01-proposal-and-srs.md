# 01. Project Proposal and Software Requirements Specification (SRS)

**Project Name:** CSRF Security Lab — A Web-Based Cross-Site Request Forgery Attack Simulation and Prevention Platform  
**Course:** Information Security and Safety (BMVATTT)  
**Baseline Version:** v1.1 (Aligned with Final Strategic Direction)  
**Author / Team:** `[TO BE FILLED BY AUTHOR]`  
**Instructor / Institution:** `[TO BE FILLED BY AUTHOR]`  
**Submission Date:** `[TO BE FILLED BY AUTHOR]`

---

## 1. Project Charter & Proposal

### 1.1 Problem Statement
Cross-Site Request Forgery (CSRF, CWE-352) arises when a web application relies exclusively on ambient credentials — most notably session cookies automatically attached by web browsers — to authorize state-changing HTTP requests. Despite decades of awareness, students and developers frequently misunderstand:
1. Why CORS alone does not prevent simple cross-site state mutations and why an attacker does not need to read the HTTP response for an attack to succeed.
2. Why `SameSite=Lax` protects standard cross-site `POST` forms yet still leaves state-changing `GET` endpoints exposed during top-level navigations.
3. Why Naive Double Submit Cookies fail under cookie-injection threat models compared to cryptographically signed, session-bound implementations.
4. Why missing `Origin`, `Referer`, or `Sec-Fetch-Site` headers must never be treated as proof of a trusted same-origin request.

### 1.2 Project Goal
Build a hybrid **Security Research Lab and Portfolio-Grade Cybersecurity Product** that operates in an isolated local environment (`localhost` vs. `127.0.0.1`). The platform simulates a fictional online bank, demonstrates live cross-site exploitation against an intentionally vulnerable endpoint set, evaluates seven CSRF defense mechanisms independently and in layered combination, records leak-free HTTP telemetry, and provides reproducible verification evidence across 15 formal test cases (`TC01`–`TC15`).

### 1.3 Scope Statement

| Tier | Modules & Capabilities |
|---|---|
| **Core MVP** | **M01** Authentication & Banking Simulation (layered production defense); **M02** Vulnerability Lab (profile-gated `POST` and `GET` endpoints); **M03** Attack Simulation (HTML Form, Unsafe `GET`, Simple `fetch()`, Preflighted JSON `fetch()` launched from `127.0.0.1:5174`); **M04** Protection Lab (6 isolated server mechanisms + browser-enforced `SameSite` session cookie policy); **M05** Request Inspector (zero-secret, zero-fingerprint telemetry); **M06** Security Monitoring & Comparison (authentic DB-backed metrics and Vulnerable vs. Protected comparisons). |
| **Basic Academic Support (Included in MVP)** | **M07 (Basic)** Research & Knowledge Center (OWASP Cheat Sheet synthesis, CORS vs. CSRF, 7-defense comparison); **M08 (Basic)** Test Management & Reporting (TC01–TC15 catalog, execution run tracking linked to `SecurityEvent` IDs, Markdown/JSON export). |
| **Deferred (Post-MVP)** | Interactive M07 quizzes/walkthrough checklists, formatted DOCX/PDF export, automated Playwright browser harness. |
| **Out of Scope** | Real financial transactions, external/third-party attack targets, public cloud deployment of Vulnerable Mode or the Attacker Site, unrelated vulnerability labs (SQLi, XSS, SSRF). |

---

## 2. Stakeholder Analysis

| Stakeholder | Role / Interest | Key Needs & Concerns |
|---|---|---|
| **Course Instructor / Evaluation Committee** | Evaluates academic rigor, OWASP alignment, threat modeling, and reproducible test evidence | Clear mapping between theory and live proof; authentic non-fabricated metrics; complete `docs/01`–`08` synchronization. |
| **Student Researcher / Presenter** | Uses the lab to study CSRF and perform live classroom demonstrations | Reliable cross-site attack execution in Chrome; easy balance reset; clean visual Request Inspector trace. |
| **Security Engineer / Portfolio Reviewer** | Evaluates software architecture, secure coding practices, and product polish | Disjoint `SecurityFilterChain` isolation, deadlock-free ACID banking, zero-secret logging, clean TypeScript/React SOC UI. |
| **Lab Administrator (`ADMIN` role)** | Configures `SameSite` cookie mode, missing-header research toggles, and demo balance resets | Explicit warnings on insecure research toggles; immediate state reset for repeatable demos. |

---

## 3. System Modules (M01–M08)

- **M01 — Authentication & Banking Simulation:** BCrypt login/logout, minimal user registration (`USER` role + starter account), session timeout handling, explicit JSON `401`/`403` REST error semantics, cookie-policy metadata viewer, account dashboard, atomic transfers with canonical ascending `account.id` pessimistic locking, ownership enforcement, and transaction ledger under Production Layered Defense.
- **M02 — Vulnerability Lab:** Isolated `lab`-profile endpoints (`/api/lab/vulnerable/transfer` and `/api/lab/vulnerable/transfer-get`) authenticated solely by session cookie with CSRF validation disabled.
- **M03 — Attack Simulation:** Parameterized scenario builder (victim, recipient, amount, target endpoint, browser attack vector) generating live payloads on `http://127.0.0.1:5174`, capturing before/after balances and recording `AttackSimulation` verdicts (`EXPLOITED` / `BLOCKED`).
- **M04 — Protection Lab:** Isolated endpoints for Synchronizer Token, Naive Double Submit (*Research Comparison Only*), Signed HMAC Double Submit, Origin Validation, Referer Validation, and Fetch Metadata (`Sec-Fetch-Site`), paired with an Admin-configurable `SameSite` cookie issuance policy (`STRICT` / `LAX` / `NONE`).
- **M05 — Request Inspector:** High-priority telemetry filter recording safe HTTP headers, boolean presence flags, routing chain, HTTP status, decision, and standardized `reason_code` into `security_events` with zero raw secrets and zero derived fingerprints.
- **M06 — Security Monitoring & Comparison:** Real-data KPIs, rejection-reason breakdowns, attack simulation history, and Vulnerable vs. Protected matrices and charts backed exclusively by `security_events` and `attack_simulations`.
- **M07 — Research & Knowledge Center (Basic):** Structured in-app documentation explaining CSRF mechanics, OWASP Cheat Sheet & ASVS 5.0 guidance, Research vs. Production classifications, CORS vs. CSRF, and missing-header risks.
- **M08 — Test Management & Reporting (Basic):** In-app registry for `TC01`–`TC15`, manual/automated run recording linked to `SecurityEvent` IDs, and Markdown/JSON report export.

---

## 4. Functional Requirements

| ID | Module | Requirement Specification |
|---|---|---|
| **FR-01** | M01 | The system shall allow user registration (creating a `USER` account and starter fictional checking account) and authentication via BCrypt-hashed credentials. |
| **FR-02** | M01 | Unauthenticated or expired-session requests to protected REST endpoints shall return JSON `401 Unauthorized` (`UNAUTHENTICATED_OR_EXPIRED`) rather than HTTP `302` HTML login redirects. |
| **FR-03** | M01 | Logout shall invalidate the server `HttpSession` and emit a clearing `Set-Cookie` header for `JSESSIONID`. |
| **FR-04** | M01 | The system shall enforce role-based access (`USER`, `ADMIN`) and source-account ownership (`fromAccount.user.id == currentUser.id`), returning JSON `403 Forbidden` on violations. |
| **FR-05** | M01 | Authenticated users shall view their own accounts, balances (`DECIMAL(15,2)`), a safe recipient directory (account numbers and owner usernames only), and transaction history. |
| **FR-06** | M01 | Production banking transfers (`POST /api/bank/transfers`) shall require `application/json`, a valid Synchronizer CSRF token, Fetch Metadata/Origin defense-in-depth checks, positive amount, non-self destination, and sufficient funds. |
| **FR-07** | M01 | The Cookie Inspector shall display active cookie policy metadata (`Name`, `SameSite`, `HttpOnly`, `Secure`, `Path`, session active state) without exposing raw cookie values. |
| **FR-08** | M02 | Vulnerable Mode shall provide `POST /api/lab/vulnerable/transfer` accepting simple form/text/JSON payloads without CSRF validation when `lab` profile and `app.lab.vulnerable-enabled=true` are active. |
| **FR-09** | M02 | Vulnerable Mode shall provide `GET /api/lab/vulnerable/transfer-get` demonstrating unsafe state changes via `GET` and `SameSite=Lax` top-level navigation bypass. |
| **FR-10** | M02 | Lab endpoints (`/api/lab/**`) shall reject requests arriving from non-loopback remote IP addresses (`403`). |
| **FR-11** | M03 | Users shall configure simulations across 4 browser vectors: HTML `<form>` simple POST, unsafe `GET` navigation, CORS-safelisted simple `fetch()`, and preflighted JSON `fetch()`. |
| **FR-12** | M03 | Launching a simulation shall open the isolated attacker site (`http://127.0.0.1:5174`) and evaluate before/after balances and latest `SecurityEvent` to record `EXPLOITED` or `BLOCKED`. |
| **FR-13** | M03/Admin | Administrators shall be able to reset seeded fictional account balances to baseline values for repeatable demonstrations without fabricating security events. |
| **FR-14** | M04 | Protection Lab shall expose isolated endpoints for Synchronizer Token, Naive Double Submit (*Research Comparison Only*), Signed HMAC Double Submit, Origin Validation, Referer Validation, and Fetch Metadata (`Sec-Fetch-Site`). |
| **FR-15** | M04 | Administrators shall be able to configure session cookie `SameSite` policy (`STRICT`, `LAX`, `NONE`) applied on login `Set-Cookie` issuance, plus explicit research toggles (`allowMissingReferer`, `fetchMetadataFallbackToOrigin`). |
| **FR-16** | M04 | Every protection mechanism shall expose metadata classifying it as `PRODUCTION_RECOMMENDED`, `DEFENSE_IN_DEPTH`, or `RESEARCH_COMPARISON_ONLY`. |
| **FR-17** | M05 | Every banking, lab, and auth login/logout request shall be recorded in `security_events` with safe headers, boolean presence flags, HTTP status, decision, and `reason_code`, without raw secrets or derived fingerprints. |
| **FR-18** | M05 | Users shall filter, search, and inspect individual `SecurityEvent` records and view the exact validation decision trace. |
| **FR-19** | M06 | Monitoring dashboards shall dynamically aggregate counts and charts solely from persisted `security_events` rows, displaying a clean empty state when zero rows exist. |
| **FR-20** | M06 | Security Comparison shall present side-by-side behavior tables and charts contrasting Vulnerable Mode with each Protection Mode using real recorded executions. |
| **FR-21** | M07 | Research & Knowledge Center shall render structured educational references aligned with OWASP CSRF Prevention Cheat Sheet and ASVS 5.0. |
| **FR-22** | M08 | Test Management shall display `TC01`–`TC15`, allow recording verification runs linked to `SecurityEvent` IDs, and export Markdown/JSON reports. |

---

## 5. Non-Functional Requirements

| ID | Category | Specification |
|---|---|---|
| **NFR-01** | Safety & Isolation | Loopback bind (`127.0.0.1`) in `lab` profile; double guard (`@Profile("lab")` + `app.lab.vulnerable-enabled=true`) for Chain 1; prominent startup and UI warning banners; no public deployment artifacts for Vulnerable Mode. |
| **NFR-02** | Zero-Secret & Zero-Fingerprint Hygiene | Passwords hashed with BCrypt (`>= 10` rounds). Raw passwords, raw `JSESSIONID`s, raw CSRF tokens, HMAC keys, and any hashes/fingerprints derived from them shall never be persisted to `security_events`, logs, or error payloads. HMAC secret injected via environment variable (`APP_HMAC_SECRET`). |
| **NFR-03** | Telemetry Authenticity | Zero pre-seeded or synthetic rows in `security_events`, `attack_simulations`, or `security_test_runs`. |
| **NFR-04** | Transactional ACID & Deadlock Freedom | Transfers execute within `@Transactional` boundaries using `PESSIMISTIC_WRITE` locks acquired in canonical ascending `account.id` order (`min(id)` then `max(id)`), enforcing `balance >= 0`. |
| **NFR-05** | Secure Coding & Fail-Closed Defaults | Parameterized JPA queries only; Bean Validation on DTOs; constant-time cryptographic comparison (`MessageDigest.isEqual`); strict URI Origin parsing; missing security headers fail closed by default. |
| **NFR-06** | UI/UX Quality & Accessibility | Consistent dark-graphite Security Operations Center design system with high-contrast WCAG AA palette, single icon library (`@phosphor-icons/react`), desktop (`>= 1280px`) and tablet (`>= 768px`) responsiveness, loading/empty/error/success states. |
| **NFR-07** | Performance | Local p95 transfer latency `< 300 ms`; monitoring aggregation `< 500 ms` up to 10,000 `security_events`. |
| **NFR-08** | Reproducibility | Repeatable `./mvnw.cmd test`, `npm run build`, versioned Flyway migrations, and strict alignment across `docs/01`–`08`. |

---

## 6. Use Case Specifications (Summary)

| Use Case ID | Actor | Use Case Name | Primary Flow Summary |
|---|---|---|---|
| **UC-01** | User / Admin | Authenticate & Inspect Cookie Policy | User logs in via `POST /api/auth/login`; server rotates session ID, issues `JSESSIONID` with configured `SameSite`, and returns user/cookie metadata. |
| **UC-02** | User | Execute Legitimate Banking Transfer | User submits JSON transfer with valid `X-CSRF-TOKEN` header; Chain 4 validates session, CSRF token, Origin/Fetch-Metadata, ownership, and balances atomically. |
| **UC-03** | Researcher | Launch Cross-Site Attack Simulation | Researcher selects victim/target/amount/vector/mode, records pre-attack balance snapshot (`AttackSimulation`), executes payload from `127.0.0.1:5174`, and evaluates balance delta + `SecurityEvent`. |
| **UC-04** | Researcher | Test Isolated CSRF Defense Mechanism | Researcher sends valid and malformed requests against Chain 2 (Synchronizer) or Chain 3 (Double Submit / Origin / Referer / Fetch Metadata) and compares responses. |
| **UC-05** | Researcher | Inspect HTTP Forensics & Telemetry | Researcher opens M05 Request Inspector and M06 Monitoring/Comparison to inspect headers, presence flags, and real rejection statistics. |
| **UC-06** | Admin | Configure Lab Policy & Reset Balances | Admin updates `SameSite` policy (`STRICT`/`LAX`/`NONE`), toggles research flags, or resets demo account balances to baseline. |
| **UC-07** | Researcher | Track & Export Formal Tests (TC01–TC15) | Researcher links recorded `SecurityEvent` evidence to `TC01`–`TC15` in M08 and exports a Markdown or JSON report. |
