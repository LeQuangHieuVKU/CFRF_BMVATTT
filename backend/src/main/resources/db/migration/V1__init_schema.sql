-- CSRF Security Lab Schema (Portable across MariaDB 10.4+, MySQL 8.0+, and H2 MySQL Mode)

CREATE TABLE users (
    id BIGINT NOT NULL AUTO_INCREMENT,
    username VARCHAR(64) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    role VARCHAR(16) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uk_users_username UNIQUE (username)
);

CREATE TABLE accounts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    account_number VARCHAR(32) NOT NULL,
    balance DECIMAL(15, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uk_accounts_number UNIQUE (account_number),
    CONSTRAINT fk_accounts_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT chk_accounts_balance_non_negative CHECK (balance >= 0)
);

CREATE INDEX idx_accounts_user_id ON accounts (user_id);

CREATE TABLE security_events (
    id BIGINT NOT NULL AUTO_INCREMENT,
    correlation_id VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    http_method VARCHAR(16) NOT NULL,
    request_path VARCHAR(255) NOT NULL,
    chain_name VARCHAR(64) NOT NULL,
    protection_mode VARCHAR(48) NOT NULL,
    origin_header VARCHAR(255) NULL,
    referer_header VARCHAR(512) NULL,
    sec_fetch_site VARCHAR(32) NULL,
    sec_fetch_mode VARCHAR(32) NULL,
    sec_fetch_dest VARCHAR(32) NULL,
    content_type VARCHAR(128) NULL,
    session_cookie_present BOOLEAN NOT NULL DEFAULT FALSE,
    authenticated_principal_present BOOLEAN NOT NULL DEFAULT FALSE,
    csrf_cookie_present BOOLEAN NOT NULL DEFAULT FALSE,
    csrf_token_submitted BOOLEAN NOT NULL DEFAULT FALSE,
    csrf_token_transport VARCHAR(24) NOT NULL DEFAULT 'NONE',
    configured_samesite_mode VARCHAR(16) NOT NULL DEFAULT 'LAX',
    http_status INT NOT NULL,
    decision VARCHAR(16) NOT NULL,
    reason_code VARCHAR(64) NOT NULL,
    latency_ms BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    CONSTRAINT uk_security_events_correlation UNIQUE (correlation_id)
);

CREATE INDEX idx_sec_events_occurred ON security_events (occurred_at);
CREATE INDEX idx_sec_events_mode_decision ON security_events (protection_mode, decision);
CREATE INDEX idx_sec_events_reason ON security_events (reason_code);

CREATE TABLE transactions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    from_account_id BIGINT NOT NULL,
    to_account_id BIGINT NOT NULL,
    security_event_id BIGINT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    status VARCHAR(16) NOT NULL,
    initiated_via VARCHAR(48) NOT NULL,
    note VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_tx_from_account FOREIGN KEY (from_account_id) REFERENCES accounts (id),
    CONSTRAINT fk_tx_to_account FOREIGN KEY (to_account_id) REFERENCES accounts (id),
    CONSTRAINT fk_tx_security_event FOREIGN KEY (security_event_id) REFERENCES security_events (id),
    CONSTRAINT chk_tx_amount_positive CHECK (amount > 0)
);

CREATE INDEX idx_tx_from ON transactions (from_account_id);
CREATE INDEX idx_tx_to ON transactions (to_account_id);
CREATE INDEX idx_tx_created ON transactions (created_at);

CREATE TABLE attack_simulations (
    id BIGINT NOT NULL AUTO_INCREMENT,
    initiated_by_user_id BIGINT NOT NULL,
    victim_account_id BIGINT NOT NULL,
    target_account_id BIGINT NOT NULL,
    security_event_id BIGINT NULL,
    transaction_id BIGINT NULL,
    attack_vector VARCHAR(32) NOT NULL,
    target_mode VARCHAR(48) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    victim_balance_before DECIMAL(15, 2) NOT NULL,
    victim_balance_after DECIMAL(15, 2) NULL,
    verdict VARCHAR(16) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_sim_user FOREIGN KEY (initiated_by_user_id) REFERENCES users (id),
    CONSTRAINT fk_sim_victim_acc FOREIGN KEY (victim_account_id) REFERENCES accounts (id),
    CONSTRAINT fk_sim_target_acc FOREIGN KEY (target_account_id) REFERENCES accounts (id),
    CONSTRAINT fk_sim_sec_event FOREIGN KEY (security_event_id) REFERENCES security_events (id),
    CONSTRAINT fk_sim_tx FOREIGN KEY (transaction_id) REFERENCES transactions (id)
);

CREATE INDEX idx_sim_created ON attack_simulations (created_at);

CREATE TABLE security_test_cases (
    test_id VARCHAR(16) NOT NULL,
    category VARCHAR(48) NOT NULL,
    title VARCHAR(160) NOT NULL,
    objective TEXT NOT NULL,
    expected_http_status INT NOT NULL,
    expected_decision VARCHAR(16) NOT NULL,
    PRIMARY KEY (test_id)
);

CREATE TABLE security_test_runs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    test_id VARCHAR(16) NOT NULL,
    security_event_id BIGINT NULL,
    actual_http_status INT NOT NULL,
    status VARCHAR(16) NOT NULL,
    browser_environment VARCHAR(128) NULL,
    evidence_notes TEXT NULL,
    executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_test_run_case FOREIGN KEY (test_id) REFERENCES security_test_cases (test_id),
    CONSTRAINT fk_test_run_event FOREIGN KEY (security_event_id) REFERENCES security_events (id)
);

CREATE INDEX idx_test_runs_test_id ON security_test_runs (test_id);
