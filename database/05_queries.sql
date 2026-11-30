-- =====================================================================
--  Lost and Found Intelligence System
--  File 05: Showcase queries  (MySQL 8)
--  Every block that starts with "-- @query" is also shown and executed
--  live on the web app's "Database" page.
-- =====================================================================
USE lost_found;

-- @query 1. INNER JOIN - open lost items with category, location and owner
SELECT r.report_id, i.title, c.name AS category,
       CONCAT(l.building, ' - ', l.area) AS location, u.full_name AS owner, r.event_date
FROM reports r
JOIN items i      ON i.item_id = r.item_id
JOIN categories c ON c.category_id = i.category_id
JOIN locations l  ON l.location_id = r.location_id
JOIN users u      ON u.user_id = r.reporter_id
WHERE r.report_type = 'LOST' AND r.status = 'OPEN'
ORDER BY r.event_date DESC;

-- @query 2. LEFT JOIN (anti-join) - categories that have never had a report
SELECT c.category_id, c.name
FROM categories c
LEFT JOIN items i ON i.category_id = c.category_id
WHERE i.item_id IS NULL;

-- @query 3. GROUP BY + HAVING - buildings with more than 3 reports
SELECT l.building,
       COUNT(*)                     AS total,
       SUM(r.report_type = 'LOST')  AS lost,
       SUM(r.report_type = 'FOUND') AS found
FROM reports r JOIN locations l ON l.location_id = r.location_id
GROUP BY l.building
HAVING COUNT(*) > 3
ORDER BY total DESC;

-- @query 4. NOT EXISTS - users who lost something but never reported a found item
SELECT u.user_id, u.full_name
FROM users u
WHERE EXISTS     (SELECT 1 FROM reports r WHERE r.reporter_id = u.user_id AND r.report_type = 'LOST')
  AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = u.user_id AND r.report_type = 'FOUND');

-- @query 5. IN sub-query (set intersection) - users who have both lost AND found items
SELECT DISTINCT u.full_name
FROM users u JOIN reports r ON r.reporter_id = u.user_id
WHERE r.report_type = 'LOST'
  AND u.user_id IN (SELECT reporter_id FROM reports WHERE report_type = 'FOUND')
ORDER BY u.full_name;

-- @query 6. Correlated sub-query - found items waiting longer than the average for their category
SELECT d.report_id, d.title, d.category, d.days_since_event
FROM v_report_details d
WHERE d.report_type = 'FOUND' AND d.status = 'OPEN'
  AND d.days_since_event > (SELECT AVG(d2.days_since_event)
                            FROM v_report_details d2
                            WHERE d2.category_id = d.category_id AND d2.report_type = 'FOUND')
ORDER BY d.days_since_event DESC;

-- @query 7. Window function - rank open found items by age inside each category
SELECT category, title, days_since_event,
       RANK() OVER (PARTITION BY category ORDER BY days_since_event DESC) AS age_rank
FROM v_open_found
ORDER BY category, age_rank;

-- @query 8. Window function - running total of reports per day (last 15 days)
SELECT event_date,
       COUNT(*)                                  AS reports_that_day,
       SUM(COUNT(*)) OVER (ORDER BY event_date)  AS running_total
FROM reports
WHERE event_date >= CURDATE() - INTERVAL 15 DAY
GROUP BY event_date
ORDER BY event_date;

-- @query 9. CTE - average seconds from claim submission to admin decision, per category
WITH reviewed AS (
    SELECT cl.claim_id, c.name AS category,
           TIMESTAMPDIFF(SECOND, cl.claimed_at, cl.reviewed_at) AS seconds_taken
    FROM claims cl
    JOIN reports r    ON r.report_id = cl.found_report_id
    JOIN items i      ON i.item_id = r.item_id
    JOIN categories c ON c.category_id = i.category_id
    WHERE cl.reviewed_at IS NOT NULL
)
SELECT category, COUNT(*) AS claims_reviewed, ROUND(AVG(seconds_taken), 1) AS avg_seconds
FROM reviewed GROUP BY category ORDER BY avg_seconds;

-- @query 10. RECURSIVE CTE - category tree with depth and full path
WITH RECURSIVE tree AS (
    SELECT category_id, name, parent_id, 0 AS depth, CAST(name AS CHAR(300)) AS path
    FROM categories WHERE parent_id IS NULL
    UNION ALL
    SELECT c.category_id, c.name, c.parent_id, t.depth + 1, CONCAT(t.path, ' > ', c.name)
    FROM categories c JOIN tree t ON c.parent_id = t.category_id
)
SELECT category_id, CONCAT(REPEAT('    ', depth), name) AS category, depth, path
FROM tree ORDER BY path;

-- @query 11. FULLTEXT search - keyword search for "black phone"
SELECT r.report_id, r.report_type, i.title,
       ROUND(MATCH(i.title, i.description, i.color, i.brand)
             AGAINST ('black phone' IN NATURAL LANGUAGE MODE), 4) AS relevance
FROM items i
JOIN reports r ON r.item_id = i.item_id
WHERE MATCH(i.title, i.description, i.color, i.brand) AGAINST ('black phone' IN NATURAL LANGUAGE MODE)
ORDER BY relevance DESC;

-- @query 12. SELF-JOIN - pure-SQL candidate pairs (same category, same building, within 3 days)
SELECT lo.report_id AS lost_id, lo.title AS lost_item,
       fo.report_id AS found_id, fo.title AS found_item,
       fn_rule_score(lo.report_id, fo.report_id) AS rule_score
FROM v_report_details lo
JOIN v_report_details fo
  ON  fo.report_type = 'FOUND' AND lo.report_type = 'LOST'
  AND fo.category_id = lo.category_id
  AND fo.building    = lo.building
  AND fo.event_date BETWEEN lo.event_date - INTERVAL 1 DAY AND lo.event_date + INTERVAL 3 DAY
WHERE lo.status = 'OPEN' AND fo.status = 'OPEN'
ORDER BY rule_score DESC;

-- @query 13. Hybrid matches - vector similarity (ChromaDB) + rule score (SQL)
SELECT match_id, lost_title, found_title, semantic_score, rule_score, final_score, status
FROM v_match_suggestions
ORDER BY final_score DESC;

-- @query 14. Stored function - recovery rate of each top-level category
SELECT category_id, name, fn_recovery_rate(category_id) AS recovery_rate_pct
FROM categories
WHERE parent_id IS NULL
ORDER BY recovery_rate_pct DESC, name;

-- @query 15. View - category statistics
SELECT * FROM v_category_stats
WHERE lost_count + found_count > 0
ORDER BY lost_count + found_count DESC;

-- @query 16. View - top 5 location hotspots
SELECT * FROM v_location_hotspots WHERE hotspot_rank <= 5 ORDER BY hotspot_rank;

-- @query 17. Window COUNT - found items with competing claims
SELECT claim_id, found_report_id, item_title, claimant_name,
       COUNT(*) OVER (PARTITION BY found_report_id) AS competing_claims
FROM v_pending_claims
ORDER BY competing_claims DESC, found_report_id;

-- @query 18. Trigger output - audit trail of status changes
SELECT h.report_id, i.title, h.old_status, h.new_status, h.changed_at
FROM status_history h
JOIN reports r ON r.report_id = h.report_id
JOIN items i   ON i.item_id = r.item_id
WHERE h.old_status IS NOT NULL
ORDER BY h.changed_at DESC, h.history_id DESC
LIMIT 20;

-- @query 19. CASE - classify open reports by age
SELECT title, report_type, days_since_event,
       CASE WHEN days_since_event <= 3  THEN 'Fresh'
            WHEN days_since_event <= 14 THEN 'Recent'
            WHEN days_since_event <= 60 THEN 'Old'
            ELSE 'Stale (will expire)' END AS age_bucket
FROM v_report_details
WHERE status = 'OPEN'
ORDER BY days_since_event DESC;

-- @query 20. Summary table (materialized view emulation) - monthly trends
SELECT month, report_type, reports, resolved, refreshed_at
FROM monthly_trends ORDER BY month, report_type;

-- @query 21. Many-to-many - most used tags
SELECT t.name AS tag, COUNT(*) AS items
FROM tags t JOIN item_tags it ON it.tag_id = t.tag_id
GROUP BY t.name
ORDER BY items DESC, tag
LIMIT 10;

-- @query 22. Trigger-generated notifications - unread count per user
SELECT u.full_name,
       SUM(n.is_read = FALSE)   AS unread,
       COUNT(n.notification_id) AS total,
       MAX(n.created_at)        AS latest
FROM users u
JOIN notifications n ON n.user_id = u.user_id
GROUP BY u.user_id, u.full_name
ORDER BY unread DESC, total DESC;


-- @query 23. Security - login attempts per user with failure ratio (GROUP BY + HAVING + aggregates)
SELECT la.email,
       COUNT(*)                         AS attempts,
       SUM(la.success = FALSE)          AS failures,
       ROUND(100 * AVG(la.success = FALSE), 1) AS failure_pct,
       MAX(la.attempted_at)             AS last_attempt
FROM login_audit la
GROUP BY la.email
HAVING COUNT(*) >= 1
ORDER BY failures DESC, attempts DESC;

-- @query 24. Scalar sub-query in SELECT - each department's share of all reports
SELECT d.name AS department,
       COUNT(r.report_id) AS reports,
       ROUND(100 * COUNT(r.report_id) / (SELECT COUNT(*) FROM reports), 1) AS share_pct
FROM departments d
LEFT JOIN users u   ON u.department_id = d.department_id
LEFT JOIN reports r ON r.reporter_id   = u.user_id
GROUP BY d.department_id, d.name
ORDER BY reports DESC;

-- @query 25. Users by role and account status (GROUP BY ... WITH ROLLUP)
SELECT COALESCE(role, 'ALL ROLES') AS role,
       COALESCE(account_status, 'ALL') AS account_status,
       COUNT(*) AS users
FROM users
GROUP BY role, account_status WITH ROLLUP;


-- =====================================================================
--  DEMONSTRATIONS (run these in the mysql client; they change data or raise errors)
-- =====================================================================

-- D1. Stored procedure with OUT parameter: expire reports older than 60 days
-- CALL sp_expire_stale_reports(60, @expired);
-- SELECT @expired;

-- D2. Stored procedure with a transaction: admin approves claim 4 (watch).
--     Triggers then mark the item CLAIMED and notify the claimant.
-- CALL sp_review_claim(4, 1, TRUE, 'Engraving verified');

-- D3. Trigger rejects an invalid claim (claiming your own found item)
-- INSERT INTO claims (found_report_id, claimant_id, proof_details)
-- VALUES (15, 9, 'Trying to claim my own found report');
--   ERROR 1644 (45000): You cannot claim an item that you reported as found

-- D4. Trigger rejects an invalid match (LOST matched with LOST)
-- INSERT INTO matches (lost_report_id, found_report_id, semantic_score, rule_score)
-- VALUES (1, 2, 0.9, 0.9);
--   ERROR 1644 (45000): Match must link a LOST report (got LOST) to a FOUND report (got LOST)

-- D5. Non-admin cannot review claims (procedure check)
-- CALL sp_review_claim(5, 6, TRUE, NULL);
--   ERROR 1644 (45000): User 6 is not an admin and cannot review claims

-- D6. Index usage for full-text search
-- EXPLAIN SELECT * FROM items
-- WHERE MATCH(title, description, color, brand) AGAINST ('wallet');

-- D7. Transaction with rollback
-- START TRANSACTION;
--   UPDATE reports SET status = 'CLOSED' WHERE report_type = 'FOUND';
--   SELECT status, COUNT(*) FROM reports GROUP BY status;
-- ROLLBACK;

-- D8. Rebuild the monthly_trends summary table
-- CALL sp_refresh_monthly_trends();

-- D9. DELETE through a transactional procedure (reporter withdraws report 38)
-- CALL sp_delete_report(38, 14);
--   ...and deleting a report that already has claims is refused:
-- CALL sp_delete_report(17, 9);
--   ERROR 1644 (45000): Only OPEN reports can be deleted   (or: This report has claims...)

-- D10. CHECK constraint stops a plain-text password from being stored
-- INSERT INTO users (full_name, email, password_hash) VALUES ('Test', 'test@college.edu', 'secret123');
--   ERROR 3819 (HY000): Check constraint 'chk_password_is_hash' is violated.

-- D11. Blocked users cannot create reports (trigger)
-- UPDATE users SET account_status = 'BLOCKED' WHERE user_id = 15;
-- CALL sp_create_report(15,'LOST',19,'Test item','Testing a blocked account',NULL,NULL,NULL,1,CURDATE(),0,NULL,'',@r);
--   ERROR 1644 (45000): Blocked accounts cannot create reports
-- UPDATE users SET account_status = 'ACTIVE' WHERE user_id = 15;

-- D12. The last admin can never be demoted (trigger)
-- UPDATE users SET role = 'STAFF' WHERE role = 'ADMIN';
--   ERROR 1644 (45000): At least one active admin must remain

-- D13. ALTER and DROP on a scratch table
-- CREATE TABLE demo_scratch (id INT PRIMARY KEY, note VARCHAR(20));
-- ALTER TABLE demo_scratch ADD COLUMN created DATE, MODIFY note VARCHAR(100), RENAME COLUMN note TO remark;
-- CREATE INDEX idx_demo ON demo_scratch (created);
-- DROP INDEX idx_demo ON demo_scratch;
-- DROP TABLE demo_scratch;

-- D14. Brute-force protection: failed logins for an email in the last 15 minutes
-- SELECT fn_failed_logins('arjun.v@student.college.edu', 15);
