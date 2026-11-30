import { route, ok } from '@/lib/api';
import { query } from '@/lib/db';
import { oneOf } from '@/lib/validate';

// GET /api/admin/users?role=&status=&q= -> users (no password hashes) + recent logins
export const GET = route(async (req) => {
  const p = req.nextUrl.searchParams;
  const where = [];
  const args = [];
  if (p.get('role')) { where.push('role = ?'); args.push(oneOf(p.get('role'), 'role', ['ADMIN', 'STAFF', 'STUDENT'])); }
  if (p.get('status')) { where.push('account_status = ?'); args.push(oneOf(p.get('status'), 'status', ['ACTIVE', 'BLOCKED'])); }
  if (p.get('q')) { where.push('(full_name LIKE ? OR email LIKE ?)'); const like = `%${p.get('q').slice(0, 50)}%`; args.push(like, like); }
  const users = await query(
    `SELECT * FROM v_users_public ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY FIELD(role, 'ADMIN', 'STAFF', 'STUDENT'), full_name`, args);
  const logins = await query(
    `SELECT la.email, la.success, la.ip_address, la.attempted_at, u.full_name
       FROM login_audit la LEFT JOIN users u ON u.user_id = la.user_id
      ORDER BY la.attempted_at DESC, la.audit_id DESC LIMIT 15`);
  return ok({ users, logins });
}, { roles: ['ADMIN'] });
