-- =====================================================================
--  Lost and Found Intelligence System
--  File 01: Schema (DDL)  -  MySQL 8.0.16+
--  All tables are in 3NF / BCNF. See docs/DB_DESIGN.md for the
--  normalization walkthrough.
-- =====================================================================

-- Running this file resets the whole database (clean start for the demo).
DROP DATABASE IF EXISTS lost_found;
CREATE DATABASE lost_found
    CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE lost_found;

-- ---------------------------------------------------------------------
-- 1. DEPARTMENTS  (a user belongs to one department)
-- ---------------------------------------------------------------------
CREATE TABLE departments (
    department_id   INT          AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100) NOT NULL UNIQUE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 2. USERS  (students, staff and admins who report / claim items)
-- ---------------------------------------------------------------------
CREATE TABLE users (
    user_id         INT          AUTO_INCREMENT PRIMARY KEY,
    full_name       VARCHAR(100) NOT NULL,
    email           VARCHAR(120) NOT NULL UNIQUE,
    phone           VARCHAR(15),
    -- bcrypt hash ($2a$/$2b$, 60 chars) produced by the API layer.
    -- The CHECK makes it impossible to store a plain-text password.
    password_hash   CHAR(60)     NOT NULL,
    role            ENUM('STUDENT', 'STAFF', 'ADMIN') NOT NULL DEFAULT 'STUDENT',
    department_id   INT,
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_dept FOREIGN KEY (department_id)
        REFERENCES departments(department_id) ON DELETE SET NULL,
    CONSTRAINT chk_email_format CHECK (email REGEXP '^[^@ ]+@[^@ ]+\\.[^@ ]+$'),
    CONSTRAINT chk_phone_digits CHECK (phone IS NULL OR phone REGEXP '^[0-9+]{10,15}$'),
    CONSTRAINT chk_password_is_hash CHECK (password_hash REGEXP '^\\$2[aby]\\$[0-9]{2}\\$.{53}$')
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 3. CATEGORIES  (self-referencing hierarchy: Electronics > Mobile Phones)
-- ---------------------------------------------------------------------
CREATE TABLE categories (
    category_id     INT          AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(50)  NOT NULL UNIQUE,
    parent_id       INT,
    CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id)
        REFERENCES categories(category_id) ON DELETE SET NULL
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 4. LOCATIONS  (places on campus; some are official collection points)
-- ---------------------------------------------------------------------
CREATE TABLE locations (
    location_id          INT         AUTO_INCREMENT PRIMARY KEY,
    building             VARCHAR(60) NOT NULL,
    area                 VARCHAR(60) NOT NULL,
    floor_no             SMALLINT,
    is_collection_point  BOOLEAN     NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_location UNIQUE (building, area),
    CONSTRAINT chk_floor CHECK (floor_no BETWEEN -2 AND 20)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 5. ITEMS  (physical description of the object that was lost / found)
--    The FULLTEXT index is used for keyword search, so we can compare
--    it with semantic (vector) search in ChromaDB.
-- ---------------------------------------------------------------------
CREATE TABLE items (
    item_id            INT          AUTO_INCREMENT PRIMARY KEY,
    category_id        INT          NOT NULL,
    title              VARCHAR(100) NOT NULL,
    description        TEXT         NOT NULL,
    color              VARCHAR(30),
    brand              VARCHAR(50),
    identifying_marks  TEXT,
    CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES categories(category_id),
    CONSTRAINT chk_description_len CHECK (CHAR_LENGTH(description) >= 10),
    FULLTEXT INDEX ft_items (title, description, color, brand)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 6. REPORTS  (a LOST or FOUND report about exactly one item)
-- ---------------------------------------------------------------------
CREATE TABLE reports (
    report_id            INT           AUTO_INCREMENT PRIMARY KEY,
    item_id              INT           NOT NULL UNIQUE,
    reporter_id          INT           NOT NULL,
    report_type          ENUM('LOST', 'FOUND') NOT NULL,
    location_id          INT           NOT NULL,
    event_date           DATE          NOT NULL,
    status               ENUM('OPEN', 'MATCHED', 'CLAIMED', 'CLOSED', 'EXPIRED') NOT NULL DEFAULT 'OPEN',
    reward_amount        DECIMAL(8,2)  NOT NULL DEFAULT 0,
    held_at_location_id  INT,
    reported_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_reports_item     FOREIGN KEY (item_id)     REFERENCES items(item_id) ON DELETE CASCADE,
    CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users(user_id),
    CONSTRAINT fk_reports_location FOREIGN KEY (location_id) REFERENCES locations(location_id),
    CONSTRAINT fk_reports_held_at  FOREIGN KEY (held_at_location_id) REFERENCES locations(location_id),
    CONSTRAINT chk_reward_positive CHECK (reward_amount >= 0),
    -- only FOUND items are physically held somewhere; only LOST items carry a reward
    CONSTRAINT chk_held_only_found  CHECK (report_type = 'FOUND' OR held_at_location_id IS NULL),
    CONSTRAINT chk_reward_only_lost CHECK (report_type = 'LOST'  OR reward_amount = 0)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 7. TAGS + ITEM_TAGS  (many-to-many keywords on items)
-- ---------------------------------------------------------------------
CREATE TABLE tags (
    tag_id   INT         AUTO_INCREMENT PRIMARY KEY,
    name     VARCHAR(30) NOT NULL UNIQUE
) ENGINE = InnoDB;

CREATE TABLE item_tags (
    item_id  INT NOT NULL,
    tag_id   INT NOT NULL,
    PRIMARY KEY (item_id, tag_id),
    CONSTRAINT fk_it_item FOREIGN KEY (item_id) REFERENCES items(item_id) ON DELETE CASCADE,
    CONSTRAINT fk_it_tag  FOREIGN KEY (tag_id)  REFERENCES tags(tag_id)   ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 8. MATCHES  (a suggested / confirmed pairing of a LOST and a FOUND report)
--    semantic_score comes from the vector DB, rule_score from SQL rules.
--    final_score is a generated (derived) column, never stored by hand.
--    confirmed_lost / confirmed_found are generated helper columns that
--    let a UNIQUE index enforce "at most one CONFIRMED match per report"
--    (MySQL has no partial indexes; UNIQUE allows many NULLs).
--    Note: MySQL does not allow ON DELETE CASCADE on the base column of a
--    stored generated column, so these foreign keys use the default RESTRICT.
-- ---------------------------------------------------------------------
CREATE TABLE matches (
    match_id         INT           AUTO_INCREMENT PRIMARY KEY,
    lost_report_id   INT           NOT NULL,
    found_report_id  INT           NOT NULL,
    semantic_score   DECIMAL(5,4)  NOT NULL,
    rule_score       DECIMAL(5,4)  NOT NULL,
    final_score      DECIMAL(5,4)  AS (ROUND(0.7 * semantic_score + 0.3 * rule_score, 4)) STORED,
    method           ENUM('VECTOR', 'MANUAL') NOT NULL DEFAULT 'VECTOR',
    status           ENUM('SUGGESTED', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'SUGGESTED',
    created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    confirmed_lost   INT AS (IF(status = 'CONFIRMED', lost_report_id,  NULL)) STORED,
    confirmed_found  INT AS (IF(status = 'CONFIRMED', found_report_id, NULL)) STORED,
    CONSTRAINT fk_matches_lost  FOREIGN KEY (lost_report_id)  REFERENCES reports(report_id),
    CONSTRAINT fk_matches_found FOREIGN KEY (found_report_id) REFERENCES reports(report_id),
    CONSTRAINT uq_match_pair UNIQUE (lost_report_id, found_report_id),
    CONSTRAINT uq_one_confirmed_lost  UNIQUE (confirmed_lost),
    CONSTRAINT uq_one_confirmed_found UNIQUE (confirmed_found),
    CONSTRAINT chk_semantic_range CHECK (semantic_score BETWEEN 0 AND 1),
    CONSTRAINT chk_rule_range     CHECK (rule_score BETWEEN 0 AND 1),
    CONSTRAINT chk_distinct_reports CHECK (lost_report_id <> found_report_id)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 9. CLAIMS  (a user claims that a FOUND item belongs to them)
--    approved_for is a generated helper column: UNIQUE(approved_for)
--    allows only ONE approved claim per found item.
-- ---------------------------------------------------------------------
CREATE TABLE claims (
    claim_id         INT         AUTO_INCREMENT PRIMARY KEY,
    found_report_id  INT         NOT NULL,
    claimant_id      INT         NOT NULL,
    match_id         INT,
    proof_details    TEXT        NOT NULL,
    status           ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    reviewed_by      INT,
    review_note      TEXT,
    claimed_at       DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at      DATETIME,
    approved_for     INT AS (IF(status = 'APPROVED', found_report_id, NULL)) STORED,
    CONSTRAINT fk_claims_found    FOREIGN KEY (found_report_id) REFERENCES reports(report_id),
    CONSTRAINT fk_claims_claimant FOREIGN KEY (claimant_id)     REFERENCES users(user_id),
    CONSTRAINT fk_claims_match    FOREIGN KEY (match_id)        REFERENCES matches(match_id) ON DELETE SET NULL,
    CONSTRAINT fk_claims_reviewer FOREIGN KEY (reviewed_by)     REFERENCES users(user_id),
    CONSTRAINT uq_claim_once UNIQUE (found_report_id, claimant_id),
    CONSTRAINT uq_one_approved_claim UNIQUE (approved_for),
    CONSTRAINT chk_proof_len CHECK (CHAR_LENGTH(proof_details) >= 10)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 10. STATUS_HISTORY  (audit trail, filled automatically by triggers)
-- ---------------------------------------------------------------------
CREATE TABLE status_history (
    history_id   BIGINT      AUTO_INCREMENT PRIMARY KEY,
    report_id    INT         NOT NULL,
    old_status   VARCHAR(10),
    new_status   VARCHAR(10) NOT NULL,
    changed_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_history_report FOREIGN KEY (report_id) REFERENCES reports(report_id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 11. NOTIFICATIONS  (in-app alerts, created automatically by triggers)
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
    notification_id  BIGINT       AUTO_INCREMENT PRIMARY KEY,
    user_id          INT          NOT NULL,
    message          TEXT         NOT NULL,
    link             VARCHAR(200),
    is_read          BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_notif_user_read (user_id, is_read)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 12. SEARCH_LOG  (every smart search, used for "popular searches")
-- ---------------------------------------------------------------------
CREATE TABLE search_log (
    search_id     BIGINT       AUTO_INCREMENT PRIMARY KEY,
    user_id       INT,
    query_text    VARCHAR(200) NOT NULL,
    result_count  INT          NOT NULL DEFAULT 0,
    searched_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_search_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL,
    CONSTRAINT chk_result_count CHECK (result_count >= 0),
    INDEX idx_search_text (query_text)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 13. MONTHLY_TRENDS  (summary table = "materialized view" emulation;
--     MySQL has no materialized views, so sp_refresh_monthly_trends()
--     rebuilds this table on demand)
-- ---------------------------------------------------------------------
CREATE TABLE monthly_trends (
    month         DATE        NOT NULL,
    report_type   VARCHAR(5)  NOT NULL,
    reports       INT         NOT NULL,
    resolved      INT         NOT NULL,
    refreshed_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (month, report_type)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 14. LOGIN_AUDIT  (every login attempt; used for account lock-out after
--     repeated failures, see fn_failed_logins / sp_record_login)
-- ---------------------------------------------------------------------
CREATE TABLE login_audit (
    audit_id     BIGINT       AUTO_INCREMENT PRIMARY KEY,
    user_id      INT,
    email        VARCHAR(120) NOT NULL,
    success      BOOLEAN      NOT NULL,
    ip_address   VARCHAR(45),
    attempted_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_login_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL,
    INDEX idx_login_email_time (email, attempted_at)
) ENGINE = InnoDB;

-- =====================================================================
--  INDEXES  (foreign-key columns are indexed automatically by InnoDB)
-- =====================================================================
CREATE INDEX idx_reports_type_status ON reports (report_type, status);
CREATE INDEX idx_reports_event_date  ON reports (event_date);
CREATE INDEX idx_claims_status       ON claims (status);

-- =====================================================================
--  SCHEMA EVOLUTION (ALTER TABLE)
--  These changes were added after the first version of the schema.
--  They are kept as ALTER statements to show how a live schema evolves
--  without dropping data.
-- =====================================================================

-- A1. Accounts can be blocked by an admin (checked by triggers and the API)
ALTER TABLE users
    ADD COLUMN account_status ENUM('ACTIVE', 'BLOCKED') NOT NULL DEFAULT 'ACTIVE' AFTER role,
    ADD COLUMN last_login     DATETIME NULL AFTER created_at;

-- A2. Longer colour names ("dark metallic blue") were needed
ALTER TABLE items MODIFY COLUMN color VARCHAR(40);

-- A3. A sanity rule on dates (no reports before the system existed)
ALTER TABLE reports ADD CONSTRAINT chk_event_after_2020 CHECK (event_date >= '2020-01-01');

-- A4. Extra index for the "searches in the last N days" dashboard query
ALTER TABLE search_log ADD INDEX idx_search_time (searched_at);

-- A5. Composite index used by the "my reports" page (reporter + newest first)
ALTER TABLE reports ADD INDEX idx_reports_reporter (reporter_id, reported_at);
