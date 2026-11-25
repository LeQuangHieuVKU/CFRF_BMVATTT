# 07. Testing Strategy, Formal Test Suite (TC01–TC15) & Verified Evaluation

---

## 1. Testing Strategy & Verified Execution Environment

1. **Automated Unit, Security & Concurrency Suite (`backend/mvnw.cmd test`):** JUnit 5, Mockito, Spring Boot Test (`MockMvc`), `spring-security-test`, and multi-threaded database concurrency tests on H2 (MySQL mode) with Flyway `V1` + `V2`.
2. **Real Browser DevTools Verification (Chromium DevTools Protocol):** Executed against the live local stack (`http://localhost:5173` Vite proxy -> `http://127.0.0.1:8080` Spring Boot + MariaDB `10.4.32`, with isolated attacker origin `http://127.0.0.1:5174`) using **Microsoft Edge / Chromium `158.0.4370.33`** (`HeadlessChrome/158.0.0.0 Edg/158.0.0.0`, because `chrome.exe` was not installed on the test workstation).
3. **API Regression Collection (`postman/`):** Reproducible Postman v2.1 collection (`postman/csrf-security-lab.postman_collection.json`) and environment (`postman/local.postman_environment.json`) with `pm.test(...)` status and `reasonCode` assertions.
4. **Build Verification:** Frontend TypeScript compile + Vite bundle (`npm run build`) and linter (`oxlint`).

---

## 2. Formal Test Case Execution Results (TC01–TC15)

*All results below reflect real, freshly verified automated JUnit/MockMvc runs (`23/23` passed) and real live Chromium `158.0.4370.33` CDP runs against MariaDB `csrf_lab`.*

| ID | Category | Objective & Steps Summary | Expected | Actual Result, HTTP Status & Evidence | Status |
|---|---|---|---|---|---|
| **TC01** | Valid Request (Synchronizer) | `POST /api/lab/protected/synchronizer/transfer` with valid `JSESSIONID` + `X-CSRF-TOKEN` from `/api/auth/csrf`. | `200 ALLOWED` | `200 OK`, `executed=true`; verified in `CsrfProtectionMechanismsTest.tc01_to_tc04_synchronizerTokenValidMissingInvalidAndMismatched`. | **PASS** |
| **TC02** | Missing Token | `POST /api/lab/protected/synchronizer/transfer` omitting `X-CSRF-TOKEN` and `_csrf`. | `403 CSRF_TOKEN_MISSING` | `403 Forbidden`, `reasonCode=CSRF_TOKEN_MISSING`; balances unchanged (`CsrfProtectionMechanismsTest`). | **PASS** |
| **TC03** | Invalid Token | `POST /api/lab/protected/synchronizer/transfer` with malformed header `forged-invalid-token-123`. | `403 CSRF_TOKEN_INVALID` | `403 Forbidden`, `reasonCode=CSRF_TOKEN_INVALID` (`CsrfProtectionMechanismsTest`). | **PASS** |
| **TC04** | Mismatched Token | Replay `bob`'s valid masked CSRF token inside `alice`'s authenticated session. | `403 CSRF_TOKEN_MISMATCH` | `403 Forbidden`, `reasonCode=CSRF_TOKEN_MISMATCH` (`CsrfProtectionMechanismsTest`). | **PASS** |
| **TC05** | Session Expiration & REST Auth | Unauthenticated `POST /api/bank/transfers` and post-logout `GET /api/auth/me` without valid session. | `401 UNAUTHENTICATED_OR_EXPIRED` (no `302`) | `401 Unauthorized` JSON, `Location` header absent, `reasonCode=UNAUTHENTICATED_OR_EXPIRED` (`AuthAndSessionTest.tc05_unauthenticatedAndLoggedOutRequestsReturnJson401WithoutRedirect`). | **PASS** |
| **TC06** | Origin Validation (Exact & Edge Cases) | Test `http://localhost:5173`, `http://127.0.0.1:5174`, `http://localhost:5173.evil.local`, `https://localhost:5173`, `Origin: null`, and missing `Origin`; plus verify Vite proxy live. | Exact trusted `200`; all others `403` | Exact `200`; untrusted/spoofs `403 ORIGIN_UNTRUSTED`; `null` `403 ORIGIN_NULL`; missing `403 ORIGIN_MISSING` (`CsrfProtectionMechanismsTest` + `TrustedOriginMatcherTest`). Live Chromium `Event #11` confirmed Vite proxy preserved `originHeader="http://localhost:5173"`. | **PASS** |
| **TC07** | SameSite Cookie Behavior (Chromium `158.0.4370.33`) | Isolated browser contexts per mode (`Strict`, `Lax`, `None`); cross-site `POST` & top-level `GET` from `127.0.0.1:5174` -> `localhost:5173/api/lab/vulnerable/*`. | `Strict`: `POST 401`, `GET 401`; `Lax`: `POST 401`, `GET 200`; `None`: `POST 200`, `GET 200` | **Strict:** `Set-Cookie` had `SameSite=Strict`; `POST` `Event #4` -> `401` (`sessionCookiePresent=false`), `GET` `Event #6` -> `401` (`sessionCookiePresent=false`).<br>**Lax:** `Set-Cookie` had `SameSite=Lax`; `POST` `Event #12` -> `401` (`sessionCookiePresent=false`), top-level `GET` `Event #14` -> **`200 ALLOWED` (`sessionCookiePresent=true`)**.<br>**None:** `Set-Cookie` had `Secure; HttpOnly; SameSite=None`; DevTools `CookieIssue` showed `cookieExclusionReasons=[]` (advisory `WarnThirdPartyPhaseout` on `localhost`); `POST` `Event #19` -> **`200 ALLOWED` (`sessionCookiePresent=true`)**, `GET` `Event #21` -> **`200 ALLOWED`**. | **PASS** |
| **TC08** | GET State Change | `GET /api/lab/vulnerable/transfer-get` vs. `GET /api/bank/transfers`. | Vuln `200`; Prod `405` | Vulnerable GET `200 OK` (`mode=VULNERABLE`); Protected Banking GET `405 METHOD_NOT_ALLOWED` (`CsrfProtectionMechanismsTest.tc08_...`). | **PASS** |
| **TC09** | Authorization Policy (IDOR & Role) | (a) `alice` with valid CSRF token debiting `ACC-BOB-001`; (b) `alice` (`USER`) calling `PUT /api/admin/settings`. | `403 UNAUTHORIZED_ACCOUNT_ACCESS` & `403 INSUFFICIENT_ROLE` | Both returned `403 Forbidden` with exact expected `reasonCode`s (`BankingTransferAndConcurrencyTest.tc09_...`). | **PASS** |
| **TC10** | Production Layered Banking & Cross-Site Vectors | Legitimate JSON transfer via `localhost:5173`; cross-site Simple `fetch()`, Preflighted JSON `fetch()`, and HTML `<form>` `POST` from `127.0.0.1:5174`. | Legit `200`; cross-site Form/Simple blocked `403`/`415`; JSON `fetch()` blocked by CORS | **MockMvc:** Legit `200` (`fromBalanceAfter=9750.00`), form-encoded with valid CSRF rejected `415 CONTENT_TYPE_INVALID` (`BankingTransferAndConcurrencyTest`).<br>**Live Chromium `158.0.4370.33`:** Legit `Event #11` `200 ALLOWED` (`fromBalanceAfter=9900`); under `SameSite=None`, cross-site Simple `fetch()` against Vulnerable `Event #19` threw JS `Failed to fetch` (CORS read block) **yet executed `200 ALLOWED` on server**, while Preflighted JSON `fetch()` against `/api/bank/transfers` was blocked by CORS preflight (`Failed to fetch`) and HTML `<form>` `POST` against `/api/bank/transfers` (`Event #23`, `sessionCookiePresent=true`) was rejected **`403 CSRF_TOKEN_MISSING`**. | **PASS** |
| **TC11** | Naive Double Submit *(Research)* | Mismatch rejected; attacker-planted matching cookie+header `"attacker-fixed-cookie"` tested. | Mismatch `403`; fixed pair bypasses (`200`) | Mismatch -> `403 DOUBLE_SUBMIT_MISMATCH`; forged matching pair -> **`200 OK`**, demonstrating OWASP cookie-fixation weakness (`CsrfProtectionMechanismsTest.tc11_and_tc12_...`). | **PASS** |
| **TC12** | Signed Double Submit (HMAC) | Valid HMAC session-bound token vs. forged static pair, tampered signature, and Bob's token replayed in Alice's session. | Valid `200`; forged/replayed `403` | Valid -> `200 OK`; forged static pair and cross-session replay -> `403 DOUBLE_SUBMIT_SIGNATURE_INVALID` (`SignedDoubleSubmitServiceTest` + `CsrfProtectionMechanismsTest`). | **PASS** |
| **TC13** | Referer Validation | Trusted `Referer`, cross-site `Referer`, missing `Referer` (default), and missing `Referer` with `allowMissingReferer=true`. | Trusted `200`; cross-site `403`; missing `403` default; toggle `200` | Trusted `200`; untrusted `403 REFERER_UNTRUSTED`; missing `403 REFERER_MISSING`; research anti-pattern toggle `200` (`CsrfProtectionMechanismsTest.tc13_and_tc14_...`). | **PASS** |
| **TC14** | Fetch Metadata (`Sec-Fetch-Site`) | `same-origin`, `cross-site`, missing (strict), missing + fallback + missing `Origin`, missing + fallback + trusted `Origin`, unknown subpath. | `same-origin` `200`; `cross-site` `403`; missing strict `403`; fallback requires exact `Origin` | `same-origin` `200`; `cross-site` `403 FETCH_METADATA_CROSS_SITE`; missing strict `403 FETCH_METADATA_MISSING`; fallback+missing Origin `403 ORIGIN_MISSING`; fallback+trusted Origin `200`; unknown subpath `403 UNKNOWN_LAB_MECHANISM` (`CsrfProtectionMechanismsTest`). | **PASS** |
| **TC15** | Transaction Consistency & Lock Ordering | Amount `<= 0`, self-transfer, 10 parallel `$2,000` debits from `$10,000`, and 20 parallel opposite-direction (`A->B` & `B->A`) transfers. | Validation `400`; exactly 5/10 debits succeed (`>= 0`); zero deadlocks & exact `$15,000` sum | Validation `400`; parallel debits: exactly `5/10` succeeded (`balance=0.00`, zero overdraft); opposite-direction 20-thread test completed with **0 deadlocks**, exact `Alice=$9,500.00`, `Bob=$5,500.00`, conserved total `$15,000.00` (`BankingTransferAndConcurrencyTest.tc15_...`). | **PASS** |

---

## 3. Supplementary Mandatory Security & UI Verification Results

| Test ID | Verification Scope | Command / Tool | Observed Verified Result | Status |
|---|---|---|---|---|
| **ST01** | 4-Chain Matcher Ordering & Vulnerable Flag Off | `SecurityFilterChainRoutingTest` + `VulnerableChainDisabledTest` | Exactly 4 disjoint chains when `vulnerable-enabled=true`; exactly 3 chains when `false`, returning `401` anonymous and `403` authenticated on `/api/lab/vulnerable/transfer`. | **PASS** |
| **ST02** | Zero-Secret & Zero-Fingerprint Telemetry Audit | `ZeroSecretLoggingTest` | Canary `JSESSIONID` and CSRF token strings (plus SHA-256 hex prefixes and Base64 encodings) confirmed absent from all persisted `security_events`; boolean presence flags (`sessionCookiePresent`, `csrfCookiePresent`, `csrfTokenSubmitted`) and sanitized `Referer` (`query` stripped) verified accurate. | **PASS** |
| **UI-01** | Frontend Build, Code Splitting & Static Lint | `npm run lint` (`oxlint`) + `npm run build` (`tsc -b && vite build`) | **`oxlint`: 0 warnings, 0 errors** (21 files, 116 rules). **`vite build`: exit `0`, 0 chunk-size warnings** (`5182` modules in `737 ms`; entry `21.29 kB`, 9 lazy page chunks `7.95–32.53 kB`, `icons-vendor 112.81 kB`, `react-vendor 258.11 kB`, `recharts-vendor 430.19 kB` — all `< 500 kB`). | **PASS** |
| **UI-02** | Live 9-Route Render, M07/M08 Advanced & Accessibility Audit | Chromium `158.0.4370.33` CDP audit across all 9 lazy routes (`/`, `/banking`, `/attack-lab`, `/protection-lab`, `/inspector`, `/monitoring`, `/comparison`, `/research`, `/tests`) | **0 console/runtime errors** across all 9 lazy-loaded routes; every route verified with unique `<h1>` and **0 orphaned form inputs** across all 35 labeled controls. Verified **M07 Guided Walkthrough** (`7` steps, `2/7 = 29%` progress persisted in `localStorage`) and **M08 Printable HTML/PDF Report** (`14,296`-byte HTML blob containing `@media print` CSS and live `TC01`–`TC15` telemetry). | **PASS** |

---

## 4. Automated Test Suite Summary (`backend/mvnw.cmd test`)

- `AuthAndSessionTest`: 3 passed
- `BankingTransferAndConcurrencyTest`: 3 passed
- `TrustedOriginMatcherTest`: 5 passed
- `CsrfSecurityLabApplicationTests`: 1 passed
- `ZeroSecretLoggingTest`: 1 passed
- `CsrfProtectionMechanismsTest`: 5 passed
- `MonitoringAndTestManagementTest`: 1 passed
- `SecurityFilterChainRoutingTest`: 2 passed
- `SignedDoubleSubmitServiceTest`: 1 passed
- `VulnerableChainDisabledTest`: 1 passed
- **Aggregate:** **23/23 tests passed, 0 failures, 0 errors, 0 skipped.**

---

## 5. Chrome / Edge DevTools Manual Reproduction Runbook

1. Start MariaDB/MySQL, backend (`mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=lab`), frontend (`npm run dev` on `http://localhost:5173`), and attacker site (`node server.mjs` on `http://127.0.0.1:5174`).
2. Open `http://localhost:5173/banking`, open DevTools **Network** (`Preserve log`) and **Application -> Cookies**, and sign in as `alice` / `Password123!`.
3. Inspect `POST /api/auth/login` response headers for `Set-Cookie: JSESSIONID=...; Path=/; HttpOnly; SameSite=Lax` and `POST /api/bank/transfers` request headers for `Origin: http://localhost:5173` and `Sec-Fetch-Site: same-origin`.
4. To reproduce **TC07**, log in as `admin` / `AdminPass123!` on `/tests`, switch `SameSite` between `STRICT`, `LAX`, and `NONE`, re-login as `alice`, and launch cross-site attacks from `/attack-lab` -> `http://127.0.0.1:5174`.
5. Import `postman/csrf-security-lab.postman_collection.json` and `postman/local.postman_environment.json` into Postman to execute the API assertion suite sequentially.
