import { route, ok } from '@/lib/api';
import { query } from '@/lib/db';

// GET /api/lookups -> categories (with full path from fn_category_path) and locations
export const GET = route(async () => {
  const [categories, locations] = await Promise.all([
    query('SELECT category_id, name, parent_id, fn_category_path(category_id) AS path FROM categories ORDER BY path'),
    query(`SELECT location_id, CONCAT(building, ' - ', area) AS name, building, is_collection_point
             FROM locations ORDER BY building, area`),
  ]);
  return ok({ categories, locations });
});
