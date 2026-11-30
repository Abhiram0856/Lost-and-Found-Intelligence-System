"""AI / vector service for the Lost and Found Intelligence System.

A small internal REST API in front of the vector database (ChromaDB).
Only the Next.js API layer calls it, and every request must carry the shared
secret in the X-API-Key header (value from the .env file).

    GET    /health                     service + vector DB status
    POST   /reports/<id>/index         embed one report, run hybrid matching, store matches in MySQL
    GET    /reports/<id>/preview       live (not stored) top-k candidates for one report
    DELETE /reports/<id>               remove a report's vector (report was deleted in MySQL)
    GET    /search?q=..&type=FOUND&k=8 semantic search -> [{report_id, similarity}]
    POST   /reindex                    rebuild the whole collection from MySQL and re-match
    GET    /vectors/sample?limit=5     stored documents + embedding preview (for the demo)
"""
import hmac

from flask import Flask, jsonify, request

import config
from services import matching, sql_db, vector_db

app = Flask(__name__)


@app.before_request
def check_api_key():
    sent = request.headers.get("X-API-Key", "")
    if not hmac.compare_digest(sent, config.AI_SERVICE_KEY):
        return jsonify(error="invalid or missing X-API-Key"), 401


@app.errorhandler(sql_db.Error)
def mysql_error(exc):
    return jsonify(error=sql_db.error_message(exc)), 400


@app.get("/health")
def health():
    return jsonify(status="ok", collection=config.CHROMA_COLLECTION, vectors=vector_db.count(),
                   model=config.EMBEDDING_MODEL, dimensions=384, metric="cosine", index="HNSW",
                   weights={"semantic": config.SEMANTIC_WEIGHT, "rule": config.RULE_WEIGHT},
                   threshold=config.MATCH_THRESHOLD)


@app.post("/reports/<int:report_id>/index")
def index_and_match(report_id):
    report = matching.index_report(report_id)
    if report is None:
        return jsonify(error=f"report {report_id} not found"), 404
    results = matching.find_matches(report_id)
    stored = [m for m in results if m["final"] >= config.MATCH_THRESHOLD]
    return jsonify(report_id=report_id, candidates=results, stored=len(stored))


@app.get("/reports/<int:report_id>/preview")
def preview(report_id):
    return jsonify(candidates=matching.find_matches(report_id, persist=False))


@app.delete("/reports/<int:report_id>")
def delete_vector(report_id):
    vector_db.delete_report(report_id)
    return jsonify(deleted=report_id)


@app.get("/search")
def search():
    q = request.args.get("q", "").strip()
    if not q:
        return jsonify(hits=[])
    rtype = request.args.get("type") or None
    if rtype not in (None, "LOST", "FOUND"):
        return jsonify(error="type must be LOST or FOUND"), 400
    k = max(1, min(int(request.args.get("k", 8)), 25))
    hits = vector_db.search(q, k=k, report_type=rtype)
    return jsonify(hits=[{"report_id": i, "similarity": round(s, 4)} for i, s in hits])


@app.post("/reindex")
def reindex():
    n = matching.rebuild_index()
    created = matching.run_all()
    return jsonify(indexed=n, new_matches=created)


@app.get("/vectors/sample")
def vectors_sample():
    limit = max(1, min(int(request.args.get("limit", 5)), 20))
    return jsonify(count=vector_db.count(), records=vector_db.sample(limit))


if __name__ == "__main__":
    # bind to localhost only: the service is internal to the application
    app.run(host="127.0.0.1", port=config.AI_SERVICE_PORT)
