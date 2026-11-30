import { route, ok } from '@/lib/api';
import { query, one } from '@/lib/db';

// GET /api/dashboard -> everything the dashboard shows, computed in MySQL
export const GET = route(async (req, { user }) => {
  const [totals, hotspots, categories, recent, activity, popular, trends, mine] = await Promise.all([
    one(`SELECT SUM(report_type = 'LOST')                         AS lost,
                SUM(report_type = 'FOUND')                        AS found,
                SUM(status IN ('OPEN', 'MATCHED'))               AS open_reports,
                SUM(report_type = 'LOST' AND status = 'CLAIMED')  AS recovered,
                ROUND(100 * SUM(report_type = 'LOST' AND status = 'CLAIMED')
                          / NULLIF(SUM(report_type = 'LOST'), 0), 1) AS recovery_rate,
                (SELECT COUNT(*) FROM matches WHERE status = 'SUGGESTED') AS suggestions,
                (SELECT COUNT(*) FROM claims  WHERE status = 'PENDING')   AS pending_claims
           FROM reports`),
    query('SELECT * FROM v_location_hotspots WHERE hotspot_rank <= 5 ORDER BY hotspot_rank, building'),
    query(`SELECT * FROM v_category_stats WHERE lost_count + found_count > 0
            ORDER BY lost_count + found_count DESC, category LIMIT 6`),
    query(`SELECT report_id, report_type, status, title, location, event_date
             FROM v_report_details ORDER BY reported_at DESC, report_id DESC LIMIT 8`),
    query('SELECT * FROM v_recent_activity ORDER BY at DESC LIMIT 8'),
    query('SELECT * FROM v_popular_searches ORDER BY times DESC, last_searched DESC LIMIT 5'),
    query(`SELECT DATE_FORMAT(month, '%b %Y') AS label, month, report_type, reports, resolved
             FROM monthly_trends ORDER BY month, report_type`),
    one(`SELECT
           (SELECT COUNT(*) FROM reports WHERE reporter_id = ? AND status IN ('OPEN','MATCHED')) AS my_open,
           (SELECT COUNT(*) FROM claims  WHERE claimant_id = ? AND status = 'PENDING')          AS my_pending_claims,
           (SELECT COUNT(*) FROM v_match_suggestions WHERE lost_owner_id = ? AND status = 'SUGGESTED') AS my_suggestions`,
        [user.id, user.id, user.id]),
  ]);
  return ok({ totals, hotspots, categories, recent, activity, popular, trends, mine });
});
