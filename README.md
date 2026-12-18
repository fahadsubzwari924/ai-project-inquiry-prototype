# BriefDesk: pitch prototype

Demo data only: 10 anonymized inquiries and 12 past projects, copied into each visitor's private workspace. Live demo: see the link in this repository's About section.

## What it shows
A services team deciding which project inquiries to pursue. Open a brief, see up to three past projects that match it (each with a link to its source record and the reason it matches), see what to ask the client before quoting, edit those questions, then mark the inquiry for follow-up or pass on it. An AI agent with two tools (search the project library, get one past engagement) does the analysis.

## Stack
| Folder | What | Railway service |
|---|---|---|
| `api/` | Python 3.12, FastAPI, SQLAlchemy 2, psycopg 3, Pydantic 2, Anthropic SDK. Dockerfile. | `api` |
| `web/` | Next.js (React, TypeScript), Tailwind. Calls the api through its own `/api/*` rewrite. Dockerfile. | `web` |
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

Or with Docker: `docker build -t briefdesk-api api/` and run it with `-e DATABASE_URL=... -e PORT=8000 -p 8000:8000`; `docker build --build-arg API_INTERNAL_URL=http://host.docker.internal:8000 -t briefdesk-web web/` and run it with `-e PORT=3000 -p 3000:3000`.

## Production
- api: the Dockerfile runs `uvicorn main:app --host 0.0.0.0 --port $PORT`.
- web: the Dockerfile (Node 22, multi-stage, runs as a non-root user) builds with the `API_INTERNAL_URL` build arg and runs `next start -H 0.0.0.0 -p $PORT`. `API_INTERNAL_URL` must be set before the build (the `/api` rewrite is fixed at build time) and at runtime; on Railway, the service variable of that name is passed as the build arg. Without Docker: `npm run build && npm start`.

## Health
- api: `GET /health` and `GET /api/health` -> `{"status":"ok"}`
- web: `GET /healthz` -> `{"status":"ok"}`

## Environment variables
Names only; see `api/.env.example` and `web/.env.example`. Values live in Railway variables.
- api: `DATABASE_URL` (required), `ANTHROPIC_API_KEY` (optional: without it, sample briefs show their stored sample analysis and your own briefs use keyword matching), `AI_MODEL` (optional), `COOKIE_SECURE` (optional), `PULL_SOURCE_URL` (optional: the REST source for "Pull from REST API"; empty means the built-in sample feed).
- web: `API_INTERNAL_URL` (required).

## Demo flags
Add to a page URL; the page forwards it to the api.
- `?simulate=slow` (4 s delay)
- `?simulate=error` (500 with a readable message)
- `?simulate=seeded` (no model call: sample analysis on sample briefs, keyword matching on your own; sticky for the tab)
- `?simulate=timeout` (the next run times out after 3 s; also the "Demo: make the next run time out" checkbox)
- `?simulate=limit` (the run is refused as if today's limit were reached)
- `?video=off` on `/` (skips the first-visit explainer video without remembering it; "Watch how it works" still opens it)

The start page plays a 25-second explainer (`web/public/briefdesk-explainer.mp4`) once per browser, muted, with "Sound on" and "Skip"; closing it is remembered in localStorage (`bd_explainer_seen`).

## Limits in this demo
10 AI runs per workspace per UTC day, 20 per network per hour, 100 per server per day. Briefs up to 6,000 characters, questions up to 300, imports up to 20 briefs and 200 KB, 50 briefs and 50 projects per workspace. Workspaces unused for 7 days are deleted. Reset deletes your workspace's data for good and restores the sample set.

## Updating the project library
The analysis only knows what's in the library, so keep it current. Every run reads the library as it is at that moment; nothing needs rebuilding.

- **Add a project:** Project library → "Add project". Title and summary are required. Finished on (YYYY-MM-DD, not in the future), client type, capabilities, integrations and a one-line lesson are optional.
- **Edit or remove one:** open the project, change it and click "Save project", or click "Delete project". Briefs that linked to a deleted project keep their old analysis, with that match flagged as deleted, until you run them again; a new run never links to a project that no longer exists.
- **What the search reads:** title, summary, client type, capabilities and integrations (Postgres full-text search, English). Write the summary in the words clients use ("failed-payment retries", "two-way Google Calendar sync"), and list the tools by name under integrations (Stripe, Shopify, Google Calendar). Capabilities and integrations are comma-separated, up to 20 each, 40 characters each.
- **Check the result:** open a brief and click "Run again". The new project should show under "Matching past projects" with its own source link, and "How these were found" lists the search and lookup calls.
- **Through the API:** `GET /api/projects`, `POST /api/projects`, `GET|PUT|DELETE /api/projects/{id}` with JSON `{title, client_type, finished_on, summary, capabilities, integrations, lesson}`. Validation errors come back as 400 with a readable `message`.
- Limits: 50 projects per workspace in this demo; summaries up to 2,000 characters.

## Pulling briefs from a REST source
Import → "Pull from REST API" calls `POST /api/import/pull`. The api fetches briefs from a REST feed and imports them with the same rules as CSV and REST imports: matched by ID, no duplicates, reviewer edits and decisions kept, up to 20 briefs per pull. In this demo the feed is a built-in sample (`GET /api/sample-source/briefs`, three briefs: INQ-2041 and INQ-2045 as stored, plus a new INQ-2061), so the first pull shows 1 new, 0 updated, 2 unchanged and a repeat pull shows 0 new, 0 updated, 3 unchanged. Pulled briefs show "REST API (pull)" in their import history. The source address comes from config only (`PULL_SOURCE_URL`, default the built-in feed); nothing a visitor types chooses it. A real connection would set that one variable to the client's inquiry system (plus its credentials).

## Scope
Included: brief review with the AI agent and its evidence, open questions you can edit, follow-up or pass; CSV import, REST push import and REST pull from a sample feed, all matched by ID (no duplicates, reviewer edits kept); your own briefs and library records in a private workspace; a guide to updating the project library (above); permanent reset; usage limits.
Not included: login and user accounts, a connection to the client's real inquiry source (the pull reads a built-in sample feed), automated tests, database migrations, a job queue, alerts.
Next steps: connect the pull to the real inquiry source, login, and automated tests.

## Verification
Checked by hand in Chrome on 2026-12-19 (desktop and 375 px mobile). No automated tests by design.
