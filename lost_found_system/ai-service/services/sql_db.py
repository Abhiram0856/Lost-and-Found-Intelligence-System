"""MySQL access layer (database #1: relational, source of truth)."""
from contextlib import contextmanager

import pymysql
import pymysql.cursors

import config


def connect(database=config.DB_NAME, autocommit=False, user=None, password=None):
    return pymysql.connect(host=config.DB_HOST, port=config.DB_PORT,
                           user=user or config.DB_USER,
                           password=config.DB_PASSWORD if password is None else password,
                           database=database, charset="utf8mb4", autocommit=autocommit)


@contextmanager
def connection():
    """Yield a connection; commit on success, roll back on error."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def query(sql, params=None):
    """Run a statement and return all rows as dicts (empty list if no result set)."""
    with connection() as conn:
        with conn.cursor(pymysql.cursors.DictCursor) as cur:
            cur.execute(sql, params)
            return list(cur.fetchall()) if cur.description else []


def query_one(sql, params=None):
    rows = query(sql, params)
    return rows[0] if rows else None


def scalar(sql, params=None):
    row = query_one(sql, params)
    return next(iter(row.values())) if row else None


def call_with_out(call_sql, params, out_vars):
    """CALL a procedure that has OUT parameters (passed as @variables) and return them.

    Example: call_with_out("CALL sp_expire_stale_reports(%s, @n)", (60,), ["@n"])
    """
    with connection() as conn:
        with conn.cursor(pymysql.cursors.DictCursor) as cur:
            cur.execute(call_sql, params)
            cur.execute("SELECT " + ", ".join(out_vars))
            return cur.fetchone()


def error_message(exc):
    """Readable message from a MySQL error (e.g. SIGNAL in a trigger)."""
    if len(exc.args) >= 2:
        return str(exc.args[1])
    return str(exc)


Error = pymysql.MySQLError
