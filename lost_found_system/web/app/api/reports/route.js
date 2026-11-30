import { route, body, ok, HttpError } from '@/lib/api';
import { query, one, callWithOut } from '@/lib/db';
import { aiSafe } from '@/lib/ai';
import { str, oneOf, int, date } from '@/lib/validate';

const SORTS = {
  newest: 'reported_at DESC, report_id DESC',
  oldest: 'reported_at ASC, report_id ASC',
  event: 'event_date DESC, report_id DESC',
  title: 'title ASC',
};

// GET /api/reports?type=&status=&category=&location=&q=&mine=1&sort=&page=
export const GET = route(async (req, { user }) => {
  const p = req.nextUrl.searchParams;
  const where = [];
  const args = [];
  if (p.get('type')) { where.push('report_type = ?'); args.push(oneOf(p.get('type'), 'type', ['LOST', 'FOUND'])); }
  if (p.get('status')) {
    where.push('status = ?');
    args.push(oneOf(p.get('status'), 'status', ['OPEN', 'MATCHED', 'CLAIMED', 'CLOSED', 'EXPIRED']));
  }
  if (p.get('category')) {
    // the chosen category and all of its sub-categories (recursive CTE)
    where.push(`category_id IN (WITH RECURSIVE t AS (
                   SELECT category_id FROM categories WHERE category_id = ?
                   UNION ALL SELECT c.category_id FROM categories c JOIN t ON c.parent_id = t.category_id)
                 SELECT category_id FROM t)`);
    args.push(int(p.get('category'), 'category'));
  }
  if (p.get('location')) { where.push('location_id = ?'); args.push(int(p.get('location'), 'location')); }
  if (p.get('mine') === '1') { where.push('reporter_id = ?'); args.push(user.id); }
  const q = (p.get('q') || '').trim().slice(0, 100);
  if (q) {
    // keyword search through the FULLTEXT index on items
    where.push(`item_id IN (SELECT item_id FROM items
                            WHERE MATCH(title, description, color, brand) AGAINST (? IN NATURAL LANGUAGE MODE))`);
    args.push(q);
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const order = SORTS[p.get('sort')] || SORTS.newest;
  const pageSize = 15;
  const page = Math.max(1, Number(p.get('page')) || 1);

  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM v_report_details ${whereSql}`, args);
  const rows = await query(
    `SELECT report_id, report_type, status, title, category, category_path, location, event_date,
            reporter_name, reporter_id, days_since_event, reward_amount
       FROM v_report_details ${whereSql}
      ORDER BY ${order}
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, args);
  return ok({ rows, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) });
});

// POST /api/reports -> sp_create_report() + index in ChromaDB + hybrid matching
export const POST = route(async (req, { user }) => {
  const b = await body(req);
  const type = oneOf(b.report_type, 'Report type', ['LOST', 'FOUND']);
  const tags = (typeof b.tags === 'string' ? b.tags : '')
    .split(/[,\s]+/).map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 10)
    .map((t) => t.slice(0, 30)).join(',');
  const reward = type === 'LOST' ? Number(b.reward_amount || 0) : 0;
  if (!(reward >= 0 && reward <= 100000)) throw new HttpError(400, 'Reward must be between 0 and 100000');
  const heldAt = type === 'FOUND' ? int(b.held_at_location_id, 'Kept at') : null;

  const out = await callWithOut(
    'CALL sp_create_report(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, @rid)',
    [user.id, type, int(b.category_id, 'Category'),
     str(b.title, 'Title', { min: 3, max: 100 }),
     str(b.description, 'Description', { min: 10, max: 2000 }),
     str(b.color, 'Colour', { max: 40, required: false }),
     str(b.brand, 'Brand', { max: 50, required: false }),
     str(b.identifying_marks, 'Identifying marks', { max: 1000, required: false }),
     int(b.location_id, 'Location'), date(b.event_date, 'Date'), reward, heldAt, tags],
    ['@rid']);
  const reportId = out['@rid'];

  // vector DB: embed the new report and look for matches (the trigger notifies the owner)
  const matched = await aiSafe(`/reports/${reportId}/index`, { method: 'POST' });
  return ok({
    report_id: reportId,
    matches_stored: matched.ok ? matched.data.stored : 0,
    warning: matched.ok ? null : matched.error,
  }, 201);
});
