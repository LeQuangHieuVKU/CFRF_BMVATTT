# CSRF Security Lab

**A Web-Based Cross-Site Request Forgery (CSRF) Attack Simulation and Prevention Platform**  
*Course: Information Security and Safety (BMVATTT) — Security Research Lab & Portfolio Product*

> **SECURITY & SAFETY NOTICE:** This repository includes an intentionally vulnerable local laboratory chain (`/api/lab/vulnerable/**`) and an isolated local cross-site attacker server (`http://127.0.0.1:5174`) strictly for local educational demonstrations using fictional bank accounts. **Never expose Vulnerable Mode to any public or shared network and never target external websites.**

---

## Architecture Overview

| Component | Local Origin | Tech Stack (Verified) | Role |
|---|---|---|---|
| **Backend API** | `http://127.0.0.1:8080` | Java `21.0.10 LTS`, Spring Boot `4.1.3`, Spring Security `7.1.3`, Hibernate `7.4.15.Final`, Flyway `12.4.0` | 4 ordered disjoint `SecurityFilterChain` beans, ACID banking with canonical ascending lock order, 6 isolated server CSRF defenses, dynamic `SameSite` cookie issuance, zero-secret/zero-fingerprint `RequestRecordingFilter`. |
| **SOC Frontend** | `http://localhost:5173` | React `19.3.1`, TypeScript `~7.0.2`, Vite `8.3.8`, Tailwind CSS `4.3.5`, Recharts `3.11.1`, `@phosphor-icons/react` | 9-view bilingual (**English / Vietnamese `VI | EN`**) Security Operations interface (M01–M08 + Settings) with lazy route splitting; Vite proxies `/api` with `changeOrigin: false` to preserve authentic browser `Origin`, `Referer`, and `Sec-Fetch-*` headers. |
| **Isolated Attacker Site** | `http://127.0.0.1:5174` | Node.js `24.14.1` (`node:http` stdlib) | Distinct cross-site origin relative to `localhost:5173`; demonstrates HTML `<form>` POST, unsafe `GET`, CORS-safelisted simple `fetch()` POST, and preflighted JSON `fetch()`. Refuses non-localhost targets. |
| **Database** | `127.0.0.1:3306` (`csrf_lab`) | Local XAMPP MariaDB `10.4.32` (`lab` profile, `mariadb-java-client 3.5.11`) or MySQL `8.0+` (`mysql8` profile, `mysql-connector-j 26.10.0`) | Versioned Flyway schema (`V1__init_schema.sql`, `V2__seed_demo_data.sql`); zero synthetic rows in telemetry/test-run tables. |

---

## Implemented Modules (M01–M08)

1. **M01 — Authentication & Banking Simulation (`/banking`):** BCrypt session auth, JSON `401`/`403` REST error semantics (zero HTML login redirects), minimal registration, account dashboard, atomic transfers with canonical ascending `account.id` `PESSIMISTIC_WRITE` locking, ownership authorization, transaction ledger, safe-metadata Cookie Inspector, Production Layered Defense.
2. **M02 — Vulnerability Lab (`/api/lab/vulnerable/**`):** Dual-gated (`@Profile("lab")` + `app.lab.vulnerable-enabled=true`) + loopback-only guard; intentionally vulnerable form-encoded `POST` and unsafe state-changing `GET`.
3. **M03 — Attack Simulation (`/attack-lab`):** Scenario builder across HTML Form, Unsafe `GET`, Simple `fetch()`, and Preflighted JSON `fetch()` + optional `no-referrer` meta injection, launcher to `http://127.0.0.1:5174`, balance-delta evaluation (`EXPLOITED`/`BLOCKED`), and history.
4. **M04 — Protection Lab (`/protection-lab`):** Independent testing for all 7 OWASP mechanisms — Synchronizer Token, Naive Double Submit (*Research Comparison Only*), Signed HMAC Double Submit, browser-enforced `SameSite` Cookie (`Strict`/`Lax`/`None`), Origin Validation, Referer Validation, and Fetch Metadata (`Sec-Fetch-Site`).
5. **M05 — Request Inspector (`/inspector`):** Captures safe headers, boolean presence flags (`sessionCookiePresent`, `csrfCookiePresent`, `csrfTokenSubmitted`), decision trace, and `reasonCode` — **zero raw secrets and zero derived fingerprints persisted**.
6. **M06 — Security Monitoring & Comparison (`/monitoring`, `/comparison`):** Real-time counters, Recharts charts, and Vulnerable vs. Protected matrices backed strictly by recorded database events.
7. **M07 — Research & Knowledge Center (`/research`):** Interactive 7-step Guided Lab Walkthrough checklist (`localStorage`-persisted progress + direct lab links), curated OWASP CSRF Prevention Cheat Sheet & ASVS 5.0 reference, Research vs. Production matrix, CORS vs. CSRF taxonomy, and fail-closed missing-header rules.
8. **M08 — Test Management & Settings (`/tests`):** Formal `TC01`–`TC15` catalog, real `SecurityEvent` evidence linking, Printable HTML/PDF Security Evaluation Report (`@media print`) + Markdown/JSON export, Admin `SameSite` policy switcher, research toggles, and Demo Balance Reset.

---

## Prerequisites & Local Setup

- **Java 21 LTS** (verified `21.0.10`)
- **Node.js 20.19+ / 22.12+ / 24+** (verified `24.14.1`)
- **MariaDB 10.4+ (XAMPP) or MySQL 8.0 / 8.4** running on `127.0.0.1:3306`

### 1. Create Database & Configure Environment
Create the `csrf_lab` schema in MariaDB or MySQL:
```sql
CREATE DATABASE IF NOT EXISTS csrf_lab CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
Copy `.env.example` to `.env` (git-ignored) and set `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, and `APP_HMAC_SECRET`.

### 2. Run the 3 Local Services (3 Terminals)

**Terminal 1 — Spring Boot Backend (`127.0.0.1:8080`):**
```powershell
cd backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=lab"
# For MySQL 8 instead of local MariaDB, use:
# .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=lab,mysql8"
```

**Terminal 2 — React SOC Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm install
npm run dev
```

**Terminal 3 — Isolated Cross-Site Attacker Site (`http://127.0.0.1:5174`):**
```powershell
cd attacker-site
node server.mjs
```

Open `http://localhost:5173` in Chrome or Edge.

---

## Seeded Demo Accounts (Fictional Lab Data Only)

| Username | Password | Role | Seeded Accounts & Initial Balances |
|---|---|---|---|
| `alice` | `Password123!` | `USER` | `ACC-ALICE-001` (`$10,000.00`), `ACC-ALICE-002` (`$2,500.00`) |
| `bob` | `Password123!` | `USER` | `ACC-BOB-001` (`$5,000.00`) |
| `mallory` | `Password123!` | `USER` | `ACC-MALLORY-001` (`$1,000.00`) |
| `admin` | `AdminPass123!` | `ADMIN` | `ACC-ADMIN-001` (`$25,000.00`) — access to `/api/admin/**` |

---

## Verification & Testing Commands

**Backend Automated Test Suite (23 tests across 10 test classes covering TC01–TC06, TC08–TC15, ST01, ST02):**
```powershell
cd backend
.\mvnw.cmd test
```

**Frontend TypeScript Check, Production Build & Lint:**
```powershell
cd frontend
npm run build
npm run lint
```

**Postman API Verification Suite:**
Import `postman/csrf-security-lab.postman_collection.json` and `postman/local.postman_environment.json` into Postman and run the collection sequentially against the live local stack.

---

## Documentation Suite (`docs/`)

- [01-proposal-and-srs.md](docs/01-proposal-and-srs.md) — Project Charter, Scope, Stakeholders, FR-01–FR-22, NFR-01–NFR-08, Use Cases
- [02-research-and-theory.md](docs/02-research-and-theory.md) — CSRF Theory, Fetch/Form/CORS Analysis, OWASP Cheat Sheet & 7-Defense Comparison
- [03-system-design.md](docs/03-system-design.md) — Architecture, 4-Chain `SecurityFilterChain` Topology, UML Sequence/Activity/Class Diagrams, Zero-Secret Logging Policy
- [04-database-and-api.md](docs/04-database-and-api.md) — ERD, Normalized Schema, Standardized `reasonCode` Enum, Full REST API Contracts
- [05-threat-model.md](docs/05-threat-model.md) — DFD, Trust Boundaries, STRIDE Matrix, Lab Isolation Controls
- [06-ui-ux-design.md](docs/06-ui-ux-design.md) — SOC Design Tokens, Wireframes, Navigation, Accessibility Standards
- [07-testing-and-evaluation.md](docs/07-testing-and-evaluation.md) — Verified TC01–TC15 & ST01–ST02 Results, Live Chromium `158.0.4370.33` Evidence, DevTools Runbook
- [08-project-management.md](docs/08-project-management.md) — Milestones, Backlog, Acceptance Criteria, Risk Register
