# 07. Testing Strategy, Formal Test Suite (TC01–TC15) & Evaluation

---

## 1. Testing Strategy Overview

1. **Automated Unit & Security Integration Suite (`.\mvnw.cmd test`):** JUnit 5, Mockito, Spring Boot Test (`MockMvc`), `spring-security-test`, and multi-threaded database concurrency tests running against H2 (MySQL mode) with Flyway migrations enabled.
2. **Real Browser Verification (Chrome DevTools MCP):** Mandatory for browser-enforced rules (`SameSite=Strict/Lax/None`, `Sec-Fetch-Site: cross-site`, CORS preflight vs. simple `fetch()`, and Vite proxy `Origin` preservation).
3. **API Regression Collection (`postman/`):** Reproducible Postman v2.1 collection with automated `pm.test(...)` status and `reasonCode` assertions.
4. **Evidence Rule:** No synthetic or pre-claimed results. Actual results, HTTP statuses, and Chrome version details below are recorded only after execution in Phase 6.

---

## 2. Formal Test Case Specifications (TC01–TC15)

| ID | Category | Objective & Preconditions | Test Steps & Input Data | Expected Result & HTTP Status | Actual Result & Evidence |
|---|---|---|---|---|---|
| **TC01** | Valid Request (Synchronizer) | Prove authenticated transfer with valid Synchronizer token succeeds.<br>*Pre:* Logged in as `alice`; fetched `/api/auth/csrf`. | `POST /api/lab/protected/synchronizer/transfer` with valid `JSESSIONID` + matching `X-CSRF-TOKEN` (`$100.00` to `ACC-BOB-001`). | `200 OK`; balances updated; `SecurityEvent` logged (`ALLOWED`, `VALID`). | `[PENDING EXECUTION]` |
| **TC02** | Missing Token | Prove Synchronizer endpoint rejects transfer omitting CSRF token.<br>*Pre:* Logged in as `alice`. | `POST /api/lab/protected/synchronizer/transfer` with `JSESSIONID` and **no** `X-CSRF-TOKEN` header or `_csrf` param. | `403 Forbidden`; `reasonCode=CSRF_TOKEN_MISSING`; balances unchanged. | `[PENDING EXECUTION]` |
| **TC03** | Invalid Token | Prove Synchronizer endpoint rejects malformed/forged CSRF token.<br>*Pre:* Logged in as `alice`. | `POST /api/lab/protected/synchronizer/transfer` with `X-CSRF-TOKEN: forged-invalid-token-123`. | `403 Forbidden`; `reasonCode=CSRF_TOKEN_INVALID`; balances unchanged. | `[PENDING EXECUTION]` |
| **TC04** | Mismatched Token | Prove CSRF token from Session B cannot be replayed in Session A.<br>*Pre:* Active sessions for `alice` and `bob`. | Submit `bob`'s valid CSRF token on `POST /api/lab/protected/synchronizer/transfer` using `alice`'s `JSESSIONID`. | `403 Forbidden`; `reasonCode=CSRF_TOKEN_MISMATCH`; balances unchanged. | `[PENDING EXECUTION]` |
| **TC05** | Session Expiration & REST Auth | Prove expired or logged-out sessions return explicit JSON `401`, never `302` redirect.<br>*Pre:* Logged-in session invalidated via `/api/auth/logout` or expired timeout. | `POST /api/bank/transfers` with stale `JSESSIONID` cookie. | `401 Unauthorized` JSON (`reasonCode=UNAUTHENTICATED_OR_EXPIRED`), zero `Location` redirect, zero state change. | `[PENDING EXECUTION]` |
| **TC06** | Origin Validation (Exact & Edge Cases) | Prove strict URI matching rejects untrusted, prefix-spoofed, `null`, and missing `Origin`.<br>*Pre:* Logged in as `alice`. | `POST /api/lab/protected/origin/transfer` tested with: (a) `http://localhost:5173`, (b) `http://127.0.0.1:5174`, (c) `http://localhost:5173.evil.local`, (d) `https://localhost:5173`, (e) `Origin: null`, (f) missing `Origin`. | (a) `200 OK`; (b–d) `403 ORIGIN_UNTRUSTED`; (e) `403 ORIGIN_NULL`; (f) `403 ORIGIN_MISSING`. | `[PENDING EXECUTION]` |
| **TC07** | SameSite Cookie Behavior (Chrome) | Verify browser-enforced `SameSite` cookie attachment from `127.0.0.1:5174` against Chain 1.<br>*Pre:* Admin switches `sameSiteMode`, user re-logins in Chrome. | Test cross-site `POST` form & top-level `GET` from `127.0.0.1:5174` under `Strict`, `Lax`, and `None; Secure`. Inspect `Set-Cookie` and outgoing `Cookie` headers in DevTools. | `Strict`: `POST` `401`, `GET` `401`; `Lax`: `POST` `401`, top-level `GET` `200`; `None`: `POST` `200` (if attached). | `[PENDING EXECUTION]` |
| **TC08** | GET State Change | Prove unsafe `GET` mutates state in Vulnerable Lab but is blocked on Protected Banking.<br>*Pre:* Logged in as `alice`. | Issue `GET /api/lab/vulnerable/transfer-get?...` and `GET /api/bank/transfers?...`. | Vulnerable route: `200 OK` (transfer executed); Protected route: `405 Method Not Allowed`. | `[PENDING EXECUTION]` |
| **TC09** | Authorization Policy (IDOR & Role) | Prove ownership and `ADMIN` role enforcement independent of CSRF.<br>*Pre:* Logged in as `alice` (`USER`) with valid CSRF token. | (a) `POST /api/bank/transfers` debiting `ACC-BOB-001`; (b) `PUT /api/admin/settings` as `alice`. | (a) `403 UNAUTHORIZED_ACCOUNT_ACCESS`; (b) `403 INSUFFICIENT_ROLE`. | `[PENDING EXECUTION]` |
| **TC10** | Production Layered Banking Flow | Verify end-to-end M01 transfer succeeds legitimately while blocking cross-site Form, Simple `fetch()`, and Preflighted `fetch()`.<br>*Pre:* Logged in as `alice` on `localhost:5173`. | (a) Transfer via Banking UI; (b) cross-site Form `POST`, Simple `fetch()`, and JSON `fetch()` from `127.0.0.1:5174` toward `/api/bank/transfers`. | (a) `200 OK` + ledger entry; (b) Form & Simple `fetch()` rejected (`403`), Preflighted JSON `fetch()` blocked by CORS preflight. | `[PENDING EXECUTION]` |
| **TC11** | Naive Double Submit *(Research)* | Verify matching cookie+header passes and mismatch fails, plus cookie-fixation bypass.<br>*Pre:* Logged in as `alice`. | (a) Matching `XSRF-NAIVE-TOKEN` cookie & header; (b) mismatched values; (c) attacker-forged matching cookie+header `"attacker-fixed"`. | (a) `200 OK`; (b) `403 DOUBLE_SUBMIT_MISMATCH`; (c) `200 OK` proving naive pattern bypass! | `[PENDING EXECUTION]` |
| **TC12** | Signed Double Submit (HMAC) | Verify HMAC session-bound token passes while forged/tampered/cross-session pairs fail.<br>*Pre:* Logged in as `alice`, fetched `/double-submit-signed/token`. | (a) Valid signed cookie+header; (b) attacker-forged `"attacker-fixed"` pair; (c) tampered signature; (d) `bob`'s signed token replayed by `alice`. | (a) `200 OK`; (b–d) `403 DOUBLE_SUBMIT_SIGNATURE_INVALID`. | `[PENDING EXECUTION]` |
| **TC13** | Referer Validation | Verify trusted `Referer` passes, cross-site and missing `Referer` fail closed by default, and `allowMissingReferer` anti-pattern demonstrates bypass.<br>*Pre:* Logged in as `alice`. | `POST /api/lab/protected/referer/transfer` with: (a) `http://localhost:5173/attack-lab`, (b) `http://127.0.0.1:5174/`, (c) no `Referer` (default), (d) no `Referer` with `allowMissingReferer=true`. | (a) `200 OK`; (b) `403 REFERER_UNTRUSTED`; (c) `403 REFERER_MISSING`; (d) `200 OK` (research anti-pattern). | `[PENDING EXECUTION]` |
| **TC14** | Fetch Metadata (`Sec-Fetch-Site`) | Verify `same-origin` passes, `cross-site`/`same-site` fail, and missing header fails closed or falls back strictly to exact `Origin`.<br>*Pre:* Logged in as `alice`. | `POST /api/lab/protected/fetch-metadata/transfer` with: (a) `Sec-Fetch-Site: same-origin`, (b) `cross-site`, (c) `same-site`, (d) missing header (strict), (e) missing header + trusted `Origin` (fallback on), (f) missing header + missing `Origin` (fallback on). | (a) `200 OK`; (b–c) `403 FETCH_METADATA_CROSS_SITE`; (d) `403 FETCH_METADATA_MISSING`; (e) `200 OK`; (f) `403 ORIGIN_MISSING`. | `[PENDING EXECUTION]` |
| **TC15** | Transaction Consistency & Lock Ordering | Verify validation, non-negative balance invariant, and deadlock-free opposite-direction concurrency.<br>*Pre:* Accounts `ACC-ALICE-001` ($10,000) and `ACC-BOB-001` ($5,000). | (a) Insufficient funds / negative amount / self-transfer; (b) 10 parallel threads transferring `$2,000` from Alice; (c) 10 parallel `Alice->Bob` + 10 parallel `Bob->Alice` transfers. | (a) `400`; (b) max 5 succeed, balance never `< 0`; (c) zero deadlocks, exact conserved total `$15,000.00`. | `[PENDING EXECUTION]` |

---

## 3. Supplementary Mandatory Security Tests

- **ST01 — Filter-Chain Isolation & Matcher Ordering:** Verifies routing of `/api/lab/vulnerable/**`, `/api/lab/protected/synchronizer/**`, `/api/lab/protected/**`, and `/api/bank/**`, plus confirms Chain 1 is inactive when `app.lab.vulnerable-enabled=false`.
- **ST02 — Zero-Secret & Zero-Fingerprint Telemetry Audit:** Submits requests containing distinct canary `JSESSIONID` and CSRF token values and asserts that neither the raw values nor any SHA-256/Base64 derived fingerprints appear in `security_events` rows or captured log output.

---

## 4. Chrome DevTools Verification Runbook (Manual / MCP)

1. Start backend (`lab` profile on `127.0.0.1:8080`), Vite frontend (`localhost:5173`), and Attacker Site (`127.0.0.1:5174`).
2. Open `http://localhost:5173`, log in as `alice`, open **Network** tab (`Preserve log` checked) and **Application → Cookies → `http://localhost:5173`**.
3. Verify `JSESSIONID` has `HttpOnly=true` and `SameSite` matching current Admin policy; verify `/api/bank/**` requests preserve `Origin: http://localhost:5173` across the Vite proxy.
4. For **TC07**, use `admin` to switch `SameSite` between `Strict`, `Lax`, and `None` (re-logging in `alice` cleanly after each change) and trigger both `POST` and top-level `GET` attacks from `http://127.0.0.1:5174`. Capture whether `Cookie: JSESSIONID=...` was attached in Network request headers and check DevTools **Issues** tab for cookie warnings.
5. For **TC10**, launch Simple `fetch()` vs. Preflighted JSON `fetch()` from `127.0.0.1:5174` against Vulnerable vs. Production endpoints, observing CORS console errors alongside server-side `SecurityEvent` records in M05.
