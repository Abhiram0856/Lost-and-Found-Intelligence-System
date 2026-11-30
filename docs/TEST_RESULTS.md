# Test results

Run on 2026-10-31 08:25 with `python tests/run_tests.py` against the live system (Next.js API, AI service, MySQL 8, ChromaDB) on fresh sample data.

**42 of 42 test cases passed.**

| ID | Area | Test case | Expected | Actual | Result |
|---|---|---|---|---|---|
| T01 | Security | API without a session is refused | 401 | 401 | PASS |
| T02 | Security | Page without a session redirects to login | 307 -> /login | 307 /login?next=%2Freports | PASS |
| T03 | Security | Wrong password is rejected | 401 | 401 {'error': 'Wrong e-mail or password'} | PASS |
| T04 | Security | Correct login (e-mail case-insensitive) sets an httpOnly cookie | 200 + HttpOnly | 200, cookie flags: HttpOnly SameSite=lax | PASS |
| T05 | Security | Student cannot call an admin API | 403 | 403 | PASS |
| T06 | Security | Student cannot open the Database page | redirect to / | 307 /?denied=1 | PASS |
| T07 | Security | Staff can open the Database API (role STAFF) | 200 | 200 | PASS |
| T08 | Security | Tampered JWT signature is rejected | 401 | 401 | PASS |
| T09 | Security | AI service refuses calls without the API key | 401 | 401 | PASS |
| T10 | Validation | Registration with a weak password is refused | 400 | {'error': 'Password needs at least 8 characters with a letter, a number and a symbol'} | PASS |
| T11 | Security | New account stores only a bcrypt hash | 201, $2b$… 60 chars | 201; stored hash = $2b$10$Zf7hDKbSC0UR1... | PASS |
| T12 | Validation | Duplicate e-mail is refused (UNIQUE) | 400 | {'error': 'An account with this e-mail already exists'} | PASS |
| T13 | Security | Account locked after 5 failed logins (fn_failed_logins) | 5×401 then 429 | [401, 401, 401, 401, 401] then 429 {'error': 'Too many failed attempts. Try again in 15 minutes.'} | PASS |
| T14 | DB constraint | Plain-text password cannot be stored (CHECK) | error 3819 | 3819: Check constraint 'chk_password_is_hash' is violated. | PASS |
| T15 | DB security | App DB account cannot DROP tables (least privilege) | error 1142 | 1142: DROP command denied to user 'lf_app'@'localhost' for table 'search_log' | PASS |
| T16 | Security | SQL injection attempts are harmless (placeholders + whitelists) | 200 (no leak), 400 | q-injection: 200, total=0; type-injection: 400 | PASS |
| T17 | Trigger | Future event date is rejected by trigger | 400 'cannot be in the future' | {'error': 'Event date 2026-11-03 cannot be in the future'} | PASS |
| T18 | Trigger | Found item must be kept at a collection point | 400 | {'error': 'Found items must be held at an official collection point'} | PASS |
| T19 | Validation | Too-short description refused by API | 400 | {'error': 'Description must be at least 10 characters'} | PASS |
| T20 | DB constraint | Too-short description refused by CHECK even without the API | error 3819 | 3819: Check constraint 'chk_description_len' is violated. | PASS |
| T21 | Vector DB | New FOUND report is matched by meaning to lost calculator #29; owner notified by trigger | match stored + notification | report #45, top match lost #29 score 0.7739; owner notified: 1 | PASS |
| T22 | Vector DB | Semantic search finds 'earbuds' for 'lost earphones'; FULLTEXT finds nothing | 0 vs #17 in top 3 | keyword hits: 0, semantic top-3: [17, 21, 15] | PASS |
| T23 | Query | Filters (type, status, category incl. sub-categories via recursive CTE) | only matching rows | 5 rows, all LOST/OPEN/Electronics>*: True | PASS |
| T24 | DML UPDATE | Only the reporter can edit (UPDATE … JOIN) | 403 then 200 | other user: 403, owner: 200, title now 'Yellow umbrella' | PASS |
| T25 | DML DELETE | sp_delete_report: only owner; cascades history; vector removed | 400 then 200, all gone | other user: 400 (Only the reporter or an admin can delete this report), owner: 200; rows left 0, history 0, in ChromaDB: False | PASS |
| T26 | Procedure | Report that has claims cannot be deleted | 400 | {'error': 'This report has claims and cannot be deleted'} | PASS |
| T27 | Authorization | Only the lost item's owner can confirm a match | 403 | 403 | PASS |
| T28 | Procedure + trigger | Owner confirms: sp_confirm_match, trigger sets both reports MATCHED | both MATCHED | 200; [{'report_id': 29, 'status': 'MATCHED'}, {'report_id': 45, 'status': 'MATCHED'}] | PASS |
| T29 | Trigger | Finder cannot claim the item they found | 400 | {'error': 'You cannot claim an item that you reported as found'} | PASS |
| T30 | DML INSERT + trigger | Claim submitted; every admin notified by trigger | 201, ≥2 notifications | 201, admins notified: 6 | PASS |
| T31 | DB constraint | Same user cannot claim the same item twice (UNIQUE) | 400 | {'error': 'You have already claimed this item'} | PASS |
| T32 | Authorization | Students and staff cannot review claims | 403, 403 | student 403, staff 403 | PASS |
| T33 | Transaction | Admin approves: transaction, both reports CLAIMED, competing claim auto-rejected, claimant notified | all cascades happen | 200; reports {29: 'CLAIMED', 45: 'CLAIMED'}; competing claim REJECTED; claimant notified 2 | PASS |
| T34 | Procedure | An already reviewed claim cannot be reviewed again | 400 | {'error': 'Claim 8 was already reviewed (APPROVED)'} | PASS |
| T35 | Trigger | A match must link LOST with FOUND | error 1644 | 1644: Match must link a LOST report (got LOST) to a FOUND report (got LOST) | PASS |
| T36 | Admin + trigger | Blocked user cannot log in or create reports | 403 + trigger error | login 403; SQL: 1644: Blocked accounts cannot create reports | PASS |
| T37 | Trigger | The last active admin can never be demoted | error 1644 | demote 2nd admin: 200; demote last: 1644: At least one active admin must remain | PASS |
| T38 | DB constraint | User with reports cannot be deleted (FK RESTRICT) | 400 | {'error': 'This record is still referenced by other records and cannot be deleted'} | PASS |
| T39 | DML DELETE | Admin deletes a user without reports; login audit kept (ON DELETE SET NULL) | 200 | 200; audit rows kept with user_id NULL: 5 | PASS |
| T40 | Procedure | sp_refresh_monthly_trends rebuilds the summary table | 200 | monthly_trends rebuilt by sp_refresh_monthly_trends(). | PASS |
| T41 | DML UPDATE/DELETE | Mark all notifications read, then delete read ones | all removed | marked 5, deleted 5, left 0 | PASS |
| T42 | Query | All showcase queries in 05_queries.sql run through the API | all 200 | 25/25 showcase queries ran | PASS |
