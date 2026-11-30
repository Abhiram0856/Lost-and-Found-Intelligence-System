import { route, ok } from '@/lib/api';
import { one } from '@/lib/db';

// GET /api/auth/me -> current user (from the JWT) + unread notification count
export const GET = route(async (req, { user }) => {
  const row = await one(
    `SELECT u.*, (SELECT COUNT(*) FROM notifications n WHERE n.user_id = u.user_id AND NOT n.is_read) AS unread
       FROM v_users_public u WHERE u.user_id = ?`, [user.id]);
  return ok({ user: row });
});
