"""Hybrid matching engine: vector similarity (ChromaDB) + rules (MySQL).

    final_score = 0.7 * semantic_score  +  0.3 * rule_score
                  (ChromaDB cosine)        (fn_rule_score in SQL)

Suggestions above MATCH_THRESHOLD are stored in the SQL `matches` table;
the trigger trg_matches_notify then notifies the owner of the lost item.
"""
import config
from services import sql_db, vector_db

REPORT_SQL = "SELECT * FROM v_report_details WHERE report_id = %s"


def index_report(report_id):
    report = sql_db.query_one(REPORT_SQL, (report_id,))
    if report:
        vector_db.upsert_report(report)
    return report


def rebuild_index():
    """The vector DB is derived data, so it can always be rebuilt from SQL."""
    vector_db.reset()
    reports = sql_db.query("SELECT * FROM v_report_details ORDER BY report_id")
    vector_db.upsert_many(reports)
    return len(reports)


def find_matches(report_id, persist=True):
    report = sql_db.query_one(REPORT_SQL, (report_id,))
    if not report or report["status"] != "OPEN":
        return []

    opposite = "FOUND" if report["report_type"] == "LOST" else "LOST"
    hits = vector_db.search(vector_db.build_document(report),
                            k=config.MATCH_TOP_K * 2, report_type=opposite)
    if not hits:
        return []

    # Keep only candidates that are still OPEN in the source-of-truth DB
    sim = dict(hits)
    open_ids = {r["report_id"] for r in sql_db.query(
        "SELECT report_id FROM reports WHERE report_id IN %s AND status = 'OPEN'",
        (tuple(sim),))}

    results = []
    for cand_id, semantic in hits:
        if cand_id not in open_ids:
            continue
        lost_id, found_id = ((report_id, cand_id) if report["report_type"] == "LOST"
                             else (cand_id, report_id))
        rule = float(sql_db.scalar("SELECT fn_rule_score(%s, %s)", (lost_id, found_id)))
        final = round(config.SEMANTIC_WEIGHT * semantic + config.RULE_WEIGHT * rule, 4)
        results.append({"lost_id": lost_id, "found_id": found_id,
                        "semantic": round(semantic, 4), "rule": rule, "final": final})

    results.sort(key=lambda m: m["final"], reverse=True)
    results = results[:config.MATCH_TOP_K]

    if persist:
        for m in results:
            if m["final"] < config.MATCH_THRESHOLD:
                continue
            sql_db.query(
                """INSERT IGNORE INTO matches (lost_report_id, found_report_id, semantic_score, rule_score)
                   VALUES (%s, %s, %s, %s)""",
                (m["lost_id"], m["found_id"], m["semantic"], m["rule"]))
    return results


def run_all():
    """Match every open LOST report (used by setup and the admin page)."""
    before = sql_db.scalar("SELECT count(*) FROM matches")
    for r in sql_db.query("SELECT report_id FROM reports WHERE report_type = 'LOST' AND status = 'OPEN'"):
        find_matches(r["report_id"])
    return sql_db.scalar("SELECT count(*) FROM matches") - before
