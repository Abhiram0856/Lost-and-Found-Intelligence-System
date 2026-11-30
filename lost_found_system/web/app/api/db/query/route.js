import { route, ok, HttpError } from '@/lib/api';
import { raw } from '@/lib/db';
import { loadShowcaseQueries } from '@/lib/showcase';

// GET /api/db/query?i=3 -> runs showcase query #i from database/05_queries.sql.
// Only these fixed, read-only queries can be run; no SQL text is accepted from the browser.
export const GET = route(async (req) => {
  const i = Number(req.nextUrl.searchParams.get('i'));
  const queries = loadShowcaseQueries();
  if (!Number.isInteger(i) || i < 0 || i >= queries.length) throw new HttpError(400, 'Unknown query');
  const started = performance.now();
  const rows = await raw(queries[i].sql);
  const ms = Math.round(performance.now() - started);
  const columns = rows.length ? Object.keys(rows[0]) : [];
  return ok({ title: queries[i].title, columns, rows, ms });
}, { roles: ['ADMIN', 'STAFF'] });
