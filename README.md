# Lost and Found Intelligence System

A DBMS mini project that helps a college campus reunite people with their lost belongings.
Users report **lost** or **found** items, the system **matches them by meaning** (not only by keywords),
and admins verify ownership claims before an item is handed back.

| Layer | Technology | Role |
|---|---|---|
| Database 1 (SQL) | **MySQL 8** | Source of truth: 15 tables, 11 views, 16 triggers, 8 procedures, 4 functions |
| Database 2 (NoSQL, vector) | **ChromaDB** | 384-d embeddings of item descriptions, cosine similarity, HNSW index |
| Web interface | **Next.js 16** (React) | Pages + API layer (route handlers); login with roles Student / Staff / Admin |
| AI service | **Python + Flask** | Embeds text, queries ChromaDB, computes the hybrid match score |

![Dashboard](docs/screenshots/02_dashboard_student.png)

Full documentation: **[docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md)** (problem statement, ER diagram, relational schema,
data dictionary, SQL and vector DB implementation, architecture, screenshots, testing, conclusion).

---

## Team Members

| Name | SRN |
|---|---|
| Abhiram | PES1UG24CS232 |
| Vamsi | PES1UG24CS201 |

Developed collaboratively as part of the Database Management Systems (DBMS) course, Department of Computer Science and Engineering, PES University.

---

## 1. Requirements (Windows, macOS or Linux)

* **MySQL 8.0** (Server running, you know the root password)
* **Python 3.10, 3.11 or 3.12** (64-bit)
* **Node.js 20 or newer** (LTS from nodejs.org; includes `npm`)
* Internet the first time (Python/npm packages and the ~80 MB embedding model are downloaded once)

## 2. Configure (once)

Open **Command Prompt** in the unzipped `lost_found_system` folder and copy the template:

```bat
copy .env.example .env
notepad .env
```

Fill in:

| Variable | What to put |
|---|---|
| `MYSQL_ADMIN_PASSWORD` | your MySQL **root** password (used only by the setup script) |
| `DB_PASSWORD` | a new password for the app's own MySQL account `lf_app` (setup creates it) |
| `JWT_SECRET` | any long random text, 32+ characters |
| `AI_SERVICE_KEY` | another long random text |

Keep the quotes around a value if it contains `#` or spaces. `.env` is in `.gitignore`: never commit it.
Tip: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` prints a good random secret.

## 3. Install and create the databases (once)

Type each line separately:

```bat
cd ai-service
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python setup_db.py
```

Expected output of the last command:

```
[mysql]    loaded 01_schema.sql
[mysql]    loaded 02_functions_triggers.sql
[mysql]    loaded 03_views.sql
[mysql]    loaded 04_sample_data.sql
[mysql]    app account 'lf_app' ready (SELECT, INSERT, UPDATE, DELETE, EXECUTE)
[chromadb] indexed 44 reports into collection 'lost_found_items'
[matching] stored 16 new match suggestions
```

Then, in a **second** Command Prompt:

```bat
cd lost_found_system\web
npm install
```

(macOS/Linux: use `source venv/bin/activate` instead of `venv\Scripts\activate`, and `cp` instead of `copy`.)

## 4. Run (every time) – two windows

**Window 1 – AI / vector service**

```bat
cd lost_found_system\ai-service
venv\Scripts\activate
python app.py
```

**Window 2 – website**

```bat
cd lost_found_system\web
npm run dev
```

Open **http://localhost:3000** and sign in. The login page has buttons that fill in these demo accounts:

| Role | E-mail | Password |
|---|---|---|
| Admin | `lakshmi.admin@college.edu` | `Admin@123` |
| Staff | `anitha.cse@college.edu` | `Staff@123` |
| Student | `arjun.v@student.college.edu` | `Student@123` |
| Student | `karthik.r@student.college.edu` | `Student@123` |

All 15 sample users follow the same pattern (admins `Admin@123`, staff `Staff@123`, students `Student@123`).
In the database these are stored only as bcrypt hashes.

Reset all demo data at any time with `python setup_db.py` (in window 1, AI service stopped).

## 5. Run the tests

With both windows running and fresh data (`python setup_db.py`):

```bat
cd lost_found_system
ai-service\venv\Scripts\python tests\run_tests.py
```

42 end-to-end test cases run against the live system and the results are written to `docs/TEST_RESULTS.md`.
The tests change data, so run `python setup_db.py` again afterwards for a clean demo.
(`requests` is installed with the AI service requirements.)

## 6. Showing the databases in the evaluation

* **Database page** (sign in as admin or staff): exact row counts of all 15 tables, constraints, views, procedures,
  functions, indexes, the ChromaDB collection with stored documents, metadata and embedding numbers, and the
  25 showcase queries, each runnable with one click.
* **MySQL Workbench / MySQL Command Line Client**: `USE lost_found; SHOW TABLES; SHOW TRIGGERS; SHOW PROCEDURE STATUS WHERE Db='lost_found';`
  and run the demonstrations D1–D14 at the end of `database/05_queries.sql` (trigger errors, OUT parameters,
  rollback, ALTER/DROP, the CHECK that blocks plain-text passwords).
* **ChromaDB**: `python show_vector_db.py "lost earphones"` (in `ai-service`, venv active) prints the collection,
  sample records with their 384-dimension embeddings, and a live semantic search.

## 7. Demo script (about 6 minutes)

1. Sign in as **Karthik** (student). Dashboard: totals, recovery rate, charts and hotspots come from MySQL views.
2. **Smart Search** `lost earphones`: MySQL FULLTEXT finds nothing, ChromaDB finds *Earbuds charging case*.
3. Open **Reports → #29 Casio scientific calculator** (Karthik's): no match yet.
4. Sign in as **Rahul** (`rahul.n@student.college.edu`) in a private window, **Report Found**:
   *"grey Casio calculator with numbers scratched on the back, found in main block corridor"*, location *Main Block –
   Ground Floor Corridor*, kept at *Admin Block – Lost & Found Office*. The report already has a match.
5. Back as Karthik: 🔔 notification (inserted by trigger `trg_matches_notify`). Open it, click **That's mine**
   (`sp_confirm_match`, the trigger sets both reports to MATCHED), then **Submit claim** with proof.
6. As Rahul, try to claim it yourself → refused by trigger `trg_claims_validate`.
7. Sign in as **admin** → **Claims** → Approve. `sp_review_claim` runs one transaction; triggers set both reports to
   CLAIMED and notify Karthik. The status history on the report shows each change.
8. **Users** page: block a student (they can no longer log in), see the login audit. **Database** page: run queries.

## 8. Project structure

```
lost_found_system/
├── .env.example                 configuration template (copy to .env)
├── database/                    all SQL (DDL, programs, views, data, queries)
│   ├── 01_schema.sql            CREATE DATABASE/TABLE, constraints, indexes, ALTER section
│   ├── 02_functions_triggers.sql  4 functions, 8 procedures, 16 triggers
│   ├── 03_views.sql             11 views
│   ├── 04_sample_data.sql       sample data (bcrypt hashes, 44 reports)
│   └── 05_queries.sql           25 showcase queries + demonstrations D1–D14
├── ai-service/                  Python: vector DB + hybrid matching (internal API on 127.0.0.1:5001)
│   ├── app.py                   REST API (X-API-Key protected)
│   ├── setup_db.py              loads the SQL, creates the lf_app account, builds the vector index
│   ├── show_vector_db.py        prints ChromaDB contents for the demo
│   └── services/                sql_db.py (PyMySQL), vector_db.py (ChromaDB), matching.py
├── web/                         Next.js app
│   ├── proxy.js                 login check before every page/API
│   ├── lib/                     db.js (mysql2 pool), auth.js (JWT), ai.js, validate.js, api.js
│   ├── app/api/                 API layer (route handlers)
│   ├── app/(main)/              pages: dashboard, reports, search, claims, notifications, admin, database, profile
│   └── app/login, app/register
├── tests/run_tests.py           42 end-to-end test cases
└── docs/                        PROJECT_REPORT.md, ER diagram, TEST_RESULTS.md, VIVA_QA.md, GIT_WORKFLOW.md, screenshots
```

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| `Missing environment variable …` | `.env` is missing or a value is empty. It must be in the `lost_found_system` folder (next to `.env.example`). |
| `Access denied for user 'root'` during setup | `MYSQL_ADMIN_PASSWORD` in `.env` is wrong. |
| `Access denied for user 'lf_app'` on the website | Run `python setup_db.py` again after changing `DB_PASSWORD`; keep quotes if it contains `#`. |
| `Can't connect to MySQL server` | Start the MySQL service (Windows: *Services → MySQL80 → Start*). |
| Website says *AI service unavailable* | Window 1 is not running, or `AI_SERVICE_KEY` differs. The rest of the site keeps working. |
| `'cryptography' package is required` | `pip install -r requirements.txt` again inside the venv. |
| `This function has none of DETERMINISTIC …` | Run once as root in MySQL: `SET GLOBAL log_bin_trust_function_creators = 1;` then `python setup_db.py`. |
| `pip install chromadb` fails | Use 64-bit Python 3.10–3.12 and `python -m pip install --upgrade pip`. |
| Port 3000 is busy | `npm run dev -- -p 3001` and open http://localhost:3001 |
| Login keeps failing after many tries | 5 wrong passwords lock the account for 15 minutes (by design), or reset with `python setup_db.py`. |
