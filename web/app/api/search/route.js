import { route, ok } from '@/lib/api';
import { query } from '@/lib/db';
import { aiSafe } from '@/lib/ai';
import { oneOf } from '@/lib/validate';

// GET /api/search?q=..&type=FOUND
// Runs the same text through MySQL FULLTEXT (keywords) and ChromaDB (meaning).
export const GET = route(async (req, { user }) => {
  const p = req.nextUrl.searchParams;
  const q = (p.get('q') || '').trim().slice(0, 200);
  const type = oneOf(p.get('type') || 'FOUND', 'type', ['LOST', 'FOUND']);
  if (!q) return ok({ keyword: [], semantic: [] });

  const keyword = await query(
    `SELECT d.report_id, d.title, d.status, d.location, d.event_date, d.category,
            ROUND(MATCH(i.title, i.description, i.color, i.brand) AGAINST (?), 4) AS score
       FROM v_report_details d JOIN items i ON i.item_id = d.item_id
      WHERE MATCH(i.title, i.description, i.color, i.brand) AGAINST (?) AND d.report_type = ?
      ORDER BY score DESC LIMIT 8`, [q, q, type]);

  let semantic = [];
  const res = await aiSafe(`/search?q=${encodeURIComponent(q)}&type=${type}&k=8`);
  if (res.ok && res.data.hits.length) {
    const ids = res.data.hits.map((h) => h.report_id);
    const rows = await query(
      `SELECT report_id, title, status, location, event_date, category FROM v_report_details
        WHERE report_id IN (${ids.map(() => '?').join(',')})`, ids);
    const byId = Object.fromEntries(rows.map((r) => [r.report_id, r]));
    semantic = res.data.hits.filter((h) => byId[h.report_id])
      .map((h) => ({ ...byId[h.report_id], similarity: h.similarity }));
  }
  await query('INSERT INTO search_log (user_id, query_text, result_count) VALUES (?, ?, ?)',
    [user.id, q, keyword.length]);
  return ok({ keyword, semantic, aiWarning: res.ok ? null : res.error });
});
