import { route, ok } from '@/lib/api';
import { query } from '@/lib/db';
import { aiSafe } from '@/lib/ai';
import { loadShowcaseQueries } from '@/lib/showcase';

const TABLES = ['departments', 'users', 'categories', 'locations', 'items', 'reports', 'tags', 'item_tags',
  'matches', 'claims', 'status_history', 'notifications', 'search_log', 'monthly_trends', 'login_audit'];

// GET /api/db/overview -> exact row counts, DB objects, vector DB status, showcase queries
export const GET = route(async () => {
  const counts = await query(TABLES.map((t) => `SELECT '${t}' AS table_name, COUNT(*) AS row_count FROM ${t}`).join(' UNION ALL '));
  const objects = await query(
    `SELECT 'VIEW' AS kind, table_name AS name FROM information_schema.views WHERE table_schema = DATABASE()
     UNION ALL
     SELECT routine_type, routine_name FROM information_schema.routines WHERE routine_schema = DATABASE()
     UNION ALL
     SELECT 'INDEX', CONCAT(table_name, '.', index_name) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND index_name <> 'PRIMARY' AND seq_in_index = 1
     ORDER BY 1, 2`);
  const constraints = await query(
    `SELECT constraint_type AS kind, COUNT(*) AS n FROM information_schema.table_constraints
      WHERE table_schema = DATABASE() GROUP BY constraint_type ORDER BY constraint_type`);
  const [health, sample] = await Promise.all([aiSafe('/health'), aiSafe('/vectors/sample?limit=4')]);
  const queries = loadShowcaseQueries().map((q, i) => ({ index: i, title: q.title, sql: q.sql }));
  return ok({
    counts, objects, constraints, queries,
    vector: health.ok ? health.data : null,
    vectorSample: sample.ok ? sample.data.records : [],
    aiWarning: health.ok ? null : health.error,
  });
}, { roles: ['ADMIN', 'STAFF'] });
