# Likely viva questions (with short answers)

1. **Why two databases, why not only MySQL?** MySQL is perfect for exact facts, relations and rules, but it cannot tell
   that "purse" and "wallet" mean the same thing. ChromaDB stores each description as a 384-number embedding and finds
   the nearest ones by meaning. Demo: Smart Search "lost earphones" → FULLTEXT 0 results, vector search finds the earbuds.
2. **Why is ChromaDB "NoSQL"?** No tables, joins or SQL. Data is a collection of documents + embeddings + JSON metadata,
   queried by similarity instead of exact conditions.
3. **What is embedded, with which model?** title + description + colour + brand + marks + category, with
   all-MiniLM-L6-v2 (sentence-transformers, 384 dimensions), run locally by ChromaDB through ONNX.
4. **Similarity metric?** Cosine: cos θ = A·B / (|A||B|). ChromaDB returns the distance 1 − cos θ; we use 1 − distance.
5. **What is HNSW?** Hierarchical Navigable Small World graph: approximate nearest-neighbour search in about O(log n)
   instead of comparing with every vector.
6. **What if MySQL and ChromaDB disagree?** MySQL wins. The matcher re-checks status in SQL, and the vector index can be
   rebuilt from MySQL at any time (`setup_db.py --reindex` or the admin button).
7. **How are passwords stored?** Only as bcrypt hashes (cost 10, random salt per user). A CHECK constraint rejects any value
   that is not a bcrypt hash, so even a direct INSERT cannot store plain text.
8. **Where are the database credentials?** In the `.env` file (git-ignored), read through environment variables.
   The web app uses the account `lf_app`, which can only SELECT/INSERT/UPDATE/DELETE/EXECUTE, not DROP or ALTER.
9. **How does login work?** bcrypt.compare → signed JWT (HS256) in an httpOnly cookie → `proxy.js` checks it before every
   page/API; each API route checks the role again and re-reads role/status from MySQL.
10. **Function vs procedure?** A function returns one value and can be used in SELECT (`fn_rule_score`); a procedure is
    called with CALL, can run transactions and return OUT parameters (`sp_create_report(..., @id)`).
11. **BEFORE vs AFTER trigger?** BEFORE can change or reject the row (validation, `updated_at`); AFTER sees the final row and
    does side effects (audit trail, notifications, cascading status).
12. **Why are some rules in procedures instead of triggers?** MySQL forbids a trigger from modifying its own table
    (error 1442), so "reject the other suggestions/claims" lives in `sp_confirm_match` / `sp_review_claim`.
13. **How do you prevent two admins approving the same item?** `SELECT … FOR UPDATE` locks the claim inside a transaction,
    and the UNIQUE index on the generated column `approved_for` allows only one APPROVED claim per item.
14. **MySQL has no partial indexes. How did you enforce "one confirmed match per report"?** Generated column
    `confirmed_lost = IF(status='CONFIRMED', lost_report_id, NULL)` with a UNIQUE index (UNIQUE ignores NULLs).
15. **MySQL has no materialized views?** `monthly_trends` is a summary table rebuilt by `sp_refresh_monthly_trends()`.
16. **Which indexes and why?** B-tree on (report_type, status), event_date, (reporter_id, reported_at), every FK;
    FULLTEXT on items; UNIQUE on generated columns for business rules; `EXPLAIN` demo D6.
17. **Show an ALTER and a DROP.** End of `01_schema.sql` (ALTER section) and demo D13 in `05_queries.sql`.
18. **How is SQL injection prevented?** Prepared statements with `?`, whitelisted sort/filter values, no SQL text accepted
    from the browser (showcase queries are picked by number). Test T16.
19. **Normal form?** BCNF: every determinant is a candidate key (walkthrough in the report, section 6).
20. **Why split ITEMS and REPORTS (1:1)?** Item = what the object is (used for matching); report = the event (who, where,
    when, status; used for the workflow).
