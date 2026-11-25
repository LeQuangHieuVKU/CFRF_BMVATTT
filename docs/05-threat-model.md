# 05. Threat Model (STRIDE & Data Flow Analysis)

---

## 1. Data Flow Diagram & Trust Boundaries

```mermaid
flowchart LR
  subgraph TB1["Untrusted Attacker Zone (http://127.0.0.1:5174)"]
    ATK["Static Attacker App"]
  end

  subgraph TB2["Victim Browser (Cookie Jar + SOP/CORS)"]
    BR["Authenticated Browser Tab (http://localhost:5173)"]
  end

  subgraph TB3["Application Host (Loopback 127.0.0.1:8080)"]
    VULN["Chain 1: Vulnerable Lab"]
    PROT["Chains 2 & 3: Isolated Protection Lab"]
    CORE["Chain 4: Production Banking & Admin"]
    REC["RequestRecordingFilter"]
  end

  subgraph TB4["Persistence Layer"]
    DB[("csrf_lab Database")]
  end

  BR -- "Same-Origin via Vite Proxy" --> REC
  ATK -. "Cross-Site Form / GET / Simple fetch / Preflight fetch" .-> BR
  BR -. "Forwards Cookies Automatically" .-> REC
  REC --> VULN
  REC --> PROT
  REC --> CORE
  VULN --> DB
  PROT --> DB
  CORE --> DB
  REC --> DB
```

### Trust Boundaries
- **`TB1` (Attacker Origin -> Victim Browser):** Attacker origin (`http://127.0.0.1:5174`) cannot read `localhost` cookies (`HttpOnly` or SOP) or cross-origin CORS-protected responses, yet can induce the browser to send simple `POST`, `GET`, and simple `fetch()` requests carrying ambient `JSESSIONID` cookies.
- **`TB2` (Victim Browser -> Spring Backend via Vite Proxy):** Browser-facing origin (`http://localhost:5173`) must be preserved identically across the Vite proxy so backend Origin/Referer/Fetch-Metadata controls inspect real browser headers.
- **`TB3` (Lab Endpoints vs. Production Endpoints):** Intentionally vulnerable endpoints (Chain 1) and single-control research routes (Chains 2–3) must never leak into or weaken Chain 4 (`/api/bank/**`, `/api/admin/**`).
- **`TB4` (Backend -> Database):** All SQL operations must remain parameterized and atomic; `security_events` must never persist raw secrets or derived fingerprints.

---

## 2. Assets & Threat Actors

### Critical Assets
1. **Account Balances & Ledger (`accounts`, `transactions`):** Financial integrity of simulated banking accounts.
2. **Authentication Credentials & Session Integrity (`users`, `JSESSIONID`, `APP_HMAC_SECRET`, Synchronizer CSRF tokens).**
3. **Audit & Telemetry Accuracy (`security_events`, `attack_simulations`, `security_test_runs`):** Must reflect authentic system behavior without leaking secrets.
4. **Host & Network Safety:** Preventing accidental external access to Chain 1 Vulnerable Mode.

### Threat Actors
1. **External Cross-Site Web Attacker:** Hosts malicious HTML/JS on `127.0.0.1:5174` to forge transfers on a logged-in victim's browser.
2. **Authenticated Peer User (Malicious Insider):** Logs in legitimately (`mallory`) and attempts IDOR transfers from `alice`'s account, cross-session CSRF token replay, or `/api/admin/**` privilege escalation.
3. **Subdomain / Network Cookie Injector (Research Threat Model):** Plants a crafted cookie value to defeat Naive Double Submit Cookie checks.
4. **Misconfiguration / Accidental Exposure Actor:** Attempts to start `lab` profile on a public interface or enable insecure research toggles unknowingly.

---

## 3. STRIDE Threat Matrix & Mitigations

| STRIDE Category | Threat Scenario | Entry Point | Mitigation Control in CSRF Security Lab |
|---|---|---|---|
| **Spoofing** | Cross-site forged transfer using victim's ambient `JSESSIONID` (Form `POST`, simple `fetch()`, or unsafe `GET`) | `/api/bank/transfers`, `/api/lab/**` | Production Chain 4 requires **Synchronizer Token + Fetch Metadata/Origin + `SameSite=Lax` + `application/json`** and rejects `GET` mutations (`405`). |
| **Spoofing** | Attacker plants matching Naive Double Submit cookie + header pair | `/api/lab/protected/double-submit-naive/transfer` | Demonstrated as a **Research Vulnerability**; mitigated on `/double-submit-signed/**` via **HMAC-SHA256 bound to server session binding ID**. |
| **Spoofing** | Spoofing `Origin` via prefix match (`localhost:5173.evil.local`) or `Origin: null` | Any protected endpoint | `TrustedOriginMatcher` parses strict `java.net.URI` equality (`scheme + host + effectivePort`) and unconditionally rejects `Origin: null` (`403`). |
| **Spoofing / Bypass** | Exploiting missing `Origin`, `Referer` (`no-referrer`), or missing `Sec-Fetch-Site` headers | `/api/lab/protected/{origin,referer,fetch-metadata}/**` | **Fail-closed defaults (`403`)** on missing headers; fallback mode on Fetch Metadata delegates strictly to exact `TrustedOriginMatcher` (never auto-allows). |
| **Tampering** | Race condition or deadlock via simultaneous opposite-direction transfers (`A->B` and `B->A`) | `BankingService.transfer` | `@Transactional` + `PESSIMISTIC_WRITE` locks acquired in canonical ascending `account.id` order (`CHECK balance >= 0`). |
| **Repudiation** | Disputing whether an attack or defense check occurred | All `/api/bank/**` and `/api/lab/**` | `RequestRecordingFilter` logs every request with UUID `correlationId`, headers, presence flags, status, and standardized `reasonCode`. |
| **Information Disclosure** | Raw passwords, `JSESSIONID`, raw CSRF tokens, or reversible/correlatable token fingerprints exposed in `security_events` or error traces | `RequestRecordingFilter`, `GlobalExceptionHandler` | Zero-secret & zero-fingerprint persistence policy (boolean presence flags only), query string stripped from `Referer`, generic JSON errors, automated canary audit test. |
| **Elevation of Privilege** | Authenticated `USER` debiting another user's account (IDOR) or calling `/api/admin/**` | `/api/bank/transfers`, `/api/admin/**` | Server-side `fromAccount.user.id == actor.id` ownership verification (`403 UNAUTHORIZED_ACCOUNT_ACCESS`) + `ROLE_ADMIN` matcher (`403 INSUFFICIENT_ROLE`). |
| **Elevation / Exposure** | Vulnerable Mode exposed on non-loopback network or left active without `lab` profile | `/api/lab/vulnerable/**` | Dual guard (`@Profile("lab")` + `app.lab.vulnerable-enabled=true`), `server.address=127.0.0.1`, `LoopbackGuardFilter`, startup warning + red UI banner. |
