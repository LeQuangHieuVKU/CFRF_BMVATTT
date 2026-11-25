-- Seeded fictional users, demo bank accounts, and TC01-TC15 test case catalog.
-- Note: Zero rows are seeded into security_events, attack_simulations, or security_test_runs.

INSERT INTO users (id, username, password_hash, role, enabled) VALUES
    (1, 'alice', '$2a$10$zqMrU7ajTNDUFrkXYI2qIuLiiIVdT8l2XaXmAK3yIGyvzn3OPMFTq', 'USER', TRUE),
    (2, 'bob', '$2a$10$zqMrU7ajTNDUFrkXYI2qIuLiiIVdT8l2XaXmAK3yIGyvzn3OPMFTq', 'USER', TRUE),
    (3, 'mallory', '$2a$10$zqMrU7ajTNDUFrkXYI2qIuLiiIVdT8l2XaXmAK3yIGyvzn3OPMFTq', 'USER', TRUE),
    (4, 'admin', '$2a$10$1qDKkKzvFA8YeOFU7ON02eJWXHEdYuVwaeZjM3XAO61MI13KqeTeS', 'ADMIN', TRUE);

INSERT INTO accounts (id, user_id, account_number, balance, currency, status) VALUES
    (1, 1, 'ACC-ALICE-001', 10000.00, 'USD', 'ACTIVE'),
    (2, 1, 'ACC-ALICE-002', 2500.00, 'USD', 'ACTIVE'),
    (3, 2, 'ACC-BOB-001', 5000.00, 'USD', 'ACTIVE'),
    (4, 3, 'ACC-MALLORY-001', 1000.00, 'USD', 'ACTIVE'),
    (5, 4, 'ACC-ADMIN-001', 25000.00, 'USD', 'ACTIVE');

INSERT INTO security_test_cases (test_id, category, title, objective, expected_http_status, expected_decision) VALUES
    ('TC01', 'SYNCHRONIZER_TOKEN', 'Valid Request with Synchronizer CSRF Token', 'Verify authenticated transfer with valid session-bound CSRF token succeeds.', 200, 'ALLOWED'),
    ('TC02', 'SYNCHRONIZER_TOKEN', 'Request Missing CSRF Token', 'Verify Synchronizer Token endpoint rejects transfer omitting CSRF token.', 403, 'REJECTED'),
    ('TC03', 'SYNCHRONIZER_TOKEN', 'Request with Invalid CSRF Token', 'Verify Synchronizer Token endpoint rejects malformed or forged CSRF token.', 403, 'REJECTED'),
    ('TC04', 'SYNCHRONIZER_TOKEN', 'Request with Mismatched Cross-Session Token', 'Verify CSRF token issued to Session B is rejected when replayed under Session A.', 403, 'REJECTED'),
    ('TC05', 'SESSION_AUTH', 'Expired or Logged-Out Session REST Behavior', 'Verify expired or invalidated sessions return JSON 401 without HTML 302 redirects.', 401, 'REJECTED'),
    ('TC06', 'ORIGIN_VALIDATION', 'Exact Origin Matching, Origin: null, and Missing Origin', 'Verify trusted browser Origin passes while untrusted, spoofed, null, and missing Origin fail closed.', 403, 'REJECTED'),
    ('TC07', 'SAMESITE_COOKIE', 'Browser-Enforced SameSite Strict, Lax, and None Matrix', 'Verify Chrome cookie attachment across cross-site POST and top-level GET under Strict/Lax/None.', 401, 'REJECTED'),
    ('TC08', 'HTTP_METHOD_SAFETY', 'GET State-Changing Attempt (Vulnerable vs. Protected)', 'Verify unsafe GET executes in Vulnerable GET route and returns 405 on Protected Banking route.', 405, 'REJECTED'),
    ('TC09', 'AUTHORIZATION', 'Account Ownership (IDOR) and Admin Role Policy', 'Verify authenticated user cannot debit another user account or access /api/admin/** even with valid CSRF token.', 403, 'REJECTED'),
    ('TC10', 'PRODUCTION_LAYERED', 'End-to-End Production Banking Flow and Cross-Site Block', 'Verify legitimate JSON transfer succeeds while cross-site Form, Simple fetch, and Preflight fetch fail.', 200, 'ALLOWED'),
    ('TC11', 'DOUBLE_SUBMIT_NAIVE', 'Naive Double Submit Cookie Research Comparison', 'Verify matching cookie/header passes and demonstrate cookie-fixation bypass without session binding.', 403, 'REJECTED'),
    ('TC12', 'DOUBLE_SUBMIT_SIGNED', 'Signed Session-Bound Double Submit Cookie (HMAC)', 'Verify valid HMAC session-bound token passes while forged or cross-session tokens are rejected.', 403, 'REJECTED'),
    ('TC13', 'REFERER_VALIDATION', 'Referer Validation and Missing-Referer Policy', 'Verify trusted Referer passes, cross-site and missing Referer fail closed by default, and anti-pattern toggle is isolated.', 403, 'REJECTED'),
    ('TC14', 'FETCH_METADATA', 'Sec-Fetch-Site Enforcement and Fallback Policy', 'Verify same-origin passes, cross-site/same-site fail, and missing header fails closed or delegates strictly to exact Origin.', 403, 'REJECTED'),
    ('TC15', 'TRANSACTION_ACID', 'Transaction Validation and Canonical Lock Ordering', 'Verify validation errors, non-negative balances, and zero deadlocks under opposite-direction concurrent transfers.', 200, 'ALLOWED');
