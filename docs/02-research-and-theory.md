# 02. Cybersecurity Research and Theoretical Foundation

**Primary Reference:** OWASP Cross-Site Request Forgery Prevention Cheat Sheet  
**Supporting Standards:** OWASP ASVS 5.0, OWASP Top 10 (A01:2021 / A01:2025 Broken Access Control — CWE-352), Spring Security 7 Reference Documentation, PortSwigger Web Security Academy (CSRF & SameSite)

---

## 1. Fundamentals of Cross-Site Request Forgery (CSRF)

Cross-Site Request Forgery (CWE-352) is a confused-deputy vulnerability in which a malicious third-party website induces an authenticated victim's web browser to issue an unintended HTTP request to a vulnerable target application. Because browsers automatically include ambient credentials — primarily session cookies (`JSESSIONID`) — with cross-site requests according to cookie scoping rules, the target server cannot distinguish a forged cross-site request from an intentional user action unless explicit anti-CSRF controls are enforced.

### Why Cookie-Only Authentication Is Vulnerable
1. **Ambient Authority:** Session cookies identify *who* owns the browser session, not *which origin* initiated the HTTP request.
2. **State Mutation Without Response Access:** An attacker does **not** need to read the HTTP response for a CSRF attack to succeed. Executing a forged funds transfer, password change, or privilege update damages integrity on the server even if the Same-Origin Policy (SOP) blocks the attacker's JavaScript from reading the server's reply.

---

## 2. Browser Attack Vectors & Why CORS Is Not a General CSRF Defense

Understanding browser request classification is essential when designing CSRF defenses:

| Attack Vector | Content-Type / Headers | Triggers CORS Preflight? | Reaches Vulnerable Server? | Attacker Reads Response? |
|---|---|---|---|---|
| **HTML `<form>` Auto-Submit (`POST`)** | `application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain` | **No** (native HTML navigation) | **Yes** (cookies attached per `SameSite`) | **No** (navigates top-level tab or hidden frame) |
| **Top-Level Navigation / `<img>` (`GET`)** | None (`GET` query params) | **No** | **Yes** (`SameSite=Lax` STILL attaches cookies on top-level `GET`!) | **No** |
| **Simple `fetch()` (`POST`, `credentials: 'include'`)** | `application/x-www-form-urlencoded` or `text/plain`, no custom headers | **No** (CORS-safelisted simple request) | **Yes** — transfer executes on server! | **No** — browser throws CORS read error / opaque response |
| **Preflighted `fetch()` (`POST`, `credentials: 'include'`)** | `application/json` or custom header (e.g., `X-CSRF-TOKEN`) | **Yes** (`OPTIONS` preflight) | **Blocked** by browser unless server CORS explicitly allows attacker origin | **No** |

### Key Research Takeaway: CORS != CSRF Protection
Cross-Origin Resource Sharing (CORS) controls **which cross-origin callers may read responses** and **which non-simple requests pass preflight**. CORS **does not stop simple HTML `<form>` submissions or CORS-safelisted simple `fetch()` requests** from reaching a backend endpoint. Relying solely on "our frontend sends JSON" fails whenever a backend accepts loose form/text bindings or omits strict `Content-Type` enforcement.

---

## 3. OWASP CSRF Prevention Cheat Sheet & ASVS Alignment

Under **OWASP ASVS 5.0** and **OWASP Top 10 (A01 Broken Access Control)**, state-changing operations must satisfy two invariants:
1. **Safe HTTP Methods:** `GET`, `HEAD`, and `OPTIONS` must never mutate application state.
2. **Unforgeable Request Origin / Intent Verification:** State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) using cookie authentication must verify cryptographic anti-CSRF tokens (Synchronizer Token or Signed Session-Bound Double Submit Cookie), reinforced with `SameSite` cookie attributes, `Sec-Fetch-Site` Fetch Metadata, and `Origin` validation as defense in depth.

---

## 4. Deep Evaluation of the 7 CSRF Defense Mechanisms

| # | Mechanism | Classification | How It Works | Strengths | Known Limitations & Bypass Conditions |
|---|---|---|---|---|---|
| **1** | **Synchronizer Token Pattern** | `PRODUCTION_RECOMMENDED` | Server generates a CSPRNG token bound to `HttpSession` (Spring Security masks tokens per request via `XorCsrfTokenRequestAttributeHandler` or raw attribute handler for BREACH protection). Client echoes token via `X-CSRF-TOKEN` header or `_csrf` field. | Cryptographically strong; immune to cookie injection; stateful server validation; works independently of browser headers. | Requires server-side session state; bypassed if application has XSS (SOP allows script to read token). |
| **2** | **Naive Double Submit Cookie** | `RESEARCH_COMPARISON_ONLY` | Server sets a random token in a readable cookie (`XSRF-NAIVE-TOKEN`) and checks `cookieValue == headerOrParamValue` without server session state or signature. | Stateless; simple to implement. | **OWASP explicitly discourages for new apps:** vulnerable to **cookie fixation/injection** via compromised sibling subdomains or MitM over HTTP, because any matching attacker-planted pair passes equality. |
| **3** | **Signed Double Submit Cookie (HMAC)** | `PRODUCTION_RECOMMENDED` | Token is `nonce + "." + HMAC_SHA256(serverSecret, sessionBindingId + ":" + nonce)`. Server checks cookie == submitted token **and** verifies the HMAC signature against the authenticated session's binding attribute using constant-time comparison. | Prevents cookie-injection forgery by an attacker without the server secret; binds token cryptographically to the active user session; preserves stateless verification of the token payload. | Requires secure management of `APP_HMAC_SECRET`; still bypassed by same-origin XSS. |
| **4** | **SameSite Cookie (`Strict` / `Lax` / `None`)** | `DEFENSE_IN_DEPTH` | Browser-enforced `Set-Cookie` attribute controlling whether cookies are sent on cross-site requests (`127.0.0.1` -> `localhost`). | Zero application request-parsing overhead; `Strict` blocks all cross-site cookie attachment; `Lax` blocks cross-site `POST` forms/fetch. | **Not a standalone replacement:** `SameSite=Lax` sends cookies on cross-site top-level `GET` navigations; `SameSite=None` requires `Secure` and offers zero CSRF defense; same-site subdomain attacks bypass `SameSite`; `localhost:5173` vs `localhost:5174` (port-only differences) are **same-site**! |
| **5** | **Origin Validation** | `DEFENSE_IN_DEPTH` | Server parses `Origin` header as a strict URI and verifies exact equality of `scheme + host + effectivePort` against `app.security.trusted-origins`. | Simple stateless check; blocks cross-origin `<form>` and `fetch()` attacks when browser includes `Origin`. | `Origin: null` appears in sandboxed iframes, `data:` URLs, and redirects; older clients or stripped requests may omit `Origin`. **Missing or `null` `Origin` must be rejected (fail closed), never trusted.** |
| **6** | **Referer Validation** | `RESEARCH_COMPARISON_ONLY` (Legacy Fallback Only) | Server parses `Referer` URL and checks its origin against trusted allowlist. | Works in legacy browsers lacking `Origin` or `Sec-Fetch-Site`. | Fragile: privacy proxies and `<meta name="referrer" content="no-referrer">` strip `Referer`. Treating missing `Referer` as valid (`allowMissingReferer=true`, our explicit `RESEARCH_ANTI_PATTERN` demo toggle) enables trivial bypass. Default policy must fail closed (`403`). |
| **7** | **Fetch Metadata (`Sec-Fetch-Site`)** | `DEFENSE_IN_DEPTH` | Modern browsers automatically attach forbidden header `Sec-Fetch-Site` (`same-origin`, `same-site`, `cross-site`, `none`). Server rejects `cross-site` (and cross-subdomain `same-site`) state mutations. | Cannot be spoofed by client JavaScript (forbidden header); clearly distinguishes `same-origin` from `cross-site` and `same-site`. | Not sent by legacy browsers or non-browser tools (`curl`/Postman). **Missing `Sec-Fetch-Site` must never auto-allow:** must either fail closed or fall back strictly to exact `Origin` + CSRF token verification. |

---

## 5. Research Demonstration vs. Recommended Production Architecture

In this laboratory:
- **Research Isolation (M04):** Each mechanism can be exercised **individually** on `/api/lab/protected/{mechanism}/transfer` (and `SameSite` via login `Set-Cookie` against `/api/lab/vulnerable/**`) so students observe exact header mechanics, failure modes, and bypasses (e.g., Naive Double Submit injection, `SameSite=Lax` + unsafe `GET`, `no-referrer` anti-pattern).
- **Production Recommended Baseline (M01 `/api/bank/**`):** Combines **Synchronizer Token Pattern + `SameSite=Lax` + `Sec-Fetch-Site` / exact `Origin` defense-in-depth + strict `Content-Type: application/json` + server-side account ownership authorization**. No single control is treated as sufficient alone.
