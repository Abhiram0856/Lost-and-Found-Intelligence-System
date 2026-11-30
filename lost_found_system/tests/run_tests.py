"""End-to-end test cases for the Lost and Found Intelligence System.

Runs against the live system (website API + AI service + MySQL) and writes
the results to docs/TEST_RESULTS.md.

    1. python ai-service/setup_db.py      (fresh sample data; the tests change data)
    2. start the AI service and the website
    3. python tests/run_tests.py
    4. python ai-service/setup_db.py      (optional: reset the demo data again)
"""
import datetime
import os
import sys
import time

import pymysql
import requests
from dotenv import load_dotenv

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(ROOT, ".env"))
WEB = os.getenv("TEST_BASE_URL", "http://localhost:3000")
AI = os.getenv("AI_SERVICE_URL", "http://127.0.0.1:5001")

ADMIN = ("lakshmi.admin@college.edu", "Admin@123")
STAFF = ("anitha.cse@college.edu", "Staff@123")
ARJUN = ("arjun.v@student.college.edu", "Student@123")      # user 5
PRIYA = ("priya.s@student.college.edu", "Student@123")      # user 6
KARTHIK = ("karthik.r@student.college.edu", "Student@123")  # user 7 (lost calculator #29)
DIVYA = ("divya.s@student.college.edu", "Student@123")      # user 10 (found earbuds #17)
RAHUL = ("rahul.n@student.college.edu", "Student@123")      # user 11
HARIKA = ("harika.c@student.college.edu", "Student@123")    # user 15

results = []
TODAY = datetime.date.today()


def db():
    return pymysql.connect(host=os.getenv("DB_HOST", "127.0.0.1"), port=int(os.getenv("DB_PORT", 3306)),
                           user=os.environ["DB_USER"], password=os.environ["DB_PASSWORD"],
                           database=os.getenv("DB_NAME", "lost_found"), autocommit=True,
                           cursorclass=pymysql.cursors.DictCursor)


def sql(statement, params=None):
    with db() as conn, conn.cursor() as cur:
        cur.execute(statement, params)
        return cur.fetchall() if cur.description else cur.rowcount


def sql_error(statement, params=None):
    try:
        sql(statement, params)
        return None
    except pymysql.MySQLError as e:
        return f"{e.args[0]}: {e.args[1]}"


def login(creds):
    s = requests.Session()
    r = s.post(f"{WEB}/api/auth/login", json={"email": creds[0], "password": creds[1]})
    assert r.status_code == 200, f"login failed for {creds[0]}: {r.text}"
    return s


def check(tid, area, name, expected, fn):
    """fn returns (passed: bool, actual: str)."""
    try:
        passed, actual = fn()
    except Exception as e:  # noqa: BLE001
        passed, actual = False, f"exception: {e}"
    results.append((tid, area, name, expected, str(actual)[:160], passed))
    print(f"{'PASS' if passed else 'FAIL'}  {tid}  {name}  ->  {actual}")


def main():
    anon = requests.Session()
    admin, staff = login(ADMIN), login(STAFF)
    arjun, priya, karthik, divya, rahul = login(ARJUN), login(PRIYA), login(KARTHIK), login(DIVYA), login(RAHUL)

    # ------------------------------------------------------------------ security
    check("T01", "Security", "API without a session is refused", "401",
          lambda: ((r := anon.get(f"{WEB}/api/reports")).status_code == 401, r.status_code))
    check("T02", "Security", "Page without a session redirects to login", "307 -> /login",
          lambda: ((r := anon.get(f"{WEB}/reports", allow_redirects=False)).status_code in (302, 307)
                   and "/login" in r.headers.get("location", ""), f"{r.status_code} {r.headers.get('location')}"))
    check("T03", "Security", "Wrong password is rejected", "401",
          lambda: ((r := anon.post(f"{WEB}/api/auth/login", json={"email": ARJUN[0], "password": "nope"})).status_code == 401,
                   f"{r.status_code} {r.json()}"))

    def t04():
        r = requests.post(f"{WEB}/api/auth/login", json={"email": ARJUN[0].upper(), "password": ARJUN[1]})
        cookie = r.headers.get("set-cookie", "")
        return r.status_code == 200 and "HttpOnly" in cookie, f"{r.status_code}, cookie flags: {'HttpOnly' in cookie and 'HttpOnly'} {'SameSite=lax' in cookie and 'SameSite=lax'}"
    check("T04", "Security", "Correct login (e-mail case-insensitive) sets an httpOnly cookie", "200 + HttpOnly", t04)
    check("T05", "Security", "Student cannot call an admin API", "403",
          lambda: ((r := arjun.get(f"{WEB}/api/admin/users")).status_code == 403, r.status_code))
    check("T06", "Security", "Student cannot open the Database page", "redirect to /",
          lambda: ((r := arjun.get(f"{WEB}/database", allow_redirects=False)).status_code in (302, 307),
                   f"{r.status_code} {r.headers.get('location')}"))
    check("T07", "Security", "Staff can open the Database API (role STAFF)", "200",
          lambda: ((r := staff.get(f"{WEB}/api/db/overview")).status_code == 200, r.status_code))

    def t08():
        s = requests.Session()
        token = arjun.cookies.get("lf_session")
        s.cookies.set("lf_session", token[:-3] + ("aaa" if not token.endswith("aaa") else "bbb"))
        r = s.get(f"{WEB}/api/auth/me")
        return r.status_code == 401, r.status_code
    check("T08", "Security", "Tampered JWT signature is rejected", "401", t08)
    check("T09", "Security", "AI service refuses calls without the API key", "401",
          lambda: ((r := requests.get(f"{AI}/health")).status_code == 401, r.status_code))
    check("T10", "Validation", "Registration with a weak password is refused", "400",
          lambda: ((r := anon.post(f"{WEB}/api/auth/register", json={"full_name": "Test User", "email": "t1@college.edu",
                                                                     "password": "abc"})).status_code == 400, r.json()))
    email = f"tester{int(time.time())}@student.college.edu"

    def t11():
        r = anon.post(f"{WEB}/api/auth/register", json={"full_name": "Test Student", "email": email,
                                                       "password": "Secure@123", "department_id": 1})
        row = sql("SELECT password_hash FROM users WHERE email = %s", (email,))[0]
        h = row["password_hash"]
        return r.status_code == 201 and h.startswith("$2") and len(h) == 60 and "Secure@123" not in h, \
            f"{r.status_code}; stored hash = {h[:20]}..."
    check("T11", "Security", "New account stores only a bcrypt hash", "201, $2b$… 60 chars", t11)
    check("T12", "Validation", "Duplicate e-mail is refused (UNIQUE)", "400",
          lambda: ((r := anon.post(f"{WEB}/api/auth/register", json={"full_name": "Again", "email": email.upper(),
                                                                     "password": "Secure@123"})).status_code == 400, r.json()))

    def t13():
        codes = [anon.post(f"{WEB}/api/auth/login", json={"email": email, "password": "Wrong@123"}).status_code
                 for _ in range(5)]
        r = anon.post(f"{WEB}/api/auth/login", json={"email": email, "password": "Secure@123"})
        return codes == [401] * 5 and r.status_code == 429, f"{codes} then {r.status_code} {r.json()}"
    check("T13", "Security", "Account locked after 5 failed logins (fn_failed_logins)", "5×401 then 429", t13)
    check("T14", "DB constraint", "Plain-text password cannot be stored (CHECK)", "error 3819",
          lambda: ((e := sql_error("INSERT INTO users (full_name, email, password_hash) VALUES ('X Y', 'x@college.edu', 'secret123')"))
                   is not None and "chk_password_is_hash" in e, e))
    check("T15", "DB security", "App DB account cannot DROP tables (least privilege)", "error 1142",
          lambda: ((e := sql_error("DROP TABLE search_log")) is not None and e.startswith("1142"), e))

    def t16():
        r1 = arjun.get(f"{WEB}/api/reports", params={"q": "' OR 1=1 -- "})
        r2 = arjun.get(f"{WEB}/api/reports", params={"type": "LOST' OR '1'='1"})
        return r1.status_code == 200 and r1.json()["total"] < 44 and r2.status_code == 400, \
            f"q-injection: {r1.status_code}, total={r1.json().get('total')}; type-injection: {r2.status_code}"
    check("T16", "Security", "SQL injection attempts are harmless (placeholders + whitelists)", "200 (no leak), 400", t16)

    # ------------------------------------------------------------------ reports
    base = {"report_type": "LOST", "category_id": 2, "title": "Test phone", "description": "A test phone description",
            "location_id": 1, "event_date": str(TODAY)}
    check("T17", "Trigger", "Future event date is rejected by trigger", "400 'cannot be in the future'",
          lambda: ((r := arjun.post(f"{WEB}/api/reports", json={**base, "event_date": str(TODAY + datetime.timedelta(days=3))}))
                   .status_code == 400 and "future" in r.json()["error"], r.json()))
    check("T18", "Trigger", "Found item must be kept at a collection point", "400",
          lambda: ((r := arjun.post(f"{WEB}/api/reports", json={**base, "report_type": "FOUND", "held_at_location_id": 5}))
                   .status_code == 400 and "collection point" in r.json()["error"], r.json()))
    check("T19", "Validation", "Too-short description refused by API", "400",
          lambda: ((r := arjun.post(f"{WEB}/api/reports", json={**base, "description": "short"})).status_code == 400, r.json()))
    check("T20", "DB constraint", "Too-short description refused by CHECK even without the API", "error 3819",
          lambda: ((e := sql_error("INSERT INTO items (category_id, title, description) VALUES (1, 'x', 'short')"))
                   is not None and "chk_description_len" in e, e))

    found = {}

    def t21():
        r = rahul.post(f"{WEB}/api/reports", json={
            "report_type": "FOUND", "category_id": 14, "title": "Calculator in corridor",
            "description": "grey Casio calculator with numbers scratched on the back, found in main block corridor",
            "color": "Grey", "brand": "Casio", "location_id": 1, "event_date": str(TODAY), "held_at_location_id": 12,
            "tags": "calculator"})
        found["id"] = r.json().get("report_id")
        m = sql("SELECT match_id, lost_report_id, final_score FROM matches WHERE found_report_id = %s ORDER BY final_score DESC",
                (found["id"],))
        found["match"] = next((x["match_id"] for x in m if x["lost_report_id"] == 29), None)
        n = sql("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 7 AND message LIKE %s", ("%calculator%",))[0]["n"]
        return r.status_code == 201 and found["match"] is not None and n >= 1, \
            f"report #{found['id']}, top match lost #{m[0]['lost_report_id'] if m else None} score {m[0]['final_score'] if m else None}; owner notified: {n}"
    check("T21", "Vector DB", "New FOUND report is matched by meaning to lost calculator #29; owner notified by trigger",
          "match stored + notification", t21)

    def t22():
        r = arjun.get(f"{WEB}/api/search", params={"q": "lost earphones", "type": "FOUND"}).json()
        top = [x["report_id"] for x in r["semantic"][:3]]
        return len(r["keyword"]) == 0 and 17 in top, f"keyword hits: {len(r['keyword'])}, semantic top-3: {top}"
    check("T22", "Vector DB", "Semantic search finds 'earbuds' for 'lost earphones'; FULLTEXT finds nothing", "0 vs #17 in top 3", t22)

    def t23():
        r = arjun.get(f"{WEB}/api/reports", params={"type": "LOST", "status": "OPEN", "category": 1}).json()
        ok = all(x["report_type"] == "LOST" and x["status"] == "OPEN" and x["category_path"].startswith("Electronics")
                 for x in r["rows"])
        return ok and r["total"] > 0, f"{r['total']} rows, all LOST/OPEN/Electronics>*: {ok}"
    check("T23", "Query", "Filters (type, status, category incl. sub-categories via recursive CTE)", "only matching rows", t23)

    tmp = {}

    def t24():
        r = arjun.post(f"{WEB}/api/reports", json={**base, "title": "Temporary test umbrella", "category_id": 19,
                                                    "description": "A small yellow folding umbrella with a duck handle"})
        tmp["id"] = r.json()["report_id"]
        e1 = priya.patch(f"{WEB}/api/reports/{tmp['id']}", json={"title": "Hacked", "description": "changed by someone else"})
        e2 = arjun.patch(f"{WEB}/api/reports/{tmp['id']}", json={"title": "Yellow umbrella", "color": "Yellow",
                                                                   "description": "A small yellow folding umbrella with a duck-shaped handle"})
        title = sql("SELECT i.title FROM items i JOIN reports r ON r.item_id = i.item_id WHERE r.report_id = %s", (tmp["id"],))[0]["title"]
        return e1.status_code == 403 and e2.status_code == 200 and title == "Yellow umbrella", \
            f"other user: {e1.status_code}, owner: {e2.status_code}, title now '{title}'"
    check("T24", "DML UPDATE", "Only the reporter can edit (UPDATE … JOIN)", "403 then 200", t24)

    def t25():
        r1 = priya.delete(f"{WEB}/api/reports/{tmp['id']}")
        r2 = arjun.delete(f"{WEB}/api/reports/{tmp['id']}")
        left = sql("SELECT COUNT(*) AS n FROM reports WHERE report_id = %s", (tmp["id"],))[0]["n"]
        hist = sql("SELECT COUNT(*) AS n FROM status_history WHERE report_id = %s", (tmp["id"],))[0]["n"]
        sem = arjun.get(f"{WEB}/api/search", params={"q": "yellow umbrella duck handle", "type": "LOST"}).json()["semantic"]
        in_vec = any(x["report_id"] == tmp["id"] for x in sem)
        return r1.status_code == 400 and r2.status_code == 200 and left == 0 and hist == 0 and not in_vec, \
            f"other user: {r1.status_code} ({r1.json().get('error')}), owner: {r2.status_code}; rows left {left}, history {hist}, in ChromaDB: {in_vec}"
    check("T25", "DML DELETE", "sp_delete_report: only owner; cascades history; vector removed", "400 then 200, all gone", t25)
    check("T26", "Procedure", "Report that has claims cannot be deleted", "400",
          lambda: ((r := divya.delete(f"{WEB}/api/reports/17")).status_code == 400, r.json()))

    # ------------------------------------------------------------------ matches & claims
    check("T27", "Authorization", "Only the lost item's owner can confirm a match", "403",
          lambda: ((r := arjun.patch(f"{WEB}/api/matches/{found['match']}", json={"action": "confirm"})).status_code == 403, r.status_code))

    def t28():
        r = karthik.patch(f"{WEB}/api/matches/{found['match']}", json={"action": "confirm"})
        st = sql("SELECT report_id, status FROM reports WHERE report_id IN (29, %s)", (found["id"],))
        return r.status_code == 200 and all(x["status"] == "MATCHED" for x in st), f"{r.status_code}; {st}"
    check("T28", "Procedure + trigger", "Owner confirms: sp_confirm_match, trigger sets both reports MATCHED", "both MATCHED", t28)
    check("T29", "Trigger", "Finder cannot claim the item they found", "400",
          lambda: ((r := rahul.post(f"{WEB}/api/claims", json={"found_report_id": found["id"], "proof_details": "I found it so it is mine"}))
                   .status_code == 400, r.json()))
    claim = {}

    def t30():
        r = karthik.post(f"{WEB}/api/claims", json={"found_report_id": found["id"], "match_id": found["match"],
                                                    "proof_details": "My name KR is scratched under the battery cover"})
        claim["k"] = r.json().get("claim_id")
        n = sql("SELECT COUNT(*) AS n FROM notifications WHERE link = '/claims' AND message LIKE %s", ("%Karthik%",))[0]["n"]
        return r.status_code == 201 and n >= 2, f"{r.status_code}, admins notified: {n}"
    check("T30", "DML INSERT + trigger", "Claim submitted; every admin notified by trigger", "201, ≥2 notifications", t30)
    check("T31", "DB constraint", "Same user cannot claim the same item twice (UNIQUE)", "400",
          lambda: ((r := karthik.post(f"{WEB}/api/claims", json={"found_report_id": found["id"], "proof_details": "again again again"}))
                   .status_code == 400, r.json()))
    claim["a"] = arjun.post(f"{WEB}/api/claims", json={"found_report_id": found["id"],
                                                        "proof_details": "I also lost a grey calculator"}).json().get("claim_id")
    def t32():
        a = arjun.patch(f"{WEB}/api/claims/{claim['k']}", json={"approve": True}).status_code
        b = staff.patch(f"{WEB}/api/claims/{claim['k']}", json={"approve": True}).status_code
        return a == 403 and b == 403, f"student {a}, staff {b}"
    check("T32", "Authorization", "Students and staff cannot review claims", "403, 403", t32)

    def t33():
        r = admin.patch(f"{WEB}/api/claims/{claim['k']}", json={"approve": True, "note": "Initials verified"})
        st = {x["report_id"]: x["status"] for x in sql("SELECT report_id, status FROM reports WHERE report_id IN (29, %s)", (found["id"],))}
        other = sql("SELECT status FROM claims WHERE claim_id = %s", (claim["a"],))[0]["status"]
        note = sql("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 7 AND message LIKE %s", ("%approved%",))[0]["n"]
        return r.status_code == 200 and set(st.values()) == {"CLAIMED"} and other == "REJECTED" and note >= 1, \
            f"{r.status_code}; reports {st}; competing claim {other}; claimant notified {note}"
    check("T33", "Transaction", "Admin approves: transaction, both reports CLAIMED, competing claim auto-rejected, claimant notified",
          "all cascades happen", t33)
    check("T34", "Procedure", "An already reviewed claim cannot be reviewed again", "400",
          lambda: ((r := admin.patch(f"{WEB}/api/claims/{claim['k']}", json={"approve": False})).status_code == 400, r.json()))
    check("T35", "Trigger", "A match must link LOST with FOUND", "error 1644",
          lambda: ((e := sql_error("INSERT INTO matches (lost_report_id, found_report_id, semantic_score, rule_score) VALUES (1, 2, 0.9, 0.9)"))
                   is not None and "Match must link" in e, e))

    # ------------------------------------------------------------------ admin
    def t36():
        r = admin.patch(f"{WEB}/api/admin/users/15", json={"account_status": "BLOCKED"})
        lg = requests.post(f"{WEB}/api/auth/login", json={"email": HARIKA[0], "password": HARIKA[1]})
        e = sql_error("CALL sp_create_report(15,'LOST',19,'Test item','Testing a blocked account',NULL,NULL,NULL,1,CURDATE(),0,NULL,'',@r)")
        admin.patch(f"{WEB}/api/admin/users/15", json={"account_status": "ACTIVE"})
        return r.status_code == 200 and lg.status_code == 403 and e and "Blocked" in e, f"login {lg.status_code}; SQL: {e}"
    check("T36", "Admin + trigger", "Blocked user cannot log in or create reports", "403 + trigger error", t36)

    def t37():
        r = admin.patch(f"{WEB}/api/admin/users/2", json={"role": "STAFF"})
        e = sql_error("UPDATE users SET role = 'STAFF' WHERE user_id = 1")
        admin.patch(f"{WEB}/api/admin/users/2", json={"role": "ADMIN"})
        return r.status_code == 200 and e and "active admin" in e, f"demote 2nd admin: {r.status_code}; demote last: {e}"
    check("T37", "Trigger", "The last active admin can never be demoted", "error 1644", t37)
    check("T38", "DB constraint", "User with reports cannot be deleted (FK RESTRICT)", "400",
          lambda: ((r := admin.delete(f"{WEB}/api/admin/users/9")).status_code == 400, r.json()))

    def t39():
        uid = sql("SELECT user_id FROM users WHERE email = %s", (email,))[0]["user_id"]
        r = admin.delete(f"{WEB}/api/admin/users/{uid}")
        audit = sql("SELECT COUNT(*) AS n FROM login_audit WHERE email = %s AND user_id IS NULL", (email,))[0]["n"]
        return r.status_code == 200 and audit >= 5, f"{r.status_code}; audit rows kept with user_id NULL: {audit}"
    check("T39", "DML DELETE", "Admin deletes a user without reports; login audit kept (ON DELETE SET NULL)", "200", t39)

    def t40():
        r = admin.post(f"{WEB}/api/admin/maintenance", json={"action": "refresh"})
        return r.status_code == 200, r.json().get("message")
    check("T40", "Procedure", "sp_refresh_monthly_trends rebuilds the summary table", "200", t40)

    def t41():
        a = karthik.patch(f"{WEB}/api/notifications").json()["updated"]
        b = karthik.delete(f"{WEB}/api/notifications").json()["deleted"]
        left = sql("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 7")[0]["n"]
        return a > 0 and b == a and left == 0, f"marked {a}, deleted {b}, left {left}"
    check("T41", "DML UPDATE/DELETE", "Mark all notifications read, then delete read ones", "all removed", t41)

    def t42():
        r = admin.get(f"{WEB}/api/db/overview").json()
        ok = 0
        for q in r["queries"]:
            if admin.get(f"{WEB}/api/db/query", params={"i": q["index"]}).status_code == 200:
                ok += 1
        return ok == len(r["queries"]), f"{ok}/{len(r['queries'])} showcase queries ran"
    check("T42", "Query", "All showcase queries in 05_queries.sql run through the API", "all 200", t42)

    write_report()
    failed = [r for r in results if not r[5]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)


def write_report():
    path = os.path.join(ROOT, "docs", "TEST_RESULTS.md")
    passed = sum(1 for r in results if r[5])
    lines = [
        "# Test results",
        "",
        f"Run on {datetime.datetime.now():%Y-%m-%d %H:%M} with `python tests/run_tests.py` against the live system "
        "(Next.js API, AI service, MySQL 8, ChromaDB) on fresh sample data.",
        "",
        f"**{passed} of {len(results)} test cases passed.**",
        "",
        "| ID | Area | Test case | Expected | Actual | Result |",
        "|---|---|---|---|---|---|",
    ]
    for tid, area, name, exp, act, ok in results:
        act = act.replace("|", "\\|").replace("\n", " ")
        lines.append(f"| {tid} | {area} | {name} | {exp} | {act} | {'PASS' if ok else 'FAIL'} |")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print("written", path)


if __name__ == "__main__":
    main()
