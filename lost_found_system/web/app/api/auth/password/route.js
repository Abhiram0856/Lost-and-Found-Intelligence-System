import bcrypt from 'bcryptjs';
import { route, body, ok, HttpError } from '@/lib/api';
import { one, query } from '@/lib/db';
import { password as vPassword, str } from '@/lib/validate';

// PATCH /api/auth/password { current, next }
export const PATCH = route(async (req, { user }) => {
  const b = await body(req);
  const current = str(b.current, 'Current password', { max: 200 });
  const next = vPassword(b.next);
  const row = await one('SELECT password_hash FROM users WHERE user_id = ?', [user.id]);
  if (!row || !(await bcrypt.compare(current, row.password_hash)))
    throw new HttpError(400, 'Current password is wrong');
  await query('UPDATE users SET password_hash = ? WHERE user_id = ?', [await bcrypt.hash(next, 10), user.id]);
  return ok({ ok: true });
});
