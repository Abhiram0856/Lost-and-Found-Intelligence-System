# Lost and Found Intelligence System
### DBMS Mini Project (Level 3) — Project Report

| | |
|---|---|
| **Team** | Member 1: `<Name, SRN>` · Member 2: `<Name, SRN>` |
| **Databases** | MySQL 8 (relational, SQL) + ChromaDB (vector database, NoSQL) |
| **Web interface** | Next.js 16 (React) with an API layer of route handlers |
| **AI / vector service** | Python (Flask) + ChromaDB, embedding model all-MiniLM-L6-v2 |

> Fill in the team names and SRNs above, and adjust Section 0 if your split of work is different.

---

## 0. Team and individual contributions

Each member owns both database work and application work, as required by the guidelines.

| Area | Member 1 | Member 2 |
|---|---|---|
| **Database design** | ER diagram, relational schema, normalization (3NF/BCNF), DDL in `01_schema.sql` including the ALTER section | Data dictionary, indexes, views (`03_views.sql`), sample data (`04_sample_data.sql`) |
| **Database programming** | Triggers and stored procedures (`02_functions_triggers.sql`): matching, claims workflow, delete, login audit | Stored functions, showcase queries (`05_queries.sql`): joins, sub-queries, window functions, CTEs, FULLTEXT |
| **Vector database** | ChromaDB data model, embedding pipeline, hybrid matching (`ai-service/`) | Semantic search API and the keyword-vs-semantic comparison |
| **Application** | Next.js pages: dashboard, report forms, report detail with matches, database page | Next.js API layer: authentication (bcrypt + JWT), roles, claims, notifications, admin users |
| **Testing & docs** | Test cases T21–T42, architecture section | Test cases T01–T20, README and setup guide |

---

## 1. Problem statement

On a college campus, hundreds of things are lost and found every semester: phones, ID cards, chargers,
water bottles, calculators. Today this is handled with WhatsApp groups and a notebook at the security desk.
Owners rarely find their items because:

* the finder and the owner describe the same object in **different words** ("earbuds" vs "earphones",
  "purse" vs "wallet", "dark Android phone with a dog wallpaper" vs "black OnePlus with a golden retriever lock screen"),
  so keyword search fails;
* there is no single, consistent record of who reported what, where it is kept and who has claimed it;
* there is no verification step, so items can be handed to the wrong person.

**Lost and Found Intelligence System** is a web application backed by two databases. A relational database
keeps the authoritative, consistent record of users, items, reports, matches and claims, and enforces the
business rules with constraints, triggers and transactions. A vector database stores a semantic embedding
of every item description, so the system can **match lost and found reports by meaning**.

## 2. Objectives

1. Design a normalized relational schema (3NF/BCNF) for the lost-and-found domain and implement it in MySQL 8
   with keys, constraints, indexes, views, stored procedures, functions and triggers.
2. Model item descriptions as vector embeddings in ChromaDB and use cosine similarity to match LOST with FOUND
   reports even when they share no keywords.
3. Combine both databases in a **hybrid matching score**: 0.7 × semantic similarity (vector DB) + 0.3 × rule score (SQL).
4. Implement a complete claim workflow with ownership proof and admin verification, made safe by transactions and triggers.
5. Provide a role-based Next.js web interface (Student, Staff, Admin) with forms, tables, filters, search and dashboards.
6. Apply security practices: bcrypt password hashes, signed session cookies, environment-based secrets,
   a least-privilege database account, input validation in both the API and the database.

## 3. Scope

**In scope:** campus users (students, staff, admins); LOST and FOUND reports with category, location, date,
colour, brand, identifying marks and tags; AI match suggestions; ownership claims and admin review;
in-app notifications; keyword and semantic search; dashboards and statistics; user administration; login audit.

**Out of scope:** photo upload and image similarity, e-mail/SMS delivery, mobile app, integration with the
college ERP / single sign-on (listed under future enhancements).

## 4. Functional requirements

| ID | Requirement | Role |
|---|---|---|
| FR1 | Register (as Student) and log in with e-mail and password; log out; change password | All |
| FR2 | Report a LOST item (with optional reward) or a FOUND item (with the collection point where it is kept) | All |
| FR3 | List reports in a table with filters (type, status, category incl. sub-categories, location, only mine), keyword search, sorting and pagination | All |
| FR4 | Edit or delete (withdraw) your own OPEN report | Reporter, Admin |
| FR5 | Automatically suggest matches for every new report using the vector DB + SQL rules; notify the owner | System |
| FR6 | Confirm ("That's mine") or reject a suggested match | Owner of the lost item, Admin |
| FR7 | Submit a claim on a FOUND item with proof of ownership; withdraw a pending claim | All except the finder |
| FR8 | Review claims: approve or reject; competing claims are rejected automatically | Admin |
| FR9 | View pending and reviewed claims | Staff (read-only), Admin |
| FR10 | Smart search: keyword (FULLTEXT) and semantic (vector) results side by side | All |
| FR11 | Notifications for new matches, confirmations, claims and decisions; mark read, delete | All |
| FR12 | Dashboard with totals, recovery rate, category chart, monthly trend, hotspots, popular searches, activity | All |
| FR13 | Manage users: change role, block/unblock, delete; view login attempts | Admin |
| FR14 | Database page: table counts, DB objects, vector DB records, run showcase queries; maintenance procedures | Staff (view), Admin |

**Non-functional:** passwords never stored in plain text; no credentials in source code; every DB rule enforced
in the database as well as the API; the website keeps working (without AI features) if the vector service is down;
the vector index can always be rebuilt from MySQL.

## 5. ER diagram

![ER diagram (Chen notation)](er_diagram_chen.png)

**Entities:** DEPARTMENTS, USERS, CATEGORIES (recursive), LOCATIONS, ITEMS, REPORTS, TAGS, CLAIMS, NOTIFICATIONS,
SEARCH_LOG, LOGIN_AUDIT, STATUS_HISTORY (weak entity, owned by REPORTS).

**Relationships and cardinalities**

| Relationship | Entities | Cardinality | Implemented as |
|---|---|---|---|
| belongs to | USERS – DEPARTMENTS | N : 1 | `users.department_id` FK |
| files | USERS – REPORTS | 1 : N | `reports.reporter_id` FK |
| describes | ITEMS – REPORTS | 1 : 1 | `reports.item_id` FK + UNIQUE |
| classifies | CATEGORIES – ITEMS | 1 : N | `items.category_id` FK |
| parent of | CATEGORIES – CATEGORIES | 1 : N (recursive) | `categories.parent_id` FK |
| tagged | ITEMS – TAGS | M : N | table `item_tags` |
| occurred at / held at | REPORTS – LOCATIONS | N : 1 (twice) | `location_id`, `held_at_location_id` FKs |
| matches | REPORTS(LOST) – REPORTS(FOUND) | M : N with attributes | table `matches` |
| submits / is for / reviews | USERS – CLAIMS – REPORTS | 1 : N each | `claimant_id`, `found_report_id`, `reviewed_by` FKs |
| audited by | REPORTS – STATUS_HISTORY | 1 : N (identifying) | `status_history.report_id` FK, ON DELETE CASCADE |
| receives / searches / attempts | USERS – NOTIFICATIONS / SEARCH_LOG / LOGIN_AUDIT | 1 : N | FKs |

## 6. Relational schema

Underlined = primary key, → = foreign key.

```
DEPARTMENTS   (department_id, name UK)
USERS         (user_id, full_name, email UK, phone, password_hash, role, account_status,
               department_id → DEPARTMENTS, created_at, last_login)
CATEGORIES    (category_id, name UK, parent_id → CATEGORIES)
LOCATIONS     (location_id, building, area, floor_no, is_collection_point, UK(building, area))
ITEMS         (item_id, category_id → CATEGORIES, title, description, color, brand, identifying_marks)
REPORTS       (report_id, item_id → ITEMS UK, reporter_id → USERS, report_type, location_id → LOCATIONS,
               event_date, status, reward_amount, held_at_location_id → LOCATIONS, reported_at, updated_at)
TAGS          (tag_id, name UK)
ITEM_TAGS     (item_id → ITEMS, tag_id → TAGS)                         PK(item_id, tag_id)
MATCHES       (match_id, lost_report_id → REPORTS, found_report_id → REPORTS, semantic_score, rule_score,
               final_score [generated], method, status, created_at, UK(lost_report_id, found_report_id))
CLAIMS        (claim_id, found_report_id → REPORTS, claimant_id → USERS, match_id → MATCHES, proof_details,
               status, reviewed_by → USERS, review_note, claimed_at, reviewed_at, UK(found_report_id, claimant_id))
STATUS_HISTORY(history_id, report_id → REPORTS, old_status, new_status, changed_at)
NOTIFICATIONS (notification_id, user_id → USERS, message, link, is_read, created_at)
SEARCH_LOG    (search_id, user_id → USERS, query_text, result_count, searched_at)
LOGIN_AUDIT   (audit_id, user_id → USERS, email, success, ip_address, attempted_at)
MONTHLY_TRENDS(month, report_type, reports, resolved, refreshed_at)    PK(month, report_type)
```

### Normalization

Starting point: one flat register row
`(report_id, reporter_name, reporter_email, reporter_dept, item_title, description, category, parent_category,
building, area, tags, type, date, status, claimant_name, claimant_email, proof, matched_report_id, score)`.

* **1NF** – `tags` is multi-valued and one report has many claims and many matches (repeating groups):
  moved to `tags`/`item_tags`, `claims` and `matches`. All columns are atomic.
* **2NF** – in tables with composite keys (`item_tags`, the claim key (report, claimant)) no non-key column
  depends on part of the key; claimant details depend only on the claimant and move to `users`.
* **3NF** – transitive dependencies removed: `report → reporter_id → email, department` ⇒ `users`, `departments`;
  `item → category → parent` ⇒ `categories.parent_id`; `report → location_id → building, area` ⇒ `locations`.
* **BCNF** – every determinant is a candidate key (e.g. in `locations` both `location_id` and `(building, area)` are keys).

`items` and `reports` are kept apart (1:1) on purpose: the item is *what the object looks like* (used for matching),
the report is *the event* (who, where, when, status; used for the workflow). Derived values (`final_score`,
`approved_for`, `confirmed_lost/found`) are **generated columns**, so they cannot become inconsistent.

## 7. Database choice and justification

| Need | Why a relational DB | Why a vector DB |
|---|---|---|
| Users, reports, claims must be consistent and related | Foreign keys, CHECK, UNIQUE, ENUM, triggers, ACID transactions | – |
| "Approve exactly one claim per item, even if two admins click at once" | Transaction + `SELECT … FOR UPDATE` + UNIQUE index | – |
| Reports, dashboards, statistics | SQL joins, GROUP BY, window functions, views | – |
| "Is *dark Android mobile with a dog wallpaper* the same as *black OnePlus, golden retriever lock screen*?" | FULLTEXT only matches words, so it fails | Embeddings place texts with the same meaning close together; cosine similarity finds them |
| Fast nearest-neighbour search as data grows | – | HNSW index: approximate k-NN in about O(log n) |

**MySQL 8** was chosen as the relational DB because it is the database we use in the lab, supports CHECK
constraints, generated columns, window functions, recursive CTEs, FULLTEXT indexes, triggers and stored programs.

**ChromaDB** was chosen as the NoSQL/vector database because it is open source, runs embedded with no server or
API key (`pip install chromadb`), stores documents + metadata + embeddings together, supports cosine distance with
an HNSW index, and supports metadata filters (`where report_type = 'FOUND'`).

**Division of responsibility (polyglot persistence):** MySQL is the **source of truth**. ChromaDB holds **derived data**
(embeddings of item text) that can be rebuilt from MySQL at any time (`python setup_db.py --reindex` or the admin
"Rebuild ChromaDB index" button). If they ever disagree, MySQL wins: the matcher re-checks every candidate's status in SQL.

## 8. Data dictionary

Generated from `information_schema` of the running database. Key: PK primary key, UK unique, FK foreign key (delete rule),
IDX secondary index.

#### departments
Academic / admin departments.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| department_id | int | no | PK | auto_increment | Department identifier |
| name | varchar(100) | no | UK |  | Unique name |

#### users
Everyone who uses the system; holds credentials and role.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| user_id | int | no | PK | auto_increment | User identifier |
| full_name | varchar(100) | no |  |  | Person's full name |
| email | varchar(120) | no | UK |  | Login e-mail, unique, lower-cased by trigger, format CHECK |
| phone | varchar(15) | yes |  |  | Mobile number, 10-15 digits (CHECK) |
| password_hash | char(60) | no |  |  | bcrypt hash only; CHECK rejects plain text |
| role | enum('STUDENT','STAFF','ADMIN') | no |  | STUDENT | STUDENT, STAFF or ADMIN (authorisation) |
| account_status | enum('ACTIVE','BLOCKED') | no |  | ACTIVE | ACTIVE or BLOCKED (added by ALTER) |
| department_id | int | yes | FK → departments.department_id (SET NULL) |  | Department identifier |
| created_at | datetime | no |  | CURRENT_TIMESTAMP | Row creation time |
| last_login | datetime | yes |  |  | Set by sp_record_login (added by ALTER) |

#### categories
Item categories as a self-referencing tree.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| category_id | int | no | PK | auto_increment | Category identifier |
| name | varchar(50) | no | UK |  | Unique name |
| parent_id | int | yes | FK → categories.category_id (SET NULL) |  | Parent category (self-reference, hierarchy) |

#### locations
Places on campus; some are collection points.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| location_id | int | no | PK | auto_increment | Campus location identifier |
| building | varchar(60) | no | IDX |  | Building name |
| area | varchar(60) | no |  |  | Room / area inside the building |
| floor_no | smallint | yes |  |  | Floor, -2..20 (CHECK) |
| is_collection_point | tinyint(1) | no |  | 0 | TRUE where found items may be handed in |

#### items
Physical description of an object (what it is).

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| item_id | int | no | PK | auto_increment | Item identifier |
| category_id | int | no | FK → categories.category_id (NO ACTION) |  | Category identifier |
| title | varchar(100) | no | IDX |  | Short item title |
| description | text | no |  |  | Free-text description, min 10 chars (CHECK); embedded into ChromaDB |
| color | varchar(40) | yes |  |  | Colour (widened by ALTER) |
| brand | varchar(50) | yes |  |  | Brand |
| identifying_marks | text | yes |  |  | Marks only the owner would know |

#### reports
A LOST or FOUND event about one item (who/where/when/status).

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| report_id | int | no | PK | auto_increment | Report identifier |
| item_id | int | no | FK → items.item_id (CASCADE) |  | Item identifier |
| reporter_id | int | no | FK → users.user_id (NO ACTION) |  | User who filed the report |
| report_type | enum('LOST','FOUND') | no | IDX |  | LOST or FOUND |
| location_id | int | no | FK → locations.location_id (NO ACTION) |  | Campus location identifier |
| event_date | date | no | IDX |  | Date lost/found; not in the future (trigger), >= 2020 (CHECK) |
| status | enum('OPEN','MATCHED','CLAIMED','CLOSED','EXPIRED') | no |  | OPEN | Workflow state (ENUM) |
| reward_amount | decimal(8,2) | no |  | 0.00 | Reward offered, >= 0, LOST only (CHECK) |
| held_at_location_id | int | yes | FK → locations.location_id (NO ACTION) |  | Collection point holding a FOUND item (trigger + CHECK) |
| reported_at | datetime | no |  | CURRENT_TIMESTAMP | When the report was filed |
| updated_at | datetime | no |  | CURRENT_TIMESTAMP | Maintained by trigger trg_reports_touch |

#### tags
Keywords.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| tag_id | int | no | PK | auto_increment | Tag identifier |
| name | varchar(30) | no | UK |  | Unique name |

#### item_tags
M:N link between items and tags.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| item_id | int | no | PK FK → items.item_id (CASCADE) |  | Item identifier |
| tag_id | int | no | PK FK → tags.tag_id (CASCADE) |  | Tag identifier |

#### matches
AI-suggested or confirmed LOST↔FOUND pairs (M:N between reports).

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| match_id | int | no | PK | auto_increment | Match identifier |
| lost_report_id | int | no | FK → reports.report_id (NO ACTION) |  | The LOST side (trigger checks type) |
| found_report_id | int | no | FK → reports.report_id (NO ACTION) |  | The FOUND side |
| semantic_score | decimal(5,4) | no |  |  | Cosine similarity from ChromaDB, 0..1 |
| rule_score | decimal(5,4) | no |  |  | fn_rule_score() result, 0..1 |
| final_score | decimal(5,4) | yes |  | generated | GENERATED: 0.7*semantic + 0.3*rule |
| method | enum('VECTOR','MANUAL') | no |  | VECTOR | VECTOR (AI) or MANUAL |
| status | enum('SUGGESTED','CONFIRMED','REJECTED') | no |  | SUGGESTED | Workflow state (ENUM) |
| created_at | datetime | no |  | CURRENT_TIMESTAMP | Row creation time |
| confirmed_lost | int | yes | UK | generated | GENERATED helper; UNIQUE => one confirmed match per lost report |
| confirmed_found | int | yes | UK | generated | GENERATED helper; UNIQUE => one confirmed match per found report |

#### claims
Ownership claims on FOUND reports, reviewed by admins.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| claim_id | int | no | PK | auto_increment | Claim identifier |
| found_report_id | int | no | FK → reports.report_id (NO ACTION) |  | The FOUND side |
| claimant_id | int | no | FK → users.user_id (NO ACTION) |  | User claiming the item |
| match_id | int | yes | FK → matches.match_id (SET NULL) |  | Match identifier |
| proof_details | text | no |  |  | Proof of ownership, min 10 chars |
| status | enum('PENDING','APPROVED','REJECTED') | no | IDX | PENDING | Workflow state (ENUM) |
| reviewed_by | int | yes | FK → users.user_id (NO ACTION) |  | Admin who decided |
| review_note | text | yes |  |  | Admin's note |
| claimed_at | datetime | no |  | CURRENT_TIMESTAMP | Submission time |
| reviewed_at | datetime | yes |  |  | Set by trigger trg_claims_stamp |
| approved_for | int | yes | UK | generated | GENERATED helper; UNIQUE => one approved claim per item |

#### status_history
Audit trail of report status changes (weak entity, written by triggers).

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| history_id | bigint | no | PK | auto_increment | Audit row identifier |
| report_id | int | no | FK → reports.report_id (CASCADE) |  | Report identifier |
| old_status | varchar(10) | yes |  |  | Previous status (NULL on creation) |
| new_status | varchar(10) | no |  |  | New status |
| changed_at | datetime | no |  | CURRENT_TIMESTAMP | Change time |

#### notifications
In-app alerts, written by triggers.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| notification_id | bigint | no | PK | auto_increment | Notification identifier |
| user_id | int | no | FK → users.user_id (CASCADE) |  | User identifier |
| message | text | no |  |  | Text written by a trigger |
| link | varchar(200) | yes |  |  | Page to open |
| is_read | tinyint(1) | no |  | 0 | Read flag |
| created_at | datetime | no |  | CURRENT_TIMESTAMP | Row creation time |

#### search_log
Every smart search (popular-search statistics).

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| search_id | bigint | no | PK | auto_increment | Search identifier |
| user_id | int | yes | FK → users.user_id (SET NULL) |  | User identifier |
| query_text | varchar(200) | no | IDX |  | Text searched |
| result_count | int | no |  | 0 | Keyword hits, >= 0 |
| searched_at | datetime | no | IDX | CURRENT_TIMESTAMP | Search time |

#### monthly_trends
Summary table rebuilt by sp_refresh_monthly_trends (materialised-view emulation).

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| month | date | no | PK |  | First day of the month |
| report_type | varchar(5) | no | PK |  | LOST or FOUND |
| reports | int | no |  |  | Number of reports |
| resolved | int | no |  |  | Number CLAIMED |
| refreshed_at | datetime | no |  | CURRENT_TIMESTAMP | Last rebuild time |

#### login_audit
Every login attempt; drives the brute-force lock-out.

| Column | Type | Null | Key | Default / extra | Description |
|---|---|---|---|---|---|
| audit_id | bigint | no | PK | auto_increment | Login attempt identifier |
| user_id | int | yes | FK → users.user_id (SET NULL) |  | User identifier |
| email | varchar(120) | no | IDX |  | Login e-mail, unique, lower-cased by trigger, format CHECK |
| success | tinyint(1) | no |  |  | TRUE if the password was correct |
| ip_address | varchar(45) | yes |  |  | Client IP |
| attempted_at | datetime | no |  | CURRENT_TIMESTAMP | Attempt time |

## 9. SQL implementation (MySQL 8)

All SQL is in `database/`, loaded in order by `ai-service/setup_db.py` (or by hand with `SOURCE`).

| File | Contents |
|---|---|
| `01_schema.sql` | `DROP/CREATE DATABASE`, 15 `CREATE TABLE` with PK, FK (CASCADE / SET NULL / RESTRICT), UNIQUE, CHECK, ENUM, generated columns, FULLTEXT index, `CREATE INDEX`, and an **ALTER section** (add columns, modify a column, add a CHECK, add indexes) |
| `02_functions_triggers.sql` | 4 functions, 8 procedures, 16 triggers (with `DROP … IF EXISTS` first) |
| `03_views.sql` | 11 views (`CREATE OR REPLACE VIEW`) |
| `04_sample_data.sql` | campus sample data, inserted mostly through `CALL sp_create_report(…)` so triggers fire |
| `05_queries.sql` | 25 showcase queries + 14 commented demonstrations (OUT params, trigger errors, rollback, ALTER/DROP, EXPLAIN) |

**Database objects:** 15 tables · 11 views · 16 triggers · 8 stored procedures · 4 stored functions ·
48 indexes (incl. 1 FULLTEXT and 3 UNIQUE indexes on generated columns) · 14 CHECK constraints · 19 foreign keys · 11 UNIQUE constraints.

### 9.1 DDL highlights

```sql
-- the database refuses plain-text passwords
password_hash CHAR(60) NOT NULL,
CONSTRAINT chk_password_is_hash CHECK (password_hash REGEXP '^\\$2[aby]\\$[0-9]{2}\\$.{53}$')

-- derived value can never go out of sync
final_score DECIMAL(5,4) AS (ROUND(0.7 * semantic_score + 0.3 * rule_score, 4)) STORED,

-- "only one APPROVED claim per item" without partial indexes
approved_for INT AS (IF(status = 'APPROVED', found_report_id, NULL)) STORED,
CONSTRAINT uq_one_approved_claim UNIQUE (approved_for)

-- schema evolution
ALTER TABLE users ADD COLUMN account_status ENUM('ACTIVE','BLOCKED') NOT NULL DEFAULT 'ACTIVE' AFTER role,
                  ADD COLUMN last_login DATETIME NULL AFTER created_at;
ALTER TABLE items MODIFY COLUMN color VARCHAR(40);
ALTER TABLE reports ADD CONSTRAINT chk_event_after_2020 CHECK (event_date >= '2020-01-01');
```

### 9.2 DML performed by the application

| Operation | Where in the app | SQL |
|---|---|---|
| INSERT | register, new report, claim, search log, login audit | `INSERT INTO users …`, `CALL sp_create_report(…)`, `INSERT INTO claims …`, `CALL sp_record_login(…)` |
| UPDATE | edit report, confirm/reject match, review claim, change role/block user, mark notifications read, change password, close report | `UPDATE items i JOIN reports r … SET …`, `CALL sp_confirm_match`, `CALL sp_review_claim`, `UPDATE users SET role = ?` |
| DELETE | withdraw report, withdraw claim, delete notifications, delete user | `CALL sp_delete_report(?, ?)`, `DELETE FROM claims WHERE … AND status = 'PENDING'`, `DELETE FROM notifications WHERE user_id = ? AND is_read` |
| SELECT | every page | joins over views, GROUP BY/HAVING, ORDER BY, aggregates, sub-queries, window functions, recursive CTE (category filter), FULLTEXT |

Every statement uses `?` placeholders (prepared statements in mysql2), so user input is never concatenated into SQL.
Column names for ORDER BY and filters come from fixed whitelists.

### 9.3 Advanced features (the guidelines ask for at least 4)

1. **Triggers (16)** – validation (`trg_reports_validate_insert`, `trg_claims_validate`, `trg_matches_validate`),
   audit trail (`trg_reports_log_*` → `status_history`), automatic notifications (`trg_matches_notify`,
   `trg_claims_notify_*`), cascading workflow (`trg_matches_confirmed`, `trg_claims_approved`), security
   (`trg_users_guard_update`: the last admin cannot be demoted; `trg_users_normalize`). `FOLLOWS` sets trigger order.
2. **Stored procedures (8)** – `sp_create_report` (OUT parameter, tag parsing loop), `sp_review_claim`
   (**transaction** with `EXIT HANDLER … ROLLBACK; RESIGNAL` and `SELECT … FOR UPDATE` row lock),
   `sp_delete_report` (transactional delete with permission and state checks), `sp_confirm_match`,
   `sp_expire_stale_reports` (OUT count), `sp_refresh_monthly_trends`, `sp_record_login`, `sp_check_report`.
3. **Stored functions (4)** – `fn_rule_score` (rule part of hybrid matching), `fn_category_path` (WHILE loop),
   `fn_recovery_rate` (recursive CTE), `fn_failed_logins` (brute-force lock-out).
4. **Views (11)** – e.g. `v_report_details` (6-table join), `v_location_hotspots` (`RANK()` window), `v_recent_activity` (UNION),
   `v_users_public` (hides password hashes).
5. **Indexing** – composite B-tree indexes for the common filters, FULLTEXT index for keyword search, UNIQUE indexes
   on generated columns to enforce business rules. `EXPLAIN` demo in `05_queries.sql` (D6).
6. **Transactions and concurrency** – claim review and report deletion run in a single transaction; the claim row is
   locked with `FOR UPDATE`; demo D7 shows `START TRANSACTION … ROLLBACK`.
7. **Materialized-view emulation** – summary table `monthly_trends` rebuilt by a procedure.
8. **Database security** – least-privilege account `lf_app` (SELECT, INSERT, UPDATE, DELETE, EXECUTE only; it cannot
   DROP or ALTER), CHECK that only bcrypt hashes are stored, login audit + lock-out function.
9. **Hybrid SQL + vector matching** – see Section 10.

### 9.4 Constraints and integrity, enforced in the database

| Rule | Mechanism |
|---|---|
| e-mail format, phone digits, description ≥ 10 chars, scores in 0..1, reward ≥ 0 | CHECK |
| only FOUND items are held at a location; only LOST items carry a reward | CHECK across columns |
| event date not in the future; found items only at official collection points | trigger + `SIGNAL SQLSTATE '45000'` |
| a match must link LOST ↔ FOUND | trigger |
| no claiming your own found item, only OPEN/MATCHED items, blocked users cannot claim or report | trigger |
| one claim per user per item; one approved claim per item; one confirmed match per report | UNIQUE (incl. generated columns) |
| a user with reports cannot be deleted; deleting an item removes its report, tags and history | FK RESTRICT / CASCADE |
| at least one active admin | trigger |

## 10. Vector database implementation (ChromaDB)

### 10.1 Data model

| Concept | Value in this project |
|---|---|
| Database | ChromaDB `PersistentClient`, stored on disk in `ai-service/chroma_data/` |
| Collection | `lost_found_items` (one collection for LOST and FOUND, separated by metadata) |
| Record id | the MySQL `report_id` (as a string), so every vector maps back to exactly one SQL row |
| Document (what is embedded) | `title. description. Colour: …. Brand: …. Marks: …. Category: ….` built from `v_report_details` |
| Embedding | 384-dimensional float vector from **all-MiniLM-L6-v2** (sentence-transformers model, run locally through ONNX by ChromaDB's default embedding function; no API key) |
| Metadata | `{report_id, report_type, category_id, location_id}` |
| Index | HNSW (Hierarchical Navigable Small World graph) with `hnsw:space = cosine` |
| Similarity metric | cosine; semantic score = 1 − cosine distance, clamped to 0..1 |

Location and date are **not** embedded on purpose: they are exact facts and are scored by SQL (`fn_rule_score`).

### 10.2 How vectors are created, stored and kept in sync

| Event in MySQL | Action in ChromaDB |
|---|---|
| new report (`sp_create_report`) | `upsert` of the report's document → ChromaDB computes and stores the embedding |
| report text edited (`UPDATE items …`) | `upsert` again (same id, new embedding), then matching is re-run |
| report deleted (`sp_delete_report`) | `delete(ids=[report_id])` |
| setup / admin "Rebuild index" | collection dropped and rebuilt from all rows of `v_report_details` |

### 10.3 Retrieval strategy (hybrid matching)

1. A new LOST report is embedded; ChromaDB returns the 10 nearest **FOUND** records using a metadata filter
   `where={"report_type": "FOUND"}` (and the other way round for a new FOUND report).
2. MySQL keeps only candidates whose report is still `OPEN` (source of truth).
3. For each pair MySQL computes `fn_rule_score(lost, found)`: same category +0.50 (same parent +0.25),
   found within −1..3 days +0.30 (−3..10 days +0.15), same building +0.20.
4. `final = 0.7 × semantic + 0.3 × rule`; the top 5 are kept, and pairs with `final ≥ 0.60` are inserted into `matches`
   (`INSERT IGNORE` keeps the pair unique).
5. The AFTER INSERT trigger `trg_matches_notify` writes a notification for the owner of the lost item.

**Semantic search** (Smart Search page) embeds the query text and returns the top 8 records of the chosen type,
shown next to MySQL FULLTEXT results for the same text.

**Example.** "Lost white boAt Airdopes wireless earbuds along with the charging case" vs the found report
"Earbuds charging case": semantic 0.72, rule 1.00, final 0.80 → stored. Searching "lost earphones" gives
**0 FULLTEXT hits** (the word *earphones* appears nowhere) but the vector search ranks *Earbuds charging case* first.

### 10.4 The AI service API

The Next.js API never talks to ChromaDB directly; it calls the internal Python service (bound to 127.0.0.1)
with a shared secret in the `X-API-Key` header (compared with `hmac.compare_digest`).

| Endpoint | Purpose |
|---|---|
| `POST /reports/<id>/index` | embed + upsert one report, run hybrid matching, store matches |
| `GET /reports/<id>/preview` | live top-k candidates (not stored), shown on the report page |
| `DELETE /reports/<id>` | remove the vector of a deleted report |
| `GET /search?q=&type=&k=` | semantic search |
| `POST /reindex` | rebuild the collection from MySQL and re-match |
| `GET /health`, `GET /vectors/sample` | status and stored records (Database page, `show_vector_db.py`) |

## 11. Important queries

All 25 are in `database/05_queries.sql` and can be run live from the **Database** page. A selection:

```sql
-- GROUP BY + HAVING: buildings with more than 3 reports
SELECT l.building, COUNT(*) AS total, SUM(r.report_type = 'LOST') AS lost, SUM(r.report_type = 'FOUND') AS found
FROM reports r JOIN locations l ON l.location_id = r.location_id
GROUP BY l.building HAVING COUNT(*) > 3 ORDER BY total DESC;

-- Correlated sub-query: found items waiting longer than the average of their category
SELECT d.report_id, d.title, d.category, d.days_since_event
FROM v_report_details d
WHERE d.report_type = 'FOUND' AND d.status = 'OPEN'
  AND d.days_since_event > (SELECT AVG(d2.days_since_event) FROM v_report_details d2
                            WHERE d2.category_id = d.category_id AND d2.report_type = 'FOUND');

-- Recursive CTE (used by the category filter of the Reports page)
WITH RECURSIVE t AS (SELECT category_id FROM categories WHERE category_id = ?
                     UNION ALL SELECT c.category_id FROM categories c JOIN t ON c.parent_id = t.category_id)
SELECT * FROM v_report_details WHERE category_id IN (SELECT category_id FROM t);

-- Window function: competing claims for the same item (Claims page)
SELECT *, COUNT(*) OVER (PARTITION BY found_report_id) AS competing FROM v_pending_claims ORDER BY claimed_at;

-- FULLTEXT keyword search (Smart Search page)
SELECT d.report_id, d.title, MATCH(i.title, i.description, i.color, i.brand) AGAINST (?) AS score
FROM v_report_details d JOIN items i ON i.item_id = d.item_id
WHERE MATCH(i.title, i.description, i.color, i.brand) AGAINST (?) AND d.report_type = ?
ORDER BY score DESC LIMIT 8;

-- Hybrid matches: vector similarity (ChromaDB) + rule score (SQL)
SELECT match_id, lost_title, found_title, semantic_score, rule_score, final_score, status
FROM v_match_suggestions ORDER BY final_score DESC;
```

The full list covers: INNER/LEFT/SELF JOIN, anti-join, NOT EXISTS, IN sub-query, correlated sub-query, scalar
sub-query, GROUP BY/HAVING, `WITH ROLLUP`, CASE, `RANK()`, running total `SUM() OVER`, CTE, recursive CTE, FULLTEXT,
views, stored functions, many-to-many aggregation.

## 12. System architecture

```
 Browser (React pages, no DB access)
        │  HTTPS/HTTP, httpOnly JWT cookie
        ▼
 ┌──────────────────── Next.js 16 (web/) ─────────────────────┐
 │ proxy.js        login required for every page and API     │
 │ app/(main)/...  pages: dashboard, reports, search, claims, │
 │                 notifications, users, database, profile   │
 │ app/api/...     API layer (route handlers):                │
 │                 auth (bcrypt + JWT), role checks,          │
 │                 validation, prepared SQL statements        │
 └───────┬───────────────────────────────────┬────────────────┘
         │ mysql2 pool                       │ HTTP + X-API-Key
         │ account lf_app (least privilege)  ▼
         │                    ┌──── AI service (ai-service/, Python Flask, 127.0.0.1:5001) ───┐
         │                    │ embed text → ChromaDB upsert/query (cosine, HNSW)            │
         │                    │ hybrid score = 0.7 × semantic + 0.3 × fn_rule_score() (SQL)  │
         │                    └──────────┬───────────────────────────────┬─────────────────────┘
         ▼                               ▼                               ▼
 ┌──────────── MySQL 8 ────────────┐  (reads candidates,       ┌──── ChromaDB ────┐
 │ 15 tables · 11 views            │◀─ INSERT INTO matches)    │ lost_found_items │
 │ 16 triggers · 8 procedures      │                           │ 384-d embeddings │
 │ 4 functions · source of truth   │                           │ + metadata       │
 └─────────────────────────────────┘                           └──────────────────┘
```

**Request example – reporting a found item:** browser → `POST /api/reports` → validation → `CALL sp_create_report`
(triggers validate, write history) → `POST /reports/{id}/index` on the AI service → ChromaDB upsert + nearest LOST items
→ `fn_rule_score` in MySQL → `INSERT INTO matches` → trigger notifies the owner → JSON response → report page.

### Security summary

| Guideline | Implementation |
|---|---|
| No hard-coded credentials | All secrets in `.env` (git-ignored); `.env.example` has placeholders; both apps refuse to start a request without them |
| Passwords not in plain text | bcrypt (cost 10, per-user salt) in `users.password_hash`; DB CHECK rejects anything that is not a bcrypt hash; MySQL stores `lf_app`'s password as a caching_sha2 hash |
| Authentication, 2+ roles | e-mail + password → signed JWT (HS256, 8 h) in an httpOnly, SameSite=Lax cookie; roles STUDENT, STAFF, ADMIN checked in `proxy.js` and again in every API route; role/status re-read from MySQL on every request |
| Brute force | `login_audit` + `fn_failed_logins`: 5 failures in 15 min → HTTP 429 |
| SQL injection | prepared statements only, whitelisted sort/filter values, showcase queries chosen by index (no SQL from the browser), `multipleStatements` off |
| Least privilege | the app connects as `lf_app` (SELECT, INSERT, UPDATE, DELETE, EXECUTE on `lost_found`); root is used only by the setup script |
| Internal service | AI service listens on 127.0.0.1 and requires the shared API key |

## 13. Screenshots

| | |
|---|---|
| Login with demo accounts ![](screenshots/01_login.png) | Student dashboard ![](screenshots/02_dashboard_student.png) |
| Reports table with filters ![](screenshots/03_reports_filtered.png) | Report form (FOUND) ![](screenshots/04_report_form.png) |
| Report detail: stored matches + live vector preview ![](screenshots/05_report_detail_matches.png) | Smart Search: FULLTEXT vs vector ![](screenshots/06_search_keyword_vs_semantic.png) |
| Notifications (written by triggers) ![](screenshots/07_notifications.png) | Admin dashboard ![](screenshots/08_dashboard_admin.png) |
| Claims review (admin) ![](screenshots/09_claims_admin.png) | User management + login audit ![](screenshots/10_admin_users.png) |
| Database page: both DBs + showcase queries ![](screenshots/11_database_page.png) | Profile / change password ![](screenshots/12_profile.png) |

## 14. Testing

`tests/run_tests.py` runs **42 end-to-end test cases** against the live system (website API, AI service, MySQL and
ChromaDB) and writes `docs/TEST_RESULTS.md`. They cover authentication and roles, password hashing, lock-out,
SQL injection, every trigger and procedure, CHECK/UNIQUE/FK constraints, the vector matching and search,
the full claim workflow (transaction + cascades), DML UPDATE/DELETE and all 25 showcase queries.

**Result: 42 of 42 passed.** Full table: [TEST_RESULTS.md](TEST_RESULTS.md).

| ID | Test case | Result |
|---|---|---|
| T11 | New account stores only a bcrypt hash | PASS |
| T13 | Account locked after 5 failed logins | PASS |
| T14 | Plain-text password rejected by CHECK | PASS |
| T15 | App DB account cannot DROP tables | PASS |
| T21 | New FOUND "grey Casio calculator…" matched by meaning to lost calculator; owner notified by trigger | PASS |
| T22 | "lost earphones": FULLTEXT 0 results, vector search finds the earbuds | PASS |
| T25 | `sp_delete_report`: only owner; history cascades; vector removed | PASS |
| T33 | Admin approval: one transaction, both reports CLAIMED, competing claim auto-rejected, claimant notified | PASS |
| T37 | Last active admin cannot be demoted (trigger) | PASS |

## 15. Conclusion and future enhancements

The project shows that a relational database and a vector database solve different parts of the same problem.
MySQL guarantees correctness: normalized tables, constraints, triggers and transactions keep every report, match
and claim consistent and auditable, and views, functions and window queries power the dashboards. ChromaDB adds
understanding: by comparing embeddings it matches items that people describe in different words, which keyword
search cannot do. The hybrid score combines both, and keeping MySQL as the source of truth means the vector index
can always be rebuilt.

**Future enhancements**
* Photo upload and image embeddings (multi-modal matching, e.g. CLIP) in a second Chroma collection.
* E-mail / SMS / push notifications in addition to the in-app table.
* Login through the college single sign-on; QR-code labels for collection points.
* Learn the 0.7 / 0.3 weights from confirmed matches instead of fixing them.
* Scheduled jobs (MySQL EVENT) to expire stale reports and refresh statistics automatically.
* Deploy with HTTPS (then `COOKIE_SECURE=true`) and MySQL replication for availability.
