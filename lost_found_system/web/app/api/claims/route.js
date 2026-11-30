import { route, body, ok } from '@/lib/api';
import { query } from '@/lib/db';
import { int, str } from '@/lib/validate';

// GET /api/claims -> admins/staff: pending queue + reviewed; students: their own claims
export const GET = route(async (req, { user }) => {
  const mine = await query(
    `SELECT c.claim_id, c.status, c.claimed_at, c.reviewed_at, c.review_note, c.found_report_id,
            i.title, CONCAT(h.building, ' - ', h.area) AS held_at
       FROM claims c
       JOIN reports r ON r.report_id = c.found_report_id
       JOIN items i   ON i.item_id   = r.item_id
       LEFT JOIN locations h ON h.location_id = r.held_at_location_id
      WHERE c.claimant_id = ? ORDER BY c.claimed_at DESC`, [user.id]);
  if (user.role === 'STUDENT') return ok({ mine, pending: [], reviewed: [] });

  const [pending, reviewed] = await Promise.all([
    // window function: how many claims compete for the same found item
    query(`SELECT *, COUNT(*) OVER (PARTITION BY found_report_id) AS competing
             FROM v_pending_claims ORDER BY claimed_at`),
    query(`SELECT c.claim_id, c.status, c.reviewed_at, c.review_note, c.found_report_id,
                  u.full_name AS claimant_name, a.full_name AS reviewer, i.title
             FROM claims c
             JOIN users u      ON u.user_id   = c.claimant_id
             LEFT JOIN users a ON a.user_id   = c.reviewed_by
             JOIN reports r    ON r.report_id = c.found_report_id
             JOIN items i      ON i.item_id   = r.item_id
            WHERE c.status <> 'PENDING'
            ORDER BY c.reviewed_at DESC LIMIT 25`),
  ]);
  return ok({ mine, pending, reviewed });
});

// POST /api/claims { found_report_id, match_id?, proof_details }
// The trigger trg_claims_validate rejects invalid claims; trg_claims_notify_admins alerts admins.
export const POST = route(async (req, { user }) => {
  const b = await body(req);
  const r = await query(
    'INSERT INTO claims (found_report_id, claimant_id, match_id, proof_details) VALUES (?, ?, ?, ?)',
    [int(b.found_report_id, 'Found report'), user.id, int(b.match_id, 'Match', { required: false }),
     str(b.proof_details, 'Proof of ownership', { min: 10, max: 2000 })]);
  return ok({ claim_id: r.insertId }, 201);
});
