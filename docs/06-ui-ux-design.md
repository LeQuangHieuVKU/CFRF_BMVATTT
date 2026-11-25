# 06. UI/UX Design Specification

**Design Method (`frontend-design` Two-Pass Plan):**  
- **Design Read:** Security Operations Center (SOC) & Cybersecurity Research Workbench for technical evaluators and students, with a disciplined high-contrast graphite/slate aesthetic, leaning toward Tailwind CSS v4 + `@phosphor-icons/react` + Recharts.
- **Anti-Default Audit:** Explicitly avoids AI-purple gradients, warm-beige editorial clichés, stacked ALL-CAPS eyebrow labels on every section, emojis in UI text, fake `<div>` mockups, and decorative animations. Uses one locked color palette, one icon family (`@phosphor-icons/react`), monospace strictly for HTTP/financial telemetry, and complete loading/empty/error/success states.

---

## 1. Design Token System

| Token Role | Dark Workspace (Default SOC) | Light Workspace (High-Contrast Toggle) | Usage |
|---|---|---|---|
| **Canvas (`--bg-canvas`)** | `#0b0f14` | `#f6f8fa` | Page background |
| **Surface (`--bg-surface`)** | `#121820` | `#ffffff` | Cards, panels, tables, navigation rail |
| **Elevated (`--bg-elevated`)** | `#18212c` | `#eef2f6` | Table headers, code/HTTP inspector blocks |
| **Border (`--border-subtle`)** | `#25303d` | `#d0d7de` | Hairline 1px structural dividers |
| **Text Primary (`--text-primary`)** | `#e6edf3` | `#1b232c` | Headings, primary copy, tabular figures |
| **Text Muted (`--text-muted`)** | `#8b9bb0` | `#57606a` | Field labels, helper descriptions, metadata |
| **Primary Accent (`--accent`)** | `#3b82f6` (Cobalt Steel) | `#2563eb` | Primary CTAs, active nav indicator, focus ring |
| **Semantic: Allowed / Production** | `#22c55e` (bg `#0f291e` / text `#4ade80`) | `#16a34a` | `ALLOWED`, `PRODUCTION_RECOMMENDED`, `PASS` |
| **Semantic: Defense in Depth / Warn** | `#eab308` (bg `#2b2109` / text `#facc15`) | `#ca8a04` | `DEFENSE_IN_DEPTH`, `SameSite` notes |
| **Semantic: Rejected / Vulnerable** | `#ef4444` (bg `#2d1115` / text `#f87171`) | `#dc2626` | `REJECTED`, `EXPLOITED`, `VULNERABLE`, `FAIL` |
| **Semantic: Research Only** | `#64748b` (bg `#1e293b` / text `#cbd5e1`) | `#475569` | `RESEARCH_COMPARISON_ONLY`, `RESEARCH_ANTI_PATTERN` |

### Typography & Corner Radius Lock
- **UI Sans:** `'IBM Plex Sans', system-ui, -apple-system, sans-serif`
- **Telemetry Mono:** `'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace` (with `tabular-nums` for balances, HTTP codes, and latencies)
- **Corner Radius Lock:** `6px` (`rounded-md`) for inputs/buttons/badges, `8px` (`rounded-lg`) for panels/tables — consistent across the entire app.
- **Iconography:** `@phosphor-icons/react` exclusively, `size={18}` nav / `size={16}` inline, `weight="regular"`.

---

## 2. Navigation Structure (9 Core Views)

1. **Overview** (`/`) — Active security posture, chain status summary, authentic telemetry snapshot.
2. **Banking Simulation** (`/banking`) — Login/Register, account cards, Production Layered Transfer form, transaction ledger, Cookie Attribute Inspector.
3. **Attack Lab** (`/attack-lab`) — Scenario configurator, live HTML Form / Unsafe GET / Simple `fetch()` / Preflighted `fetch()` payload preview, `127.0.0.1:5174` launcher, balance-delta evaluator & history.
4. **Protection Lab** (`/protection-lab`) — 6 server-validated defenses + browser-enforced `SameSite` policy card with interactive valid/invalid/missing-token runner.
5. **Request Inspector** (`/inspector`) — Filterable live request log + split header/presence-flag/decision-trace forensic drawer.
6. **Security Monitoring** (`/monitoring`) — Real DB KPI counters and Recharts rejection-reason / mode distribution charts.
7. **Security Comparison** (`/comparison`) — Vulnerable vs. Protected side-by-side matrix and comparison chart from recorded runs.
8. **Research Center** (`/research`) — Interactive Guided Lab Walkthrough Checklist (7 steps with progress bar and `localStorage` persistence), OWASP Cheat Sheet & ASVS synthesis, CORS ≠ CSRF proof, Research vs. Production table.
9. **Tests & Settings** (`/tests`) — TC01–TC15 tracker, real `SecurityEvent` evidence linker, Printable HTML/PDF Evaluation Report (`@media print` layout built from live DB telemetry) + Markdown/JSON export, Admin `SameSite` & research toggle settings, Demo balance reset.

### Bundle Performance, Bilingual UI (EN / VI) & Route Code Splitting
- **Bilingual Support (English & Vietnamese):** Zero-dependency `LanguageContext` (`frontend/src/context/LanguageContext.tsx`, `useI18n.ts`) with a persistent **`VI | EN`** header toggle (`localStorage` key `csrf_lab_lang_v1`, synced to `<html lang>`). Translates all 9 SOC views, the Printable HTML/PDF Report (`printableReport.ts`), and the isolated cross-site attacker harness (`127.0.0.1:5174/?lang=vi|en`).
- All 9 views are lazy-loaded via `React.lazy` wrapped in `<Suspense fallback={<SkeletonCards count={3} />}>` in `frontend/src/App.tsx`.
- Vite Rolldown chunk grouping (`frontend/vite.config.ts`) separates `react-vendor`, `recharts-vendor`, and `icons-vendor`, keeping every emitted chunk strictly below `500 kB`.

---

## 3. Structural Wireframe (SOC Shell + Core Views)

```text
+----------------------------------------------------------------------------------+
| [Shield] CSRF Security Lab   | Mode: LAB (127.0.0.1) | SameSite: LAX | User: alice |
| [WARN BANNER when Vulnerable Chain Active: Loopback Isolated Lab Only]            |
+------------------+---------------------------------------------------------------+
| Overview         |  PAGE HEADER (Title + 1-line functional description)          |
| Banking          |  +-------------------------+  +----------------------------+  |
| Attack Lab       |  | Left: Config / Action   |  | Right: Live Evidence /     |  |
| Protection Lab   |  | Form (inputs, labels    |  | Output Panel (HTTP status, |  |
| Request Inspector|  | above fields, inline    |  | headers, presence flags,   |  |
| Monitoring       |  | validation errors)      |  | balance before/after)      |  |
| Comparison       |  +-------------------------+  +----------------------------+  |
| Research         |  +---------------------------------------------------------+  |
| Tests & Settings |  | Bottom: Recorded Ledger / History Table (real DB rows)  |  |
+------------------+---------------------------------------------------------------+
```

---

## 4. Mandatory Interactive States & Accessibility
- **Loading:** Skeleton rows/cards matching exact layout geometry (no generic full-screen spinners).
- **Empty State:** Explicit functional guidance (e.g., *"No security events recorded yet. Execute a transfer in Banking or trigger a run in Attack Lab to populate real telemetry."*).
- **Error State:** Inline field errors below inputs + structured alert box showing HTTP status and backend `reasonCode`.
- **Responsive Breakpoints:** Collapsible sidebar drawer `< 1024px`, 2-column split grids collapse cleanly to 1 column `< 768px` (`grid-cols-1 md:grid-cols-2`).
- **Accessibility:** Semantic landmarks (`<aside>`, `<header>`, `<main>`, `<nav>`), explicit `<label htmlFor>` on every control, visible `:focus-visible` outline, WCAG AA contrast across both dark and light modes.
