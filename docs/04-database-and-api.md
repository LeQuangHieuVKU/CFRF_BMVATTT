# 04. Database Design and REST API Contracts

---

## 1. Relational Database Environment Note

- **Local Development / Demo Runtime (`lab` profile):** Connects to local MariaDB `10.4.32` (`jdbc:mariadb://127.0.0.1:3306/csrf_lab`) using `org.mariadb.jdbc:mariadb-java-client:3.5.11` and `flyway-mysql:12.4.0`. *(Note: Hibernate `7.4.15.Final` emits advisory `HHH000511` noting MariaDB `10.6.0` as its minimum officially supported dialect version while executing all `V1`/`V2` migrations and queries cleanly on local XAMPP `10.4.32`.)*
- **Portable Target Runtime (`mysql8` profile):** Connects to MySQL `8.0 / 8.4` (`jdbc:mysql://127.0.0.1:3306/csrf_lab`) using `com.mysql:mysql-connector-j:26.10.0` and `flyway-mysql:12.4.0`.
- **SQL Portability:** All Flyway migrations (`V1__init_schema.sql`, `V2__seed_demo_data.sql`) use standard ANSI/InnoDB DDL compatible across MariaDB 10.4+, MySQL 8.0+, and H2 (MySQL compatibility mode for automated tests).

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
  USERS ||--o{ ACCOUNTS : owns
  USERS ||--o{ ATTACK_SIMULATIONS : initiates
  ACCOUNTS ||--o{ TRANSACTIONS : debits
  ACCOUNTS ||--o{ TRANSACTIONS : credits
  SECURITY_EVENTS ||--o{ TRANSACTIONS : triggers
  SECURITY_EVENTS ||--o{ ATTACK_SIMULATIONS : evaluates
  TRANSACTIONS ||--o{ ATTACK_SIMULATIONS : links
  SECURITY_TEST_CASES ||--o{ SECURITY_TEST_RUNS : records
  SECURITY_EVENTS ||--o{ SECURITY_TEST_RUNS : evidences

  USERS {
    bigint id PK
    varchar username UK
    varchar password_hash
    varchar role
    boolean enabled
    timestamp created_at
  }
  ACCOUNTS {
    bigint id PK
    bigint user_id FK
    varchar account_number UK
    decimal balance
    varchar currency
    varchar status
    timestamp created_at
  }
  TRANSACTIONS {
    bigint id PK
    bigint from_account_id FK
    bigint to_account_id FK
    bigint security_event_id FK
    decimal amount
    varchar status
    varchar initiated_via
    varchar note
    timestamp created_at
  }
  SECURITY_EVENTS {
    bigint id PK
    varchar correlation_id UK
    timestamp occurred_at
    varchar http_method
    varchar request_path
    varchar chain_name
    varchar protection_mode
    varchar origin_header
    varchar referer_header
    varchar sec_fetch_site
    varchar sec_fetch_mode
    varchar sec_fetch_dest
    varchar content_type
    boolean session_cookie_present
    boolean authenticated_principal_present
    boolean csrf_cookie_present
    boolean csrf_token_submitted
    varchar csrf_token_transport
    varchar configured_samesite_mode
    int http_status
    varchar decision
    varchar reason_code
    bigint latency_ms
  }
  ATTACK_SIMULATIONS {
    bigint id PK
    bigint initiated_by_user_id FK
    bigint victim_account_id FK
    bigint target_account_id FK
    bigint security_event_id FK
    bigint transaction_id FK
    varchar attack_vector
    varchar target_mode
    decimal amount
    decimal victim_balance_before
    decimal victim_balance_after
    varchar verdict
    timestamp created_at
  }
  SECURITY_TEST_CASES {
    varchar test_id PK
    varchar category
    varchar title
    text objective
    int expected_http_status
    varchar expected_decision
  }
  SECURITY_TEST_RUNS {
    bigint id PK
    varchar test_id FK
    bigint security_event_id FK
    int actual_http_status
    varchar status
    varchar browser_environment
    text evidence_notes
    timestamp executed_at
  }
```

---

## 3. Table Specifications, Constraints & Indexes

1. **`users`**: `id BIGINT AUTO_INCREMENT PK`, `username VARCHAR(64) NOT NULL UNIQUE`, `password_hash VARCHAR(100) NOT NULL`, `role VARCHAR(16) NOT NULL`, `enabled BOOLEAN NOT NULL DEFAULT TRUE`, `created_at TIMESTAMP NOT NULL`.
2. **`accounts`**: `id BIGINT AUTO_INCREMENT PK`, `user_id BIGINT NOT NULL FK -> users(id)`, `account_number VARCHAR(32) NOT NULL UNIQUE`, `balance DECIMAL(15,2) NOT NULL CHECK (balance >= 0)`, `currency VARCHAR(3) NOT NULL DEFAULT 'USD'`, `status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'`, `created_at TIMESTAMP NOT NULL`. Index: `idx_accounts_user_id`.
3. **`transactions`**: `id BIGINT AUTO_INCREMENT PK`, `from_account_id BIGINT NOT NULL FK -> accounts(id)`, `to_account_id BIGINT NOT NULL FK -> accounts(id)`, `security_event_id BIGINT NULL FK -> security_events(id)`, `amount DECIMAL(15,2) NOT NULL CHECK (amount > 0)`, `status VARCHAR(16) NOT NULL`, `initiated_via VARCHAR(48) NOT NULL`, `note VARCHAR(255) NULL`, `created_at TIMESTAMP NOT NULL`. Indexes: `idx_tx_from`, `idx_tx_to`, `idx_tx_created`.
4. **`security_events`**: Safe telemetry only (zero raw credentials/cookies/CSRF tokens, zero derived hashes/fingerprints). Indexes: `idx_sec_events_occurred`, `idx_sec_events_mode_decision`, `idx_sec_events_reason`.
5. **`attack_simulations`**: Tracks configured attack launches and post-execution balance evaluations. Index: `idx_sim_created`.
6. **`security_test_cases`**: Seeded static definitions for `TC01`–`TC15`.
7. **`security_test_runs`**: Actual verification runs executed against the system (zero seeded rows). Index: `idx_test_runs_test_id`.

---

## 4. Standardized Error Response & `reason_code` Enum

All REST error responses (`400`, `401`, `403`, `404`, `405`, `409`) return JSON (never HTML redirects):

```json
{
  "timestamp": "2026-11-25T06:00:00Z",
  "status": 403,
  "error": "Forbidden",
  "reasonCode": "CSRF_TOKEN_MISSING",
  "message": "CSRF token missing from request header or form parameter.",
  "path": "/api/lab/protected/synchronizer/transfer",
  "correlationId": "4f39c9b2-8f64-482b-9d9c-0d69b86c713a"
}
```

### Standardized `reasonCode` Values
- `VALID`
- `UNAUTHENTICATED_OR_EXPIRED`
- `CSRF_TOKEN_MISSING`
- `CSRF_TOKEN_INVALID`
- `CSRF_TOKEN_MISMATCH`
- `DOUBLE_SUBMIT_COOKIE_MISSING`
- `DOUBLE_SUBMIT_MISMATCH`
- `DOUBLE_SUBMIT_SIGNATURE_INVALID`
- `ORIGIN_MISSING`
- `ORIGIN_NULL`
- `ORIGIN_UNTRUSTED`
- `REFERER_MISSING`
- `REFERER_UNTRUSTED`
- `FETCH_METADATA_CROSS_SITE`
- `FETCH_METADATA_MISSING`
- `CONTENT_TYPE_INVALID`
- `UNKNOWN_LAB_MECHANISM`
- `METHOD_NOT_ALLOWED`
- `UNAUTHORIZED_ACCOUNT_ACCESS`
- `INSUFFICIENT_ROLE`
- `INSUFFICIENT_FUNDS`
- `INVALID_TRANSFER_REQUEST`
- `NON_LOOPBACK_CLIENT`

---

## 5. REST API Contracts

### 5.1 Authentication & Cookie Policy (`/api/auth/**`)

| Method & Path | Auth / Chain | Request Body / Params | Success Response | Error / Rejection Behavior |
|---|---|---|---|---|
| `POST /api/auth/login` | Public (Chain 4) | `{ "username": "...", "password": "..." }` (CSRF exempt on login or with `/api/auth/csrf` token) | `200` `{ user, cookiePolicy }` + `Set-Cookie: JSESSIONID=...; HttpOnly; Path=/; SameSite=<mode>` | `401` `{ reasonCode: "INVALID_CREDENTIALS" }` |
| `POST /api/auth/register` | Public (Chain 4) | `{ "username": "...", "password": "..." }` | `201` `{ user, starterAccount }` | `400` validation / `409` duplicate username |
| `POST /api/auth/logout` | Authenticated (Chain 4) | CSRF header required | `200` `{ loggedOut: true }` + expired `Set-Cookie` | `401` if no session |
| `GET /api/auth/me` | Authenticated (Chain 4) | — | `200` `{ id, username, role }` | `401` JSON |
| `GET /api/auth/csrf` | Public (Chain 4) | — | `200` `{ token, headerName: "X-CSRF-TOKEN", parameterName: "_csrf" }` | — |
| `GET /api/auth/cookie-info` | Public (Chain 4) | — | `200` `{ cookieName: "JSESSIONID", configuredSameSite, httpOnly: true, secureFlagActive, path: "/", sessionActive, maxInactiveIntervalSeconds }` | — |

### 5.2 Banking Simulation (`/api/bank/**` — Chain 4 Production Layered Defense)

| Method & Path | Request | Response (`200`) | Security & Validation Rules |
|---|---|---|---|
| `GET /api/bank/accounts` | — | List of current user's `AccountDto` (`id`, `accountNumber`, `balance`, `currency`, `status`) | Ownership scoped strictly to `currentUser.id` |
| `GET /api/bank/accounts/directory` | — | List of `{ accountNumber, ownerUsername }` for transfer target selection | Never exposes other users' balances |
| `GET /api/bank/transactions` | `?limit=50` | Recent `TransactionDto` involving user's accounts | Ownership scoped |
| `POST /api/bank/transfers` | JSON `{ fromAccountNumber, toAccountNumber, amount, note }` | `{ transactionId, fromAccountNumber, toAccountNumber, amount, fromBalanceAfter, securityEventId }` | Requires `application/json`, valid Synchronizer CSRF token, Origin/Fetch-Metadata defense-in-depth, source account ownership, positive amount, non-self target, canonical ascending lock order |

### 5.3 Vulnerability Lab (`/api/lab/vulnerable/**` — Chain 1, `lab` profile + flag only)

| Method & Path | Accepted Content-Types / Params | Response (`200`) | Purpose |
|---|---|---|---|
| `POST /api/lab/vulnerable/transfer` | `application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain` (`fromAccountNumber`, `toAccountNumber`, `amount`), or `application/json` | `{ executed: true, mode: "VULNERABLE", fromBalanceAfter, transactionId, securityEventId }` | Intentionally missing CSRF/Origin/Fetch-Metadata checks; demonstrates HTML form, simple `fetch()`, and `SameSite=None` exploits |
| `GET /api/lab/vulnerable/transfer-get` | Query params `?fromAccountNumber=...&toAccountNumber=...&amount=...` | Same as above | Demonstrates unsafe state-changing `GET` and `SameSite=Lax` bypass |

### 5.4 Protection Lab (`/api/lab/protected/**` — Chains 2 & 3, `lab` profile only)

| Method & Path | Chain & Mechanism | Classification | Behavior |
|---|---|---|---|
| `GET /api/lab/protected/mechanisms` | Chain 3 | Catalog | Returns metadata for all 7 defenses (`classification`, `description`, `limitations`, `endpoint`) |
| `GET /api/lab/protected/double-submit-naive/token` | Chain 3 | `RESEARCH_COMPARISON_ONLY` | Issues non-HttpOnly cookie `XSRF-NAIVE-TOKEN` and returns `{ token, cookieName, headerName }` |
| `GET /api/lab/protected/double-submit-signed/token` | Chain 3 | `PRODUCTION_RECOMMENDED` | Issues session-bound HMAC token in `XSRF-SIGNED-TOKEN` cookie and returns `{ token, cookieName, headerName }` |
| `POST /api/lab/protected/synchronizer/transfer` | Chain 2 | `PRODUCTION_RECOMMENDED` | Spring Security native `HttpSessionCsrfTokenRepository` only |
| `POST /api/lab/protected/double-submit-naive/transfer` | Chain 3 | `RESEARCH_COMPARISON_ONLY` | Cookie value == header/form token equality only |
| `POST /api/lab/protected/double-submit-signed/transfer` | Chain 3 | `PRODUCTION_RECOMMENDED` | Cookie == submitted token + valid HMAC-SHA256 bound to server session binding ID |
| `POST /api/lab/protected/origin/transfer` | Chain 3 | `DEFENSE_IN_DEPTH` | Strict URI exact match of `Origin` against `trusted-origins`; rejects missing or `null` |
| `POST /api/lab/protected/referer/transfer` | Chain 3 | `RESEARCH_COMPARISON_ONLY` | Strict `Referer` origin match; rejects missing `Referer` unless `allowMissingReferer` research toggle is enabled |
| `POST /api/lab/protected/fetch-metadata/transfer` | Chain 3 | `DEFENSE_IN_DEPTH` | Requires `Sec-Fetch-Site: same-origin`; rejects `cross-site`/`same-site`; rejects missing header unless `fetchMetadataFallbackToOrigin` delegates to exact trusted `Origin` |

### 5.5 Attack Simulations, Inspector, Monitoring, Research, Tests & Admin (Chain 4)

- `POST /api/simulations` & `POST /api/simulations/{id}/evaluate` & `GET /api/simulations`
- `GET /api/inspector/events` & `GET /api/inspector/events/{id}`
- `GET /api/monitoring/summary` & `GET /api/monitoring/comparison`
- `GET /api/research/topics`
- `GET /api/tests/cases`, `GET /api/tests/runs`, `POST /api/tests/runs`, `GET /api/tests/export?format=markdown|json`
- `GET /api/admin/settings`, `PUT /api/admin/settings`, `POST /api/admin/reset-demo` (`ADMIN` role only)
