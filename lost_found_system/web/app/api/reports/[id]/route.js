import { route, body, ok, intParam, HttpError } from '@/lib/api';
import { query, one } from '@/lib/db';
import { aiSafe } from '@/lib/ai';
import { str, oneOf } from '@/lib/validate';

// GET /api/reports/:id -> report + tags + matches + history + claims + live vector preview
export const GET = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  const r = await one('SELECT * FROM v_report_details WHERE report_id = ?', [id]);
  if (!r) throw new HttpError(404, 'Report not found');
  const side = r.report_type === 'LOST' ? 'lost_report_id' : 'found_report_id';
  const privileged = user.role !== 'STUDENT';

  const [tags, matches, history, claims] = await Promise.all([
    query(`SELECT t.name FROM tags t JOIN item_tags it ON it.tag_id = t.tag_id
            WHERE it.item_id = ? ORDER BY t.name`, [r.item_id]),
    query(`SELECT * FROM v_match_suggestions WHERE ${side} = ? ORDER BY final_score DESC`, [id]),
    query('SELECT * FROM status_history WHERE report_id = ? ORDER BY changed_at, history_id', [id]),
    r.report_type === 'FOUND'
      ? query(`SELECT c.claim_id, c.claimant_id, c.status, c.claimed_at, c.reviewed_at, c.review_note,
                      u.full_name AS claimant_name,
                      IF(? OR c.claimant_id = ?, c.proof_details, NULL) AS proof_details
                 FROM claims c JOIN users u ON u.user_id = c.claimant_id
                WHERE c.found_report_id = ? ORDER BY c.claimed_at`, [privileged, user.id, id])
      : [],
  ]);

  // live candidates straight from the vector DB (not stored)
  let preview = [];
  let aiWarning = null;
  if (r.status === 'OPEN') {
    const res = await aiSafe(`/reports/${id}/preview`);
    if (res.ok && res.data.candidates.length) {
      const otherIds = res.data.candidates.map((c) => (r.report_type === 'LOST' ? c.found_id : c.lost_id));
      const others = await query(
        `SELECT report_id, title, location, event_date FROM v_report_details
          WHERE report_id IN (${otherIds.map(() => '?').join(',')})`, otherIds);
      const byId = Object.fromEntries(others.map((o) => [o.report_id, o]));
      preview = res.data.candidates.map((c) => ({
        ...c, other: byId[r.report_type === 'LOST' ? c.found_id : c.lost_id] || null,
      }));
    } else if (!res.ok) aiWarning = res.error;
  }
  const canEdit = r.reporter_id === user.id || user.role === 'ADMIN';
  return ok({ report: r, tags, matches, history, claims, preview, aiWarning, canEdit });
});

// PATCH /api/reports/:id -> edit the item description (reporter/admin, OPEN only)
//                           or close the report (admin): { status: 'CLOSED' }
export const PATCH = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  const b = await body(req);
  const r = await one('SELECT reporter_id, status FROM reports WHERE report_id = ?', [id]);
  if (!r) throw new HttpError(404, 'Report not found');

  if (b.status) {
    if (user.role !== 'ADMIN') throw new HttpError(403, 'Only admins can change the status');
    const status = oneOf(b.status, 'status', ['CLOSED', 'OPEN']);
    const res = await query(
      `UPDATE reports SET status = ? WHERE report_id = ? AND status IN ('OPEN', 'EXPIRED', 'CLOSED')`,
      [status, id]);
    if (!res.affectedRows) throw new HttpError(400, 'Matched or claimed reports cannot be changed here');
    return ok({ ok: true });
  }

  if (r.reporter_id !== user.id && user.role !== 'ADMIN') throw new HttpError(403, 'Only the reporter can edit');
  if (r.status !== 'OPEN') throw new HttpError(400, 'Only OPEN reports can be edited');
  // UPDATE with a JOIN: the item row behind the report
  await query(
    `UPDATE items i JOIN reports r ON r.item_id = i.item_id
        SET i.title = ?, i.description = ?, i.color = ?, i.brand = ?, i.identifying_marks = ?
      WHERE r.report_id = ?`,
    [str(b.title, 'Title', { min: 3, max: 100 }), str(b.description, 'Description', { min: 10, max: 2000 }),
     str(b.color, 'Colour', { max: 40, required: false }), str(b.brand, 'Brand', { max: 50, required: false }),
     str(b.identifying_marks, 'Identifying marks', { max: 1000, required: false }), id]);
  // keep the vector DB in sync with the new text and re-run matching
  const m = await aiSafe(`/reports/${id}/index`, { method: 'POST' });
  return ok({ ok: true, matches_stored: m.ok ? m.data.stored : 0, warning: m.ok ? null : m.error });
});

// DELETE /api/reports/:id -> sp_delete_report (transaction, permission + state checks in SQL)
export const DELETE = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  await query('CALL sp_delete_report(?, ?)', [id, user.id]);
  await aiSafe(`/reports/${id}`, { method: 'DELETE' });   // remove the vector as well
  return ok({ deleted: id });
});
