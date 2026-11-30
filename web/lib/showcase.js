// Loads the "-- @query" blocks from database/05_queries.sql so the Database
// page can show and run exactly the queries that are in the lab record.
import fs from 'node:fs';
import path from 'node:path';

export function loadShowcaseQueries() {
  const file = path.join(process.cwd(), '..', 'database', '05_queries.sql');
  let text = fs.readFileSync(file, 'utf8');
  text = text.split('--  DEMONSTRATIONS')[0];
  return text.split(/^-- @query /m).slice(1).map((block) => {
    const nl = block.indexOf('\n');
    const sql = block.slice(nl + 1).replace(/[-=\s]+$/g, '').trim().replace(/;\s*$/, '');
    return { title: block.slice(0, nl).trim(), sql };
  });
}
