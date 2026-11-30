-- =====================================================================
--  Lost and Found Intelligence System
--  File 02: Stored procedures, functions and triggers (MySQL 8)
--  Run with the mysql client (it understands DELIMITER) or setup_db.py.
-- =====================================================================
USE lost_found;

DROP TRIGGER IF EXISTS trg_reports_touch;
DROP TRIGGER IF EXISTS trg_reports_validate_insert;
DROP TRIGGER IF EXISTS trg_reports_validate_update;
DROP TRIGGER IF EXISTS trg_reports_log_insert;
DROP TRIGGER IF EXISTS trg_reports_log_status;
DROP TRIGGER IF EXISTS trg_matches_validate;
DROP TRIGGER IF EXISTS trg_matches_notify;
DROP TRIGGER IF EXISTS trg_matches_confirmed;
DROP TRIGGER IF EXISTS trg_claims_validate;
DROP TRIGGER IF EXISTS trg_claims_notify_admins;
DROP TRIGGER IF EXISTS trg_claims_stamp;
DROP TRIGGER IF EXISTS trg_claims_approved;
DROP TRIGGER IF EXISTS trg_claims_notify_claimant;
DROP TRIGGER IF EXISTS trg_users_normalize;
DROP TRIGGER IF EXISTS trg_users_guard_update;
DROP TRIGGER IF EXISTS trg_users_guard_delete;
DROP PROCEDURE IF EXISTS sp_delete_report;
DROP PROCEDURE IF EXISTS sp_record_login;
DROP FUNCTION IF EXISTS fn_failed_logins;
DROP PROCEDURE IF EXISTS sp_check_report;
DROP PROCEDURE IF EXISTS sp_create_report;
DROP PROCEDURE IF EXISTS sp_confirm_match;
DROP PROCEDURE IF EXISTS sp_review_claim;
DROP PROCEDURE IF EXISTS sp_expire_stale_reports;
DROP PROCEDURE IF EXISTS sp_refresh_monthly_trends;
DROP FUNCTION IF EXISTS fn_rule_score;
DROP FUNCTION IF EXISTS fn_category_path;
DROP FUNCTION IF EXISTS fn_recovery_rate;

DELIMITER $$

-- =====================================================================
--  PART A. FUNCTIONS
-- =====================================================================

-- F1. Rule-based score (0..1) between a lost and a found report.
--     Used together with the vector-DB semantic score (hybrid matching).
--       same category          +0.50   (same parent category +0.25)
--       found within -1..3 days +0.30  (within -3..10 days  +0.15)
--       same building          +0.20
CREATE FUNCTION fn_rule_score(p_lost_id INT, p_found_id INT)
RETURNS DECIMAL(5,4)
READS SQL DATA
BEGIN
    DECLARE l_cat, l_root, f_cat, f_root, v_gap INT;
    DECLARE l_date, f_date DATE;
    DECLARE l_building, f_building VARCHAR(60);
    DECLARE v_score DECIMAL(5,4) DEFAULT 0;

    SELECT r.event_date, i.category_id, COALESCE(c.parent_id, c.category_id), loc.building
      INTO l_date, l_cat, l_root, l_building
      FROM reports r
      JOIN items i       ON i.item_id = r.item_id
      JOIN categories c  ON c.category_id = i.category_id
      JOIN locations loc ON loc.location_id = r.location_id
     WHERE r.report_id = p_lost_id;

    SELECT r.event_date, i.category_id, COALESCE(c.parent_id, c.category_id), loc.building
      INTO f_date, f_cat, f_root, f_building
      FROM reports r
      JOIN items i       ON i.item_id = r.item_id
      JOIN categories c  ON c.category_id = i.category_id
      JOIN locations loc ON loc.location_id = r.location_id
     WHERE r.report_id = p_found_id;

    IF l_cat = f_cat THEN
        SET v_score = v_score + 0.50;
    ELSEIF l_root = f_root THEN
        SET v_score = v_score + 0.25;
    END IF;

    SET v_gap = DATEDIFF(f_date, l_date);      -- days between losing and finding
    IF v_gap BETWEEN -1 AND 3 THEN
        SET v_score = v_score + 0.30;
    ELSEIF v_gap BETWEEN -3 AND 10 THEN
        SET v_score = v_score + 0.15;
    END IF;

    IF l_building = f_building THEN
        SET v_score = v_score + 0.20;
    END IF;

    RETURN v_score;
END$$


-- F2. Full category path using a WHILE loop, e.g. 'Electronics > Mobile Phones'
CREATE FUNCTION fn_category_path(p_category_id INT)
RETURNS VARCHAR(500)
READS SQL DATA
BEGIN
    DECLARE v_path   VARCHAR(500) DEFAULT NULL;
    DECLARE v_name   VARCHAR(50);
    DECLARE v_parent INT;
    DECLARE v_id     INT DEFAULT p_category_id;
    DECLARE v_depth  INT DEFAULT 0;

    WHILE v_id IS NOT NULL AND v_depth < 10 DO
        SET v_name = NULL, v_parent = NULL;
        SELECT name, parent_id INTO v_name, v_parent FROM categories WHERE category_id = v_id;
        SET v_path  = IF(v_path IS NULL, v_name, CONCAT(v_name, ' > ', v_path));
        SET v_id    = v_parent;
        SET v_depth = v_depth + 1;
    END WHILE;
    RETURN v_path;
END$$


-- F3. Recovery rate (%) of lost items in a category and all its
--     sub-categories (uses a RECURSIVE CTE)
CREATE FUNCTION fn_recovery_rate(p_category_id INT)
RETURNS DECIMAL(5,2)
READS SQL DATA
BEGIN
    DECLARE v_rate DECIMAL(5,2);
    WITH RECURSIVE tree AS (
        SELECT category_id FROM categories WHERE category_id = p_category_id
        UNION ALL
        SELECT c.category_id FROM categories c JOIN tree t ON c.parent_id = t.category_id
    )
    SELECT COALESCE(ROUND(100 * SUM(r.status = 'CLAIMED') / NULLIF(COUNT(*), 0), 2), 0)
      INTO v_rate
      FROM reports r JOIN items i ON i.item_id = r.item_id
     WHERE r.report_type = 'LOST'
       AND i.category_id IN (SELECT category_id FROM tree);
    RETURN v_rate;
END$$


-- F4. Failed login attempts for an e-mail in the last p_minutes.
--     The API refuses to log in when this reaches 5 (brute-force lock-out).
CREATE FUNCTION fn_failed_logins(p_email VARCHAR(120), p_minutes INT)
RETURNS INT
READS SQL DATA
BEGIN
    RETURN (SELECT COUNT(*) FROM login_audit
             WHERE email = LOWER(TRIM(p_email))
               AND success = FALSE
               AND attempted_at > NOW() - INTERVAL p_minutes MINUTE);
END$$


-- =====================================================================
--  PART B. STORED PROCEDURES
-- =====================================================================

-- P1. Shared validation, called by the two report triggers
CREATE PROCEDURE sp_check_report(IN p_event_date DATE, IN p_held_at INT)
BEGIN
    DECLARE v_msg VARCHAR(255);
    IF p_event_date > CURDATE() THEN
        SET v_msg = CONCAT('Event date ', p_event_date, ' cannot be in the future');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;
    IF p_held_at IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM locations WHERE location_id = p_held_at AND is_collection_point) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Found items must be held at an official collection point';
    END IF;
END$$


-- P2. Create an item + its report + tags in one call.
--     p_tags is a comma separated list, e.g. 'phone,android'.
CREATE PROCEDURE sp_create_report(
    IN  p_reporter_id  INT,
    IN  p_type         VARCHAR(5),
    IN  p_category_id  INT,
    IN  p_title        VARCHAR(100),
    IN  p_description  TEXT,
    IN  p_color        VARCHAR(30),
    IN  p_brand        VARCHAR(50),
    IN  p_marks        TEXT,
    IN  p_location_id  INT,
    IN  p_event_date   DATE,
    IN  p_reward       DECIMAL(8,2),
    IN  p_held_at      INT,
    IN  p_tags         VARCHAR(500),
    OUT p_report_id    INT
)
BEGIN
    DECLARE v_item_id INT;
    DECLARE v_tag     VARCHAR(30);
    DECLARE v_tag_id  INT;
    DECLARE v_rest    VARCHAR(501);

    INSERT INTO items (category_id, title, description, color, brand, identifying_marks)
    VALUES (p_category_id, p_title, p_description,
            NULLIF(p_color, ''), NULLIF(p_brand, ''), NULLIF(p_marks, ''));
    SET v_item_id = LAST_INSERT_ID();

    INSERT INTO reports (item_id, reporter_id, report_type, location_id, event_date,
                         reward_amount, held_at_location_id)
    VALUES (v_item_id, p_reporter_id, UPPER(p_type), p_location_id, p_event_date,
            IF(UPPER(p_type) = 'LOST', COALESCE(p_reward, 0), 0),
            IF(UPPER(p_type) = 'FOUND', p_held_at, NULL));
    SET p_report_id = LAST_INSERT_ID();

    -- split the comma separated tag list
    SET v_rest = CONCAT(COALESCE(p_tags, ''), ',');
    WHILE LOCATE(',', v_rest) > 0 DO
        SET v_tag  = LOWER(TRIM(SUBSTRING_INDEX(v_rest, ',', 1)));
        SET v_rest = SUBSTRING(v_rest, LOCATE(',', v_rest) + 1);
        IF v_tag <> '' THEN
            INSERT INTO tags (name) VALUES (v_tag)
                ON DUPLICATE KEY UPDATE tag_id = LAST_INSERT_ID(tag_id);
            SET v_tag_id = LAST_INSERT_ID();
            INSERT IGNORE INTO item_tags (item_id, tag_id) VALUES (v_item_id, v_tag_id);
        END IF;
    END WHILE;
END$$


-- P3. Confirm a suggested match. The trigger trg_matches_confirmed then
--     marks both reports MATCHED; here we reject competing suggestions
--     (a MySQL trigger may not update the table that fired it).
CREATE PROCEDURE sp_confirm_match(IN p_match_id INT)
BEGIN
    DECLARE v_lost, v_found INT;
    DECLARE v_msg VARCHAR(255);

    SELECT lost_report_id, found_report_id INTO v_lost, v_found
      FROM matches WHERE match_id = p_match_id AND status = 'SUGGESTED';
    IF v_lost IS NULL THEN
        SET v_msg = CONCAT('Match ', p_match_id, ' is not in SUGGESTED state');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    UPDATE matches SET status = 'CONFIRMED' WHERE match_id = p_match_id;

    UPDATE matches SET status = 'REJECTED'
     WHERE match_id <> p_match_id
       AND status = 'SUGGESTED'
       AND (lost_report_id = v_lost OR found_report_id = v_found);
END$$


-- P4. Admin reviews a claim inside a TRANSACTION with an error handler.
--     Triggers do the cascading work (report status, notifications).
CREATE PROCEDURE sp_review_claim(
    IN p_claim_id INT,
    IN p_admin_id INT,
    IN p_approve  BOOLEAN,
    IN p_note     TEXT
)
BEGIN
    DECLARE v_role   VARCHAR(10);
    DECLARE v_status VARCHAR(10);
    DECLARE v_found  INT;
    DECLARE v_msg    VARCHAR(255);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT role INTO v_role FROM users WHERE user_id = p_admin_id;
    IF v_role IS NULL OR v_role <> 'ADMIN' THEN
        SET v_msg = CONCAT('User ', p_admin_id, ' is not an admin and cannot review claims');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    -- lock the claim row so two admins cannot decide it at the same time
    SELECT status, found_report_id INTO v_status, v_found
      FROM claims WHERE claim_id = p_claim_id FOR UPDATE;
    IF v_status IS NULL THEN
        SET v_msg = CONCAT('Claim ', p_claim_id, ' does not exist');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    ELSEIF v_status <> 'PENDING' THEN
        SET v_msg = CONCAT('Claim ', p_claim_id, ' was already reviewed (', v_status, ')');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    UPDATE claims
       SET status      = IF(p_approve, 'APPROVED', 'REJECTED'),
           reviewed_by = p_admin_id,
           review_note = p_note
     WHERE claim_id = p_claim_id;

    IF p_approve THEN
        UPDATE claims
           SET status      = 'REJECTED',
               reviewed_by = p_admin_id,
               review_note = 'Auto-rejected: item handed over to another claimant'
         WHERE found_report_id = v_found
           AND claim_id <> p_claim_id
           AND status = 'PENDING';
    END IF;

    COMMIT;
END$$


-- P5. Expire OPEN reports older than p_days. OUT parameter = rows expired.
CREATE PROCEDURE sp_expire_stale_reports(IN p_days INT, OUT p_count INT)
BEGIN
    UPDATE reports
       SET status = 'EXPIRED'
     WHERE status = 'OPEN'
       AND event_date < CURDATE() - INTERVAL p_days DAY;
    SET p_count = ROW_COUNT();
END$$


-- P6. Rebuild the monthly_trends summary table ("materialized view")
CREATE PROCEDURE sp_refresh_monthly_trends()
BEGIN
    DELETE FROM monthly_trends;
    INSERT INTO monthly_trends (month, report_type, reports, resolved)
    SELECT DATE_FORMAT(event_date, '%Y-%m-01'), report_type,
           COUNT(*), SUM(status = 'CLAIMED')
      FROM reports
     GROUP BY DATE_FORMAT(event_date, '%Y-%m-01'), report_type;
END$$


-- P7. Withdraw (DELETE) a report inside a TRANSACTION.
--     Only the reporter or an admin may delete, only while the report is
--     OPEN, and never when a claim exists. Deleting the item cascades to
--     the report, its tags and its status history (ON DELETE CASCADE).
CREATE PROCEDURE sp_delete_report(IN p_report_id INT, IN p_user_id INT)
BEGIN
    DECLARE v_item, v_reporter INT;
    DECLARE v_status, v_role VARCHAR(10);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    SELECT item_id, reporter_id, status INTO v_item, v_reporter, v_status
      FROM reports WHERE report_id = p_report_id FOR UPDATE;
    SELECT role INTO v_role FROM users WHERE user_id = p_user_id;

    IF v_item IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Report does not exist';
    END IF;
    IF v_reporter <> p_user_id AND (v_role IS NULL OR v_role <> 'ADMIN') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only the reporter or an admin can delete this report';
    END IF;
    IF v_status <> 'OPEN' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only OPEN reports can be deleted';
    END IF;
    IF EXISTS (SELECT 1 FROM claims WHERE found_report_id = p_report_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This report has claims and cannot be deleted';
    END IF;

    DELETE FROM matches WHERE lost_report_id = p_report_id OR found_report_id = p_report_id;
    DELETE FROM items   WHERE item_id = v_item;      -- cascades to reports, item_tags, status_history
    COMMIT;
END$$


-- P8. Record a login attempt; on success also stamp users.last_login
CREATE PROCEDURE sp_record_login(IN p_user_id INT, IN p_email VARCHAR(120),
                                 IN p_success BOOLEAN, IN p_ip VARCHAR(45))
BEGIN
    INSERT INTO login_audit (user_id, email, success, ip_address)
    VALUES (p_user_id, LOWER(TRIM(p_email)), p_success, p_ip);
    IF p_success THEN
        UPDATE users SET last_login = NOW() WHERE user_id = p_user_id;
    END IF;
END$$


-- =====================================================================
--  PART C. TRIGGERS
-- =====================================================================

-- T1. Keep reports.updated_at current on every update
CREATE TRIGGER trg_reports_touch
BEFORE UPDATE ON reports
FOR EACH ROW
BEGIN
    SET NEW.updated_at = NOW();
END$$

-- T2. Validate a report (MySQL needs one trigger per event; both call P1)
CREATE TRIGGER trg_reports_validate_insert
BEFORE INSERT ON reports
FOR EACH ROW
BEGIN
    IF (SELECT account_status FROM users WHERE user_id = NEW.reporter_id) = 'BLOCKED' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blocked accounts cannot create reports';
    END IF;
    CALL sp_check_report(NEW.event_date, NEW.held_at_location_id);
END$$

CREATE TRIGGER trg_reports_validate_update
BEFORE UPDATE ON reports
FOR EACH ROW
FOLLOWS trg_reports_touch
BEGIN
    CALL sp_check_report(NEW.event_date, NEW.held_at_location_id);
END$$

-- T3. Audit trail of every status into status_history
CREATE TRIGGER trg_reports_log_insert
AFTER INSERT ON reports
FOR EACH ROW
BEGIN
    INSERT INTO status_history (report_id, old_status, new_status)
    VALUES (NEW.report_id, NULL, NEW.status);
END$$

CREATE TRIGGER trg_reports_log_status
AFTER UPDATE ON reports
FOR EACH ROW
BEGIN
    IF NOT (NEW.status <=> OLD.status) THEN
        INSERT INTO status_history (report_id, old_status, new_status)
        VALUES (NEW.report_id, OLD.status, NEW.status);
    END IF;
END$$

-- T4. A match must pair a LOST report with a FOUND report
CREATE TRIGGER trg_matches_validate
BEFORE INSERT ON matches
FOR EACH ROW
BEGIN
    DECLARE v_lost_type, v_found_type VARCHAR(5);
    DECLARE v_msg VARCHAR(255);
    SELECT report_type INTO v_lost_type  FROM reports WHERE report_id = NEW.lost_report_id;
    SELECT report_type INTO v_found_type FROM reports WHERE report_id = NEW.found_report_id;
    IF v_lost_type <> 'LOST' OR v_found_type <> 'FOUND' THEN
        SET v_msg = CONCAT('Match must link a LOST report (got ', v_lost_type,
                           ') to a FOUND report (got ', v_found_type, ')');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;
END$$

-- T5. New match suggestion -> notify the owner of the lost item
CREATE TRIGGER trg_matches_notify
AFTER INSERT ON matches
FOR EACH ROW
BEGIN
    IF NEW.status = 'SUGGESTED' THEN
        INSERT INTO notifications (user_id, message, link)
        SELECT lr.reporter_id,
               CONCAT('Possible match for your lost "', li.title, '": found item "', fi.title,
                      '" (', ROUND(NEW.final_score * 100), '% match).'),
               CONCAT('/reports/', lr.report_id)
          FROM reports lr
          JOIN items li   ON li.item_id = lr.item_id
          JOIN reports fr ON fr.report_id = NEW.found_report_id
          JOIN items fi   ON fi.item_id = fr.item_id
         WHERE lr.report_id = NEW.lost_report_id;
    END IF;
END$$

-- T6. Match CONFIRMED -> both reports become MATCHED, finder is notified
CREATE TRIGGER trg_matches_confirmed
AFTER UPDATE ON matches
FOR EACH ROW
BEGIN
    IF NEW.status = 'CONFIRMED' AND OLD.status <> 'CONFIRMED' THEN
        UPDATE reports SET status = 'MATCHED'
         WHERE report_id IN (NEW.lost_report_id, NEW.found_report_id)
           AND status = 'OPEN';

        INSERT INTO notifications (user_id, message, link)
        SELECT r.reporter_id,
               CONCAT('The owner of "', i.title, '" confirmed it is theirs and will submit a claim.'),
               CONCAT('/reports/', r.report_id)
          FROM reports r JOIN items i ON i.item_id = r.item_id
         WHERE r.report_id = NEW.found_report_id;
    END IF;
END$$

-- T7. Validate a claim before it is inserted
CREATE TRIGGER trg_claims_validate
BEFORE INSERT ON claims
FOR EACH ROW
BEGIN
    DECLARE v_type     VARCHAR(5);
    DECLARE v_status   VARCHAR(10);
    DECLARE v_reporter INT;
    DECLARE v_msg      VARCHAR(255);

    SELECT report_type, status, reporter_id INTO v_type, v_status, v_reporter
      FROM reports WHERE report_id = NEW.found_report_id;

    IF (SELECT account_status FROM users WHERE user_id = NEW.claimant_id) = 'BLOCKED' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blocked accounts cannot submit claims';
    END IF;
    IF v_type <> 'FOUND' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Claims can only be made on FOUND reports';
    END IF;
    IF v_status NOT IN ('OPEN', 'MATCHED') THEN
        SET v_msg = CONCAT('Item is no longer available for claiming (status = ', v_status, ')');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;
    IF v_reporter = NEW.claimant_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You cannot claim an item that you reported as found';
    END IF;
    IF NEW.match_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM matches
         WHERE match_id = NEW.match_id AND found_report_id = NEW.found_report_id) THEN
        SET v_msg = CONCAT('Match ', NEW.match_id, ' does not belong to found report ', NEW.found_report_id);
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;
END$$

-- T8. New claim -> notify every admin
CREATE TRIGGER trg_claims_notify_admins
AFTER INSERT ON claims
FOR EACH ROW
BEGIN
    INSERT INTO notifications (user_id, message, link)
    SELECT a.user_id,
           CONCAT('New claim from ', u.full_name, ' on found report #', NEW.found_report_id, '.'),
           '/claims'
      FROM users a JOIN users u ON u.user_id = NEW.claimant_id
     WHERE a.role = 'ADMIN' AND a.account_status = 'ACTIVE';
END$$

-- T9. Stamp reviewed_at when a claim is decided
CREATE TRIGGER trg_claims_stamp
BEFORE UPDATE ON claims
FOR EACH ROW
BEGIN
    IF OLD.status = 'PENDING' AND NEW.status <> 'PENDING' THEN
        SET NEW.reviewed_at = NOW();
    END IF;
END$$

-- T10. Claim APPROVED -> the found item and the claimant's matched lost
--      report become CLAIMED
CREATE TRIGGER trg_claims_approved
AFTER UPDATE ON claims
FOR EACH ROW
BEGIN
    IF NEW.status = 'APPROVED' AND OLD.status = 'PENDING' THEN
        UPDATE reports SET status = 'CLAIMED'
         WHERE report_id = NEW.found_report_id;

        UPDATE reports SET status = 'CLAIMED'
         WHERE report_id IN (
               SELECT lost_report_id FROM (
                   SELECT m.lost_report_id
                     FROM matches m JOIN reports lr ON lr.report_id = m.lost_report_id
                    WHERE m.match_id = NEW.match_id
                       OR (m.found_report_id = NEW.found_report_id
                           AND lr.reporter_id = NEW.claimant_id)
               ) AS owner_reports);
    END IF;
END$$

-- T11. Claim decided -> notify the claimant
CREATE TRIGGER trg_claims_notify_claimant
AFTER UPDATE ON claims
FOR EACH ROW
FOLLOWS trg_claims_approved
BEGIN
    IF OLD.status = 'PENDING' AND NEW.status <> 'PENDING' THEN
        INSERT INTO notifications (user_id, message, link)
        SELECT NEW.claimant_id,
               CONCAT('Your claim for "', i.title, '" was ', LOWER(NEW.status), '.',
                      IF(NEW.status = 'APPROVED',
                         CONCAT(' Collect it from ',
                                COALESCE(CONCAT(h.building, ' - ', h.area), 'the Lost & Found office'), '.'),
                         COALESCE(CONCAT(' Reason: ', NEW.review_note), ''))),
               CONCAT('/reports/', r.report_id)
          FROM reports r
          JOIN items i ON i.item_id = r.item_id
          LEFT JOIN locations h ON h.location_id = r.held_at_location_id
         WHERE r.report_id = NEW.found_report_id;
    END IF;
END$$

-- T12. Normalise e-mail addresses before a user is stored
CREATE TRIGGER trg_users_normalize
BEFORE INSERT ON users
FOR EACH ROW
BEGIN
    SET NEW.email     = LOWER(TRIM(NEW.email));
    SET NEW.full_name = TRIM(NEW.full_name);
END$$

-- T13. Never demote or block the last active admin
CREATE TRIGGER trg_users_guard_update
BEFORE UPDATE ON users
FOR EACH ROW
BEGIN
    SET NEW.email = LOWER(TRIM(NEW.email));
    IF OLD.role = 'ADMIN' AND OLD.account_status = 'ACTIVE'
       AND (NEW.role <> 'ADMIN' OR NEW.account_status <> 'ACTIVE')
       AND (SELECT COUNT(*) FROM users
             WHERE role = 'ADMIN' AND account_status = 'ACTIVE') <= 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'At least one active admin must remain';
    END IF;
END$$

-- T14. Never delete the last admin
CREATE TRIGGER trg_users_guard_delete
BEFORE DELETE ON users
FOR EACH ROW
BEGIN
    IF OLD.role = 'ADMIN' AND (SELECT COUNT(*) FROM users WHERE role = 'ADMIN') <= 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The last admin cannot be deleted';
    END IF;
END$$

DELIMITER ;
