// MySQL access layer for the API routes (mysql2 connection pool).
// Every query uses placeholders (?), so user input is never concatenated into SQL.
import mysql from 'mysql2/promise';
import { env } from './env';

function createPool() {
  return mysql.createPool({
    host: env('DB_HOST', '127.0.0.1'),
    port: Number(env('DB_PORT', '3306')),
    user: env('DB_USER'),
    password: env('DB_PASSWORD'),
    database: env('DB_NAME', 'lost_found'),
    connectionLimit: 10,
    dateStrings: true,          // DATE/DATETIME come back as plain strings
    decimalNumbers: true,
    multipleStatements: false,  // one statement per call (defence against SQL injection)
  });
}

// created on first use; kept across hot reloads in development
function getPool() {
  return globalThis.__lfPool ?? (globalThis.__lfPool = createPool());
}

export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

// for statements execute() cannot prepare (e.g. CALL with OUT @vars, IN lists)
export async function raw(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

// CALL a procedure that has OUT parameters on ONE connection, then read them.
// callWithOut('CALL sp_x(?, @out)', [1], ['@out'])  ->  { '@out': value }
export async function callWithOut(callSql, params, outVars) {
  const conn = await getPool().getConnection();
  try {
    await conn.query(callSql, params);
    const [rows] = await conn.query('SELECT ' + outVars.join(', '));
    return rows[0];
  } finally {
    conn.release();
  }
}

// Runs fn(conn) inside START TRANSACTION ... COMMIT / ROLLBACK
export async function transaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// Turns MySQL errors (CHECK, FK, UNIQUE, SIGNAL from triggers) into readable messages
export function sqlMessage(e) {
  if (!e || !e.code) return null;
  if (e.sqlState === '45000') return e.sqlMessage;                       // SIGNAL in trigger/procedure
  if (e.code === 'ER_DUP_ENTRY') {
    if (e.sqlMessage.includes('email')) return 'An account with this e-mail already exists';
    if (e.sqlMessage.includes('uq_claim_once')) return 'You have already claimed this item';
    if (e.sqlMessage.includes('approved')) return 'This item already has an approved claim';
    return 'Duplicate value: ' + e.sqlMessage;
  }
  if (e.code === 'ER_CHECK_CONSTRAINT_VIOLATED') return 'Rejected by database rule: ' + e.sqlMessage;
  if (e.code === 'ER_ROW_IS_REFERENCED_2' || e.code === 'ER_ROW_IS_REFERENCED') return 'This record is still referenced by other records and cannot be deleted';
  if (e.code === 'ER_NO_REFERENCED_ROW_2' || e.code === 'ER_NO_REFERENCED_ROW') return 'A referenced record does not exist';
  if (e.code === 'ER_DATA_TOO_LONG') return 'A value is too long: ' + e.sqlMessage;
  if (e.code === 'ER_TRUNCATED_WRONG_VALUE' || e.code === 'ER_WRONG_VALUE') return 'Invalid value: ' + e.sqlMessage;
  return null;
}
