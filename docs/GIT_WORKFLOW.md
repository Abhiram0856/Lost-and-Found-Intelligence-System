# Git and GitHub plan (individual commits)

The guidelines ask for a Git repository with **individual commits from each member**. This zip has no Git history on
purpose: the commits must be made by you and your teammate from your own GitHub accounts.

## 1. One-time setup (Member 1)

1. Create an empty **private** repository on GitHub, e.g. `lost-found-intelligence` (no README, no .gitignore).
2. Add Member 2 as a collaborator (*Settings → Collaborators*).
3. In the unzipped project folder:

```bat
git init
git branch -M main
git config user.name "Your Name"
git config user.email "your-github-email@example.com"
git remote add origin https://github.com/<your-user>/lost-found-intelligence.git
```

`.gitignore` already excludes `.env`, `node_modules`, `.next`, `venv` and `chroma_data`. **Never commit `.env`.**
Check with `git status` before every commit that `.env` is not listed.

## 2. Suggested commit plan

Commit in this order (each member commits only their own files, from their own machine and account).
After each commit run `git push`; the other member runs `git pull` before starting.

| # | Who | Files | Commit message |
|---|---|---|---|
| 1 | Member 1 | `.gitignore`, `.env.example`, `README.md` | `Project skeleton, env template and README` |
| 2 | Member 1 | `database/01_schema.sql` | `Relational schema: tables, keys, constraints, indexes` |
| 3 | Member 2 | `database/03_views.sql` | `Reporting views` |
| 4 | Member 1 | `database/02_functions_triggers.sql` | `Stored procedures, functions and triggers` |
| 5 | Member 2 | `database/04_sample_data.sql` | `Campus sample data with bcrypt password hashes` |
| 6 | Member 2 | `database/05_queries.sql` | `Showcase queries and demonstrations` |
| 7 | Member 1 | `ai-service/config.py`, `ai-service/services/`, `ai-service/requirements.txt` | `Vector DB layer and hybrid matching engine` |
| 8 | Member 1 | `ai-service/app.py`, `ai-service/setup_db.py`, `ai-service/show_vector_db.py` | `AI service API and one-command setup` |
| 9 | Member 2 | `web/package.json`, `web/package-lock.json`, `web/next.config.mjs`, `web/jsconfig.json`, `web/lib/`, `web/proxy.js`, `web/scripts/` | `Next.js setup, DB pool, auth and validation helpers` |
| 10 | Member 2 | `web/app/api/` | `API layer: auth, reports, matches, claims, search, admin` |
| 11 | Member 1 | `web/app/layout.js`, `web/app/globals.css`, `web/components/`, `web/app/login/`, `web/app/register/`, `web/app/(main)/` | `Web pages: dashboard, reports, search, claims, admin` |
| 12 | Member 2 | `tests/` | `End-to-end test cases` |
| 13 | Both | `docs/` (split the files) | `Report, ER diagram, test results, screenshots` |

Example for one commit:

```bat
git add database/01_schema.sql
git commit -m "Relational schema: tables, keys, constraints, indexes"
git push -u origin main
```

Member 2 first runs `git clone https://github.com/<member1>/lost-found-intelligence.git`, copies their files into the
cloned folder, then uses the same `git add / commit / push` steps.

## 3. Good practice to show in the demo

* `git log --oneline --graph --author="Name"` shows each member's commits.
* Keep committing real changes as you work (small fixes, UI tweaks, extra queries); do not squash everything into one commit.
* Optionally use a branch per feature (`git checkout -b feature/claims`) and merge through a Pull Request on GitHub.
