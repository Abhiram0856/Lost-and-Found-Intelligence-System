-- =====================================================================
--  Lost and Found Intelligence System
--  File 03: Views  (MySQL 8)
--  MySQL has no materialized views: see table monthly_trends and the
--  procedure sp_refresh_monthly_trends() for the emulation.
-- =====================================================================
USE lost_found;

-- V1. One wide, readable row per report (6-table join) ----------------
CREATE OR REPLACE VIEW v_report_details AS
SELECT  r.report_id,
        r.report_type,
        r.status,
        r.event_date,
        r.reported_at,
        r.reward_amount,
        i.item_id,
        i.title,
        i.description,
        i.color,
        i.brand,
        i.identifying_marks,
        c.category_id,
        c.name                                  AS category,
        fn_category_path(c.category_id)         AS category_path,
        l.location_id,
        CONCAT(l.building, ' - ', l.area)       AS location,
        l.building,
        CONCAT(h.building, ' - ', h.area)       AS held_at,
        u.user_id                               AS reporter_id,
        u.full_name                             AS reporter_name,
        u.email                                 AS reporter_email,
        DATEDIFF(CURDATE(), r.event_date)       AS days_since_event
FROM reports r
JOIN items      i ON i.item_id     = r.item_id
JOIN categories c ON c.category_id = i.category_id
JOIN locations  l ON l.location_id = r.location_id
JOIN users      u ON u.user_id     = r.reporter_id
LEFT JOIN locations h ON h.location_id = r.held_at_location_id;


-- V2 / V3. Currently open lost and found items -------------------------
CREATE OR REPLACE VIEW v_open_lost AS
SELECT * FROM v_report_details WHERE report_type = 'LOST'  AND status IN ('OPEN', 'MATCHED');

CREATE OR REPLACE VIEW v_open_found AS
SELECT * FROM v_report_details WHERE report_type = 'FOUND' AND status IN ('OPEN', 'MATCHED');


-- V4. Category-wise statistics with recovery rate ----------------------
CREATE OR REPLACE VIEW v_category_stats AS
SELECT  c.category_id,
        c.name AS category,
        COUNT(CASE WHEN r.report_type = 'LOST'  THEN 1 END)                         AS lost_count,
        COUNT(CASE WHEN r.report_type = 'FOUND' THEN 1 END)                         AS found_count,
        COUNT(CASE WHEN r.report_type = 'LOST' AND r.status = 'CLAIMED' THEN 1 END) AS recovered,
        COALESCE(ROUND(100 *
              COUNT(CASE WHEN r.report_type = 'LOST' AND r.status = 'CLAIMED' THEN 1 END)
            / NULLIF(COUNT(CASE WHEN r.report_type = 'LOST' THEN 1 END), 0), 1), 0) AS recovery_rate_pct
FROM categories c
LEFT JOIN items   i ON i.category_id = c.category_id
LEFT JOIN reports r ON r.item_id     = i.item_id
GROUP BY c.category_id, c.name;


-- V5. Location hotspots, ranked with a window function -----------------
CREATE OR REPLACE VIEW v_location_hotspots AS
SELECT  l.location_id,
        l.building,
        l.area,
        COUNT(r.report_id)                                   AS total_reports,
        COUNT(CASE WHEN r.report_type = 'LOST'  THEN 1 END)  AS lost_here,
        COUNT(CASE WHEN r.report_type = 'FOUND' THEN 1 END)  AS found_here,
        RANK() OVER (ORDER BY COUNT(r.report_id) DESC)       AS hotspot_rank
FROM locations l
LEFT JOIN reports r ON r.location_id = l.location_id
GROUP BY l.location_id, l.building, l.area;


-- V6. Claims waiting for an admin --------------------------------------
CREATE OR REPLACE VIEW v_pending_claims AS
SELECT  cl.claim_id,
        cl.claimed_at,
        cl.proof_details,
        cl.match_id,
        m.final_score,
        u.user_id   AS claimant_id,
        u.full_name AS claimant_name,
        u.email     AS claimant_email,
        d.report_id AS found_report_id,
        d.title     AS item_title,
        d.description,
        d.identifying_marks,
        d.held_at
FROM claims cl
JOIN users u            ON u.user_id   = cl.claimant_id
JOIN v_report_details d ON d.report_id = cl.found_report_id
LEFT JOIN matches m     ON m.match_id  = cl.match_id
WHERE cl.status = 'PENDING';


-- V7. Match suggestions with both sides of the pair --------------------
CREATE OR REPLACE VIEW v_match_suggestions AS
SELECT  m.match_id,
        m.status,
        m.semantic_score,
        m.rule_score,
        m.final_score,
        m.created_at,
        lo.report_id     AS lost_report_id,
        lo.title         AS lost_title,
        lo.reporter_id   AS lost_owner_id,
        lo.reporter_name AS lost_owner,
        fo.report_id     AS found_report_id,
        fo.title         AS found_title,
        fo.reporter_name AS finder,
        fo.held_at
FROM matches m
JOIN v_report_details lo ON lo.report_id = m.lost_report_id
JOIN v_report_details fo ON fo.report_id = m.found_report_id;


-- V8. Per-user activity summary (correlated sub-queries) ---------------
CREATE OR REPLACE VIEW v_user_activity AS
SELECT  u.user_id,
        u.full_name,
        u.role,
        d.name AS department,
        (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.user_id AND r.report_type = 'LOST')  AS items_lost,
        (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.user_id AND r.report_type = 'FOUND') AS items_found,
        (SELECT COUNT(*) FROM claims  c WHERE c.claimant_id = u.user_id)                           AS claims_made,
        (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.user_id AND r.report_type = 'FOUND'
                                          AND r.status = 'CLAIMED')                                 AS items_returned
FROM users u
LEFT JOIN departments d ON d.department_id = u.department_id;


-- V9. Recent activity feed (UNION of status changes and claims) --------
CREATE OR REPLACE VIEW v_recent_activity AS
SELECT h.changed_at AS at,
       CASE WHEN h.old_status IS NULL
            THEN CONCAT(u.full_name, ' reported a ', LOWER(r.report_type), ' item: ', i.title)
            ELSE CONCAT('"', i.title, '" changed from ', h.old_status, ' to ', h.new_status) END AS text
FROM status_history h
JOIN reports r ON r.report_id = h.report_id
JOIN items i   ON i.item_id = r.item_id
JOIN users u   ON u.user_id = r.reporter_id
UNION ALL
SELECT c.claimed_at, CONCAT(u.full_name, ' claimed found item #', c.found_report_id)
FROM claims c JOIN users u ON u.user_id = c.claimant_id;


-- V10. Popular search terms (from search_log) --------------------------
CREATE OR REPLACE VIEW v_popular_searches AS
SELECT LOWER(query_text) AS term, COUNT(*) AS times, MAX(searched_at) AS last_searched
FROM search_log
GROUP BY LOWER(query_text);


-- V11. Users without sensitive columns (the API never selects password_hash
--      for lists; admins see users through this view)
CREATE OR REPLACE VIEW v_users_public AS
SELECT  u.user_id, u.full_name, u.email, u.phone, u.role, u.account_status,
        u.created_at, u.last_login, d.name AS department,
        (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.user_id) AS reports,
        (SELECT COUNT(*) FROM claims  c WHERE c.claimant_id = u.user_id) AS claims
FROM users u
LEFT JOIN departments d ON d.department_id = u.department_id;
