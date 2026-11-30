"""One-command setup for both databases (MySQL + ChromaDB).

    python setup_db.py            # create DB, load schema + sample data, create the app's
                                  # MySQL account, build the vector index, run matching
    python setup_db.py --reindex  # only rebuild the ChromaDB index from MySQL and re-match

Uses MYSQL_ADMIN_USER / MYSQL_ADMIN_PASSWORD from .env only for the setup.
The applications then connect as DB_USER (least privilege: SELECT, INSERT,
UPDATE, DELETE, EXECUTE on lost_found only).
"""
import os
import sys

import config
from services import sql_db

ADMIN_USER = os.getenv("MYSQL_ADMIN_USER", "root")
ADMIN_PASSWORD = config.required("MYSQL_ADMIN_PASSWORD")

SQL_FILES = ["01_schema.sql", "02_functions_triggers.sql", "03_views.sql", "04_sample_data.sql"]


def split_sql(text):
    """Split a .sql file into statements, honouring the mysql client's DELIMITER
    command, quoted strings and comments (the server itself does not understand DELIMITER)."""
    statements, delim, start, i, quote = [], ";", 0, 0, None
    n = len(text)
    while i < n:
        ch = text[i]
        if quote:
            if ch == "\\":
                i += 1
            elif ch == quote:
                quote = None
        elif ch in ("'", '"', "`"):
            quote = ch
        elif text.startswith("--", i) or ch == "#":
            i = text.find("\n", i)
            if i == -1:
                break
        elif text.startswith("/*", i):
            i = text.find("*/", i) + 1
        elif (text[i - 1] if i else "\n") == "\n" and text[i:i + 10].upper() == "DELIMITER ":
            if _has_code(text[start:i]):
                statements.append(text[start:i].strip())
            eol = text.find("\n", i)
            eol = n if eol == -1 else eol
            delim = text[i + 10:eol].strip()
            start = i = eol
        elif text.startswith(delim, i):
            stmt = text[start:i].strip()
            if _has_code(stmt):
                statements.append(stmt)
            i += len(delim)
            start = i
            continue
        i += 1
    if _has_code(text[start:]):
        statements.append(text[start:].strip())
    return statements


def _has_code(stmt):
    return any(l.strip() and not l.strip().startswith("--") for l in stmt.splitlines())


def load_sql():
    conn = sql_db.connect(database=None, autocommit=True, user=ADMIN_USER, password=ADMIN_PASSWORD)
    with conn.cursor() as cur:
        for name in SQL_FILES:
            path = os.path.join(config.PROJECT_DIR, "database", name)
            with open(path, encoding="utf-8") as fh:
                for stmt in split_sql(fh.read()):
                    cur.execute(stmt)
                    if cur.description:
                        cur.fetchall()
                    while cur.nextset():
                        pass
            print(f"[mysql]    loaded {name}")
        create_app_user(cur)
    conn.close()


def create_app_user(cur):
    """Create the least-privilege account the apps use. MySQL stores its password
    as a caching_sha2 hash; the plain value lives only in the .env file."""
    if config.DB_USER == ADMIN_USER:
        print("[mysql]    DB_USER is the admin account; skipping app-user creation")
        return
    for host in ("localhost", "127.0.0.1", "::1"):
        cur.execute("CREATE USER IF NOT EXISTS %s@%s IDENTIFIED BY %s",
                    (config.DB_USER, host, config.DB_PASSWORD))
        cur.execute("ALTER USER %s@%s IDENTIFIED BY %s", (config.DB_USER, host, config.DB_PASSWORD))
        cur.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON `{config.DB_NAME}`.* TO %s@%s",
                    (config.DB_USER, host))
    print(f"[mysql]    app account '{config.DB_USER}' ready (SELECT, INSERT, UPDATE, DELETE, EXECUTE)")


def build_vectors_and_match():
    from services import matching

    n = matching.rebuild_index()
    print(f"[chromadb] indexed {n} reports into collection '{config.CHROMA_COLLECTION}'")
    created = matching.run_all()
    print(f"[matching] stored {created} new match suggestions")


if __name__ == "__main__":
    if "--reindex" not in sys.argv:
        load_sql()
    build_vectors_and_match()
    print("Done. Start the AI service with:  python app.py   and the website with:  cd ..\\web  &&  npm run dev")
