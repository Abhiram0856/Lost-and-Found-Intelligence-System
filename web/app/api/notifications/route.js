import { route, ok } from '@/lib/api';
import { query } from '@/lib/db';

// GET /api/notifications -> my notifications (created by triggers)
export const GET = route(async (req, { user }) => {
  const rows = await query(
    `SELECT notification_id, message, link, is_read, created_at FROM notifications
      WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC LIMIT 100`, [user.id]);
  return ok({ rows });
});

// PATCH /api/notifications -> mark all as read
export const PATCH = route(async (req, { user }) => {
  const r = await query('UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND NOT is_read', [user.id]);
  return ok({ updated: r.affectedRows });
});

// DELETE /api/notifications -> delete all READ notifications
export const DELETE = route(async (req, { user }) => {
  const r = await query('DELETE FROM notifications WHERE user_id = ? AND is_read', [user.id]);
  return ok({ deleted: r.affectedRows });
});
