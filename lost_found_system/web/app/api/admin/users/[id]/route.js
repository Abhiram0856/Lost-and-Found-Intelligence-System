import { route, body, ok, intParam, HttpError } from '@/lib/api';
import { query } from '@/lib/db';
import { oneOf } from '@/lib/validate';

// PATCH /api/admin/users/:id { role?, account_status? }
// The trigger trg_users_guard_update keeps at least one active admin.
export const PATCH = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  const b = await body(req);
  const sets = [];
  const args = [];
  if (b.role) { sets.push('role = ?'); args.push(oneOf(b.role, 'role', ['ADMIN', 'STAFF', 'STUDENT'])); }
  if (b.account_status) {
    if (id === user.id) throw new HttpError(400, 'You cannot block your own account');
    sets.push('account_status = ?'); args.push(oneOf(b.account_status, 'status', ['ACTIVE', 'BLOCKED']));
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  const r = await query(`UPDATE users SET ${sets.join(', ')} WHERE user_id = ?`, [...args, id]);
  if (!r.affectedRows) throw new HttpError(404, 'User not found');
  return ok({ ok: true });
}, { roles: ['ADMIN'] });

// DELETE /api/admin/users/:id -> only users with no reports/claims (foreign keys RESTRICT)
export const DELETE = route(async (req, { user, params }) => {
  const id = intParam(params.id);
  if (id === user.id) throw new HttpError(400, 'You cannot delete your own account');
  const r = await query('DELETE FROM users WHERE user_id = ?', [id]);
  if (!r.affectedRows) throw new HttpError(404, 'User not found');
  return ok({ deleted: id });
}, { roles: ['ADMIN'] });
