# BriefDesk: pitch prototype

Demo data only: 10 anonymized inquiries and 12 past projects, copied into each visitor's private workspace. Live demo: see the link in this repository's About section.

## What it shows
A services team deciding which project inquiries to pursue. Open a brief, see up to three past projects that match it (each with a link to its source record and the reason it matches), see what to ask the client before quoting, edit those questions, then mark the inquiry for follow-up or pass on it. An AI agent with two tools (search the project library, get one past engagement) does the analysis.

## Stack
| Folder | What | Railway service |
|---|---|---|
| `api/` | Python 3.12, FastAPI, SQLAlchemy 2, psycopg 3, Pydantic 2, Anthropic SDK. Dockerfile. | `api` |
| `web/` | Next.js (React, TypeScript), Tailwind. Calls the api through its own `/api/*` rewrite. | `web` |
| PostgreSQL | All data, one private workspace per browser. Tables are created on startup. | `Postgres` |

## Run locally
Requirements: Python 3.12, Node >= 20.9, a PostgreSQL database.

    # api on :8000
    cd api
    python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
    DATABASE_URL=postgresql://user@127.0.0.1:5432/briefdesk .venv/bin/uvicorn main:app --port 8000

    # web on :3000 (proxies /api/* to the api)
    cd web
    npm install
    API_INTERNAL_URL=http://localhost:8000 npm run build
    API_INTERNAL_URL=http://localhost:8000 npm start

Or build the api image: `docker build -t briefdesk-api api/` and run it with `-e DATABASE_URL=... -e PORT=8000 -p 8000:8000`.

## Production
- api: the Dockerfile runs `uvicorn main:app --host 0.0.0.0 --port $PORT`.
- web: `npm run build && npm start` (binds 0.0.0.0:$PORT). `API_INTERNAL_URL` must be set before the build (the `/api` rewrite is fixed at build time) and at runtime.

## Health
- api: `GET /health` and `GET /api/health` -> `{"status":"ok"}`
- web: `GET /healthz` -> `{"status":"ok"}`

## Environment variables
Names only; see `api/.env.example` and `web/.env.example`. Values live in Railway variables.
- api: `DATABASE_URL` (required), `ANTHROPIC_API_KEY` (optional: without it, sample briefs show their stored sample analysis and your own briefs use keyword matching), `AI_MODEL` (optional), `COOKIE_SECURE` (optional).
- web: `API_INTERNAL_URL` (required).

## Demo flags
Add to a page URL; the page forwards it to the api.
- `?simulate=slow` (4 s delay)
- `?simulate=error` (500 with a readable message)
- `?simulate=seeded` (no model call: sample analysis on sample briefs, keyword matching on your own; sticky for the tab)
- `?simulate=timeout` (the next run times out after 3 s; also the "Demo: make the next run time out" checkbox)
- `?simulate=limit` (the run is refused as if today's limit were reached)

## Limits in this demo
10 AI runs per workspace per UTC day, 20 per network per hour, 100 per server per day. Briefs up to 6,000 characters, questions up to 300, imports up to 20 briefs and 200 KB, 50 briefs and 50 projects per workspace. Workspaces unused for 7 days are deleted. Reset deletes your workspace's data for good and restores the sample set.

## Scope
Included: brief review with the AI agent and its evidence, open questions you can edit, follow-up or pass; CSV and REST import matched by ID (no duplicates, reviewer edits kept); your own briefs and library records in a private workspace; permanent reset; usage limits.
Not included: login and user accounts, a connection to a real inquiry source, automated tests, database migrations, a job queue, alerts, a guide to updating the project library.
Next steps: automated tests, the library update guide, login, and the real inquiry source.

## Verification
Checked by hand in Chrome on 2026-12-19 (desktop and 375 px mobile). No automated tests by design.
