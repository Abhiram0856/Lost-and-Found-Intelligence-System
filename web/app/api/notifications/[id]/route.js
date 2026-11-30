import { route, ok, intParam, HttpError } from '@/lib/api';
import { query } from '@/lib/db';

// DELETE /api/notifications/:id -> delete one of my notifications
export const DELETE = route(async (req, { user, params }) => {
  const r = await query('DELETE FROM notifications WHERE notification_id = ? AND user_id = ?',
    [intParam(params.id), user.id]);
  if (!r.affectedRows) throw new HttpError(404, 'Notification not found');
  return ok({ deleted: true });
});
