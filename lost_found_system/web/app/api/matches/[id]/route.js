import { route, body, ok, intParam, HttpError } from '@/lib/api';
import { one, query } from '@/lib/db';
import { oneOf } from '@/lib/validate';

// PATCH /api/matches/:id { action: 'confirm' | 'reject' }
// Only the owner of the lost item (or an admin) decides.
export const PATCH = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  const action = oneOf((await body(req)).action, 'action', ['confirm', 'reject']);
  const m = await one('SELECT lost_owner_id, status FROM v_match_suggestions WHERE match_id = ?', [id]);
  if (!m) throw new HttpError(404, 'Match not found');
  if (m.lost_owner_id !== user.id && user.role !== 'ADMIN')
    throw new HttpError(403, 'Only the owner of the lost item can confirm or reject a match');

  if (action === 'confirm') {
    // procedure confirms + rejects competing suggestions; trigger marks both reports MATCHED
    await query('CALL sp_confirm_match(?)', [id]);
  } else {
    const r = await query(`UPDATE matches SET status = 'REJECTED' WHERE match_id = ? AND status = 'SUGGESTED'`, [id]);
    if (!r.affectedRows) throw new HttpError(400, 'Only suggested matches can be rejected');
  }
  return ok({ ok: true });
});
