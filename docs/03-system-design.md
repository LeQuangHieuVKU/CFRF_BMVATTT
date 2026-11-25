# 03. System Design and Architecture

---

## 1. Verified Technology Stack

| Layer | Technology | Target / Baseline Version | Compatibility & Justification |
|---|---|---|---|
| **Runtime** | Java LTS | `21.0.10 LTS` (verified) | Supported by Spring Boot 4.x; provides Virtual Threads and modern crypto APIs. |
| **Backend Framework** | Spring Boot | `4.1.3` (verified via `mvnw dependency:tree`) | Active OSS maintenance window (through July 2027 per `spring.io`); built on Spring Framework 7 / Jakarta EE 11. |
| **Security** | Spring Security | `7.1.3` (BOM-managed) | Native Jakarta EE 11 multi-`SecurityFilterChain` routing and Synchronizer CSRF support. |
| **Persistence** | Spring Data JPA + Hibernate ORM | `Hibernate 7.4.15.Final` (BOM-managed) | Supports MySQL 8.0+ and MariaDB (`MariaDBDialect` advises 10.6.0+ minimum while running cleanly on local XAMPP MariaDB 10.4.32); provides `PESSIMISTIC_WRITE` locking. |
| **Migrations** | Flyway | `12.4.0` (`flyway-core` + `flyway-mysql`) | Versioned SQL migrations verified on both H2 and MariaDB 10.4.32. |
| **Database** | MariaDB 10.4 (local `lab`) / MySQL 8 (portable `mysql8`) | Local: `10.4.32-MariaDB` (`mariadb-java-client 3.5.11`) / Target: `MySQL 8.0+` (`mysql-connector-j 26.10.0`) | Host environment runs XAMPP MariaDB 10.4.32; portable `mysql8` profile bundled alongside `lab`. |
| **Build** | Maven Wrapper (`mvnw`) | Maven `3.9.x` | Reproducible builds without global Maven installation. |
| **Frontend** | React + TypeScript + Vite + Tailwind CSS | `React 19.3.1`, `TS ~7.0.2`, `Vite 8.3.8`, `Tailwind 4.3.5`, `Recharts 3.11.1`, `@phosphor-icons/react 2.1.10`, `Node 24.14.1` | `@tailwindcss/vite 4.3.5` cleanly supports Vite 8; zero peer conflicts or vulnerabilities. |
| **Attacker Site** | Node HTTP Static Server | Node `24.14.1` (`http` stdlib) | Zero external dependencies; strictly bound to `127.0.0.1:5174` for true cross-site origin isolation. |

---

## 2. System Architecture & Dual-Origin Local Topology

```mermaid
flowchart LR
  subgraph VictimBrowser["Victim Browser Session"]
    BankTab["Trusted Lab UI<br/>http://localhost:5173"]
    AttackerTab["Isolated Attacker Site<br/>http://127.0.0.1:5174"]
  end

  subgraph ViteDev["Vite Dev Server (localhost:5173)"]
    Proxy["/api Reverse Proxy<br/>(changeOrigin: false, headers preserved)"]
  end

  subgraph SpringBackend["Spring Boot Backend (127.0.0.1:8080)"]
    Rec["RequestRecordingFilter<br/>(Zero-Secret / Zero-Fingerprint)"]
    Chain1["Chain 1 @Order(1)<br/>/api/lab/vulnerable/**"]
    Chain2["Chain 2 @Order(2)<br/>/api/lab/protected/synchronizer/**"]
    Chain3["Chain 3 @Order(3)<br/>/api/lab/protected/** (LabProtectionFilter)"]
    Chain4["Chain 4 @Order(4)<br/>/** (Prod Banking, Auth, Inspector, Admin)"]
    Svc["Domain Services<br/>(Auth, Banking ACID, Lab, Monitoring, Tests)"]
  end

  DB[("Relational DB<br/>csrf_lab (MariaDB / MySQL)")]

  BankTab -- "Same-Origin /api/*" --> Proxy
  Proxy -- "Preserves Origin: http://localhost:5173" --> Rec
  AttackerTab -. "Cross-Site Form / GET / fetch()<br/>Origin: http://127.0.0.1:5174<br/>Sec-Fetch-Site: cross-site" .-> Rec
  Rec --> Chain1
  Rec --> Chain2
  Rec --> Chain3
  Rec --> Chain4
  Chain1 --> Svc
  Chain2 --> Svc
  Chain3 --> Svc
  Chain4 --> Svc
  Svc --> DB
```

### Why `localhost:5173` vs. `127.0.0.1:5174`?
Browsers define **site** by scheme + registrable domain (ports are ignored for `SameSite` and `Sec-Fetch-Site`). Running the attacker on `localhost:5174` would be treated as **same-site** with `localhost:5173`. Binding the attacker site to `http://127.0.0.1:5174` creates a genuine **cross-site** boundary (`Sec-Fetch-Site: cross-site`, `SameSite=Strict/Lax` enforcement) without modifying OS `hosts` files.

### Trusted Origin & Vite Proxy Separation
- `app.security.trusted-origins` defaults to `http://localhost:5173` (the browser-facing origin), NOT `http://localhost:8080` (internal backend bind address).
- Vite proxies `/api` to `http://127.0.0.1:8080` with `changeOrigin: false`, preserving authentic browser `Origin`, `Referer`, and `Sec-Fetch-*` headers.
- `TrustedOriginMatcher` parses `Origin` via `java.net.URI` and checks exact equality on `scheme`, `host`, and normalized effective port (`80`/`443`/explicit).

---

## 3. Consolidated 4-Chain `SecurityFilterChain` Architecture

To eliminate chain sprawl while maintaining airtight isolation, the backend registers **exactly 4 ordered, disjoint `SecurityFilterChain` beans**. All 4 chains configure JSON `RestAuthenticationEntryPoint` (`401`) and `RestAccessDeniedHandler` (`403`) so REST APIs never emit `302` HTML login redirects.

| Order | Bean Name | `securityMatcher` | Activation Guard | Purpose & Controls |
|---|---|---|---|---|
| **`@Order(1)`** | `vulnerableLabFilterChain` | `/api/lab/vulnerable/**` | `@Profile("lab")` AND `app.lab.vulnerable-enabled=true` | Session auth (`401` JSON), **CSRF disabled**, loopback-only guard. Completely absent if disabled. |
| **`@Order(2)`** | `synchronizerLabFilterChain` | `/api/lab/protected/synchronizer/**` | `@Profile("lab")` | Session auth (`401` JSON) + **Spring Security native Synchronizer Token** (`HttpSessionCsrfTokenRepository`) in isolation. |
| **`@Order(3)`** | `customLabFilterChain` | `/api/lab/protected/**` | `@Profile("lab")` | Session auth (`401` JSON), native CSRF off, single `LabProtectionFilter` dispatching strictly to `/double-submit-naive/**`, `/double-submit-signed/**`, `/origin/**`, `/referer/**`, `/fetch-metadata/**`, and failing closed (`403`) on unknown subpaths. |
| **`@Order(4)`** | `coreAppFilterChain` | `/**` (Catch-All) | Always Active | Permits only `/api/auth/login`, `/api/auth/register`, `/api/auth/csrf`, `/api/auth/cookie-info`, `/api/research/**`; requires `USER`/`ADMIN` for `/api/bank/**`, `/api/inspector/**`, `/api/monitoring/**`, `/api/simulations/**`, `/api/tests/**`, `/api/auth/me`, `/api/auth/logout`; requires `ADMIN` for `/api/admin/**`; **`anyRequest().denyAll()`**. Enforces **Production Layered Defense**: native Synchronizer CSRF + `ProductionDefenseFilter` (Origin/Fetch-Metadata/`Origin: null` block + strict `application/json` on `/api/bank/transfers`). |

---

## 4. Use Case & Behavioral Diagrams

### 4.1 Use Case Diagram

```mermaid
flowchart LR
  User(["Authenticated User"])
  Researcher(["Security Researcher"])
  Admin(["Lab Administrator"])

  subgraph LabSystem["CSRF Security Lab"]
    UC1["Login, Register & Inspect Cookie Policy"]
    UC2["Execute Production Banking Transfer"]
    UC3["Configure & Launch Cross-Site Attack"]
    UC4["Test Isolated CSRF Defenses (6 Server + SameSite)"]
    UC5["Inspect Recorded Requests & Monitoring Charts"]
    UC6["Read OWASP Research & Record TC01-TC15 Runs"]
    UC7["Configure SameSite / Research Toggles & Reset Demo"]
  end

  User --> UC1
  User --> UC2
  Researcher --> UC1
  Researcher --> UC3
  Researcher --> UC4
  Researcher --> UC5
  Researcher --> UC6
  Admin --> UC1
  Admin --> UC7
```

### 4.2 Sequence Diagram — Vulnerable Attack (HTML Form / Simple `fetch()`)

```mermaid
sequenceDiagram
  actor Victim
  participant BankUI as "Bank UI (localhost:5173)"
  participant Attacker as "Attacker Site (127.0.0.1:5174)"
  participant API as "Spring Boot Chain 1 (/api/lab/vulnerable)"
  participant DB as "Database (csrf_lab)"

  Victim->>BankUI: Login (alice / password)
  BankUI->>API: POST /api/auth/login
  API-->>BankUI: 200 OK + Set-Cookie: JSESSIONID=...; HttpOnly; SameSite=None; Secure
  Note over Victim,Attacker: Victim visits attacker page in same browser
  Attacker->>API: POST /api/lab/vulnerable/transfer (simple form or simple fetch, credentials: include)
  Note right of Attacker: Browser attaches JSESSIONID automatically.<br/>No CORS preflight triggered for simple POST!
  API->>DB: Lock accounts (min id -> max id), debit Alice, credit Mallory
  API->>DB: Insert SecurityEvent (ALLOWED, zero raw secrets)
  API-->>Attacker: 200 OK (If fetch(): Chrome blocks JS from reading body, but transfer already executed!)
```

### 4.3 Sequence Diagram — Synchronizer Token Blocked (TC02–TC04)

```mermaid
sequenceDiagram
  participant Attacker as "Attacker Site (127.0.0.1:5174)"
  participant Rec as "RequestRecordingFilter"
  participant Chain2 as "Chain 2 (Synchronizer CSRF Filter)"
  participant DB as "Database (csrf_lab)"

  Attacker->>Rec: POST /api/lab/protected/synchronizer/transfer (Cookie attached, missing/invalid X-CSRF-TOKEN)
  Rec->>Chain2: Forward request
  Chain2->>Chain2: Compare submitted token vs HttpSession token
  Chain2-->>Rec: 403 Forbidden (reasonCode: CSRF_TOKEN_MISSING / CSRF_TOKEN_INVALID)
  Rec->>DB: Persist SecurityEvent (REJECTED, safe headers, presence flags only)
  Rec-->>Attacker: 403 JSON Error
```

### 4.4 Activity Diagram — Atomic Transfer & Validation Flow

```mermaid
flowchart TD
  Start(["Transfer Request Received"]) --> AuthCheck{"Authenticated Session?"}
  AuthCheck -- "No" --> Ret401["Return 401 UNAUTHENTICATED_OR_EXPIRED"]
  AuthCheck -- "Yes" --> SecCheck{"Chain Defense Valid?"}
  SecCheck -- "No" --> Ret403["Return 403 (Specific CSRF/Origin/Header Reason)"]
  SecCheck -- "Yes" --> InputCheck{"Amount > 0 and fromId != toId?"}
  InputCheck -- "No" --> Ret400["Return 400 INVALID_TRANSFER_REQUEST"]
  InputCheck -- "Yes" --> Lock["Acquire PESSIMISTIC_WRITE Locks<br/>in Ascending account.id Order"]
  Lock --> OwnerCheck{"fromAccount.user.id == actor.id?"}
  OwnerCheck -- "No" --> RetOwn403["Return 403 UNAUTHORIZED_ACCOUNT_ACCESS"]
  OwnerCheck -- "Yes" --> BalCheck{"fromAccount.balance >= amount?"}
  BalCheck -- "No" --> RetBal400["Return 400 INSUFFICIENT_FUNDS"]
  BalCheck -- "Yes" --> Commit["Debit Source, Credit Target,<br/>Save Transaction + Commit"]
  Commit --> Ret200["Return 200 OK + Record ALLOWED Event"]
```

---

## 5. Domain Class Diagram

```mermaid
classDiagram
  class User {
    +Long id
    +String username
    +String passwordHash
    +UserRole role
    +boolean enabled
    +Instant createdAt
  }
  class Account {
    +Long id
    +String accountNumber
    +BigDecimal balance
    +String currency
    +String status
  }
  class Transaction {
    +Long id
    +BigDecimal amount
    +String status
    +String initiatedVia
    +String note
    +Instant createdAt
  }
  class SecurityEvent {
    +Long id
    +String correlationId
    +Instant occurredAt
    +String httpMethod
    +String requestPath
    +String chainName
    +String protectionMode
    +String originHeader
    +String refererHeader
    +String secFetchSite
    +String contentType
    +boolean sessionCookiePresent
    +boolean authenticatedPrincipalPresent
    +boolean csrfCookiePresent
    +boolean csrfTokenSubmitted
    +String csrfTokenTransport
    +String configuredSamesiteMode
    +int httpStatus
    +String decision
    +String reasonCode
    +long latencyMs
  }
  class AttackSimulation {
    +Long id
    +String attackVector
    +String targetMode
    +BigDecimal amount
    +BigDecimal victimBalanceBefore
    +BigDecimal victimBalanceAfter
    +String verdict
    +Instant createdAt
  }
  class SecurityTestCase {
    +String testId
    +String category
    +String title
    +String objective
    +int expectedHttpStatus
    +String expectedDecision
  }
  class SecurityTestRun {
    +Long id
    +int actualHttpStatus
    +String status
    +String browserEnvironment
    +String evidenceNotes
    +Instant executedAt
  }

  User "1" --> "*" Account : owns
  Account "1" --> "*" Transaction : source/destination
  SecurityEvent "0..1" <-- "1" Transaction : audit link
  User "1" --> "*" AttackSimulation : launches
  AttackSimulation "*" --> "0..1" SecurityEvent : evaluates
  AttackSimulation "*" --> "0..1" Transaction : resulting exploit
  SecurityTestCase "1" --> "*" SecurityTestRun : verified by
  SecurityTestRun "*" --> "0..1" SecurityEvent : links evidence
```

---

## 6. Security Logging & Cookie Policy

### 6.1 Zero-Secret & Zero-Fingerprint Logging Rule
`RequestRecordingFilter` **never** persists or logs:
- Passwords, `Cookie` header values, `Set-Cookie` header values, raw `JSESSIONID` values, raw CSRF tokens, HMAC secrets, or **any hash/HMAC/truncated fingerprint derived from cookies, sessions, or tokens**.
- Query strings in `Referer` headers (stripped prior to persistence).

It records **only** boolean presence flags (`sessionCookiePresent`, `csrfCookiePresent`, `csrfTokenSubmitted`), structural metadata (`csrfTokenTransport`, `configuredSamesiteMode`), safe headers (`originHeader`, sanitized `refererHeader`, `secFetchSite`, `secFetchMode`, `secFetchDest`, `contentType`), routing info, status, decision, `reasonCode`, `correlationId`, and latency.

### 6.2 Dynamic `SameSite` Cookie Issuance (`SameSiteSessionCookieFilter`)
`SameSite` is strictly a browser-enforced cookie attribute configured on `Set-Cookie` at login/session issuance, **not** an endpoint validation filter. `SameSiteSessionCookieFilter` rewrites outgoing `Set-Cookie` headers for `JSESSIONID` according to `LabSettingsService.getSameSiteMode()`:
- `STRICT`: `HttpOnly; Path=/; SameSite=Strict`
- `LAX`: `HttpOnly; Path=/; SameSite=Lax`
- `NONE`: `HttpOnly; Path=/; Secure; SameSite=None`

### 6.3 Missing-Header & `Origin: null` Policy
Missing headers are **never** treated as proof of a trusted request:
- `Origin: null`: rejected (`403`, `ORIGIN_NULL`) across Origin-validated, Production, and fallback paths.
- Missing `Origin`: rejected (`403`, `ORIGIN_MISSING`) on `/api/lab/protected/origin/**`; never grants trust on Production banking (still requires valid Synchronizer token).
- Missing `Referer`: rejected (`403`, `REFERER_MISSING`) by default on `/api/lab/protected/referer/**`; only allowed when Admin explicitly activates the `allowMissingReferer` research anti-pattern toggle.
- Missing `Sec-Fetch-Site`: rejected (`403`, `FETCH_METADATA_MISSING`) in strict mode; when `fetchMetadataFallbackToOrigin=true`, delegates strictly to exact `TrustedOriginMatcher` verification (and rejects `403` if `Origin` is absent, `null`, or untrusted).
