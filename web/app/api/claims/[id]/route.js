import { route, body, ok, intParam, HttpError } from '@/lib/api';
import { query } from '@/lib/db';
import { str } from '@/lib/validate';

// PATCH /api/claims/:id { approve: true|false, note } -> sp_review_claim (transaction, admins only)
export const PATCH = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  const b = await body(req);
  if (typeof b.approve !== 'boolean') throw new HttpError(400, 'approve must be true or false');
  await query('CALL sp_review_claim(?, ?, ?, ?)',
    [id, user.id, b.approve, str(b.note, 'Note', { max: 500, required: false })]);
  return ok({ ok: true });
}, { roles: ['ADMIN'] });

// DELETE /api/claims/:id -> the claimant withdraws a PENDING claim
export const DELETE = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  const r = await query(`DELETE FROM claims WHERE claim_id = ? AND claimant_id = ? AND status = 'PENDING'`,
    [id, user.id]);
  if (!r.affectedRows) throw new HttpError(400, 'Only your own pending claims can be withdrawn');
  return ok({ deleted: id });
});
