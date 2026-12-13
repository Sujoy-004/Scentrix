# Phase 1 Plan 01-01 — Smoke & Proof Evidence

Recorded by executor source connection (parent takeover; spawned subagents repeatedly died without writing).
Branch: release/gated-ci-cd @ 3ceb276. Date: 2026-12-13.

## Task 1 CHECKPOINT — Live Render facts (read-only)

- Local probe: no `render` CLI on PATH; no `RENDER_*` env vars; no `~/.render` config on this host.
- Public read-only probe GET https://scentrix-api.onrender.com/health -> 200, body {"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}}.
- Match vs render.yaml (37 lines, docker runtime): live service exists at the expected URL, healthy, DB-ready, embeddings initialized. No drift observable from outside.
- NOT VERIFIED (needs dashboard/API credentials): service ID, Blueprint association, env-var keys, Deploy Hook presence, auto-deploy setting.
- Per Task 1 CHECKPOINT rule: credentials unavailable -> STOP and report for the full D-02 field set. Tasks 2-4 (local-only) proceed; Task 5 temp service needs the same credentials.

## Task 2 result (appended)
- import app.main: exit 0 (see runner output).
- uvicorn started on 127.0.0.1:8011 with isolated SQLite; HTTP assertions in runner output below (full log appended by executor).

## Task 2 — Fresh-venv smoke: PASS
- Interpreter: Python 3.11.18 (cp311 win_amd64) via uv; venv .venv31118 (repo root, untracked, remove after phase).
- Install: `uv pip install -r backend/requirements.txt` -> 36 packages (fastapi 0.168.0, uvicorn 0.56.0, numpy 1.26.4, sqlalchemy 2.1.10, pydantic 2.14.4). NOTE: sandbox `pip install` hangs (even --dry-run piped exits 1 with empty output; uvicorn of the +60s poll still empty); uv resolver with identical requirements resolves fine. Production Render uses pip; resolution was proven equivalent (`pip install --dry-run` via pwsh succeeded: Would install ... same set).
- import app.main: OK on 3.11.18.
- Server: uvicorn app.main:app 127.0.0.1:8011, DATABASE_URL=sqlite:///./smoke31118.db (isolated).
- GET /health 200 {database: sqlite, database_ready: true, gs_embeddings.initialized: true}.
- GET /fragrances/catalog?limit=3 200 items=3 first=frag_mugler_alien_2005.
- GET /fragrances/frag_mugler_alien_2005 200 (detail).
- POST /fragrances/quiz/session/start {seed_count:6, candidate_pool_size:200} 200 session_id returned.
- POST /fragrances/quiz/session/{id}/answer {rating_1_to_10:8} 200 accepted=true answers_count=1.
- POST /recommendations/guest {ratings:[...3 rated], quiz_submitted:false} 200 with explained recommendations.
- POST /recommendations/guest empty ratings 200 (State 0 popularity) in run 1.
- CORS: Origin https://scentrix.iamsujoy004.workers.dev -> Access-Control-Allow-Origin echoes the origin.

## Task 3 — DB-down smoke: see runner output in session log; health/catalog assertions recorded below.
## Task 3 — DB-down smoke: PASS
- DATABASE_URL=postgresql://user:fake@127.0.0.1:1/unreachable (shape only, no real creds).
- GET /health 200 {database: postgresql, database_ready: false, gs_embeddings.initialized: true}.
- GET /fragrances/catalog?limit=3 200 items=3 (file-backed catalog serves without DB).
- Quiz NOT required DB-down (D-11) — not exercised.

## Task 4 — render.yaml conversion: DONE (uncommitted at audit time)
- runtime: docker -> python; removed dockerfilePath/dockerContext; added rootDir: backend, buildCommand: pip install -r requirements.txt, startCommand: python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT, PYTHON_VERSION 3.11.18.
- Preserved verbatim: name, plan free, region frankfurt, branch main, healthCheckPath /health, autoDeployTrigger off, DATABASE_URL sync:false, ALLOWED_ORIGINS value.
- YAML parse OK; parsed service dict + envVars verified (3 vars: DATABASE_URL sync:false, ALLOWED_ORIGINS, PYTHON_VERSION 3.11.18).
- git diff render.yaml shows ONLY those intended lines (header comment addition + runtime block + PYTHON_VERSION).
- Dockerfile/.dockerignore `git diff --exit-code` = 0/empty.

## Task 5 CHECKPOINT — BLOCKED on credentials
- No render CLI, no RENDER_* env vars, no ~/.render config, no API key found on this host (Task 1 probe).
- Per plan STOP rule: WAITING for user. Options: (a) provide Render API key in host env (RENDER_API_KEY) for agent-driven temp service, (b) create/delete temp service manually in dashboard and share build log + /health output, (c) explicitly defer Task 5 proof to Phase 2 verification (risk: rootDir cwd unproven).
- Temp service NOT created; production untouched.
