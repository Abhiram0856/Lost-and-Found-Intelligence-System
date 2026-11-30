import { route, body, ok, HttpError } from '@/lib/api';
import { query, callWithOut } from '@/lib/db';
import { ai } from '@/lib/ai';
import { oneOf } from '@/lib/validate';

// POST /api/admin/maintenance { action: 'expire' | 'refresh' | 'reindex', days? }
export const POST = route(async (req) => {
  const b = await body(req);
  const action = oneOf(b.action, 'action', ['expire', 'refresh', 'reindex']);
  if (action === 'expire') {
    const days = Math.min(365, Math.max(7, Number(b.days) || 60));
    const out = await callWithOut('CALL sp_expire_stale_reports(?, @expired)', [days], ['@expired']);
    return ok({ message: `sp_expire_stale_reports(${days}) expired ${out['@expired']} report(s).` });
  }
  if (action === 'refresh') {
    await query('CALL sp_refresh_monthly_trends()');
    return ok({ message: 'monthly_trends rebuilt by sp_refresh_monthly_trends().' });
  }
  try {
    const r = await ai('/reindex', { method: 'POST', timeoutMs: 300000 });
    return ok({ message: `ChromaDB rebuilt from MySQL: ${r.indexed} reports indexed, ${r.new_matches} new match suggestion(s).` });
  } catch (e) {
    throw new HttpError(503, 'AI service unavailable: ' + e.message);
  }
}, { roles: ['ADMIN'] });
