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

## Task 5 — Temporary Render native proof (Option 2, manual creation by user)

Status: PASS — user manually created the temporary service via the Render dashboard (Option 2) and reported successful native build + runtime verification. Previous WAITING checkpoint text preserved below as history; superseded by the Final Verdict section at the end of this file.

### Expected configuration (user creates exactly this)
- Service name: `scentrix-api-native-check`
- Repository: `Sujoy-004/Scentrix`, Branch: `release/gated-ci-cd`
- Runtime: Python; Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Python version: `3.11.18`; Instance: Free; Region: Frankfurt
- Health check path: `/health`; Auto-deploy: Off

### Isolation requirements (binding)
1. Do NOT connect to production Neon. 2. Do NOT copy prod DATABASE_URL/secrets. 3. Leave DATABASE_URL unset so the local SQLite default is used. 4. Do NOT attach to the production Blueprint. 5. Do NOT modify the production service. 6. Do NOT trigger production deployments.

### Evidence to supply (after first deploy goes live)
- Temporary service URL (expected: https://scentrix-api-native-check.onrender.com)
- Build log excerpts proving: native Python runtime, Python 3.11.18, dependency install success
- Deploy/start log excerpts proving: uvicorn binds the injected $PORT, no errors
- Output of: GET /health (status + body)
- Output of: GET /fragrances/catalog?limit=3 (status + first item ids)

### Agent verification checklist (on receipt)
[x] Build log: native Python + 3.11.18 confirmed
[x] Dependencies install successfully
[x] Application starts without errors; uvicorn binds injected $PORT (10000)
[x] GET /health 200; database_ready=true (temporary SQLite); gs_embeddings.initialized=true
[x] GET /fragrances/catalog returns valid data (3 records)
[x] Temp URL + deployment identity recorded (see Final Verdict); deletion instruction outstanding — user to delete temp service, agent to verify by probe (404 expected after delete)

### Probes so far
- 2026-12-13 before creation: GET https://scentrix-api-native-check.onrender.com/health -> 404 Not Found (service does not exist yet).
- git status clean (no agent changes for this task).

### Final Verdict — Task 5: PASS (2026-12-13)

Verified native-runtime behavior (temporary service `scentrix-api-native-check`):
- Render native Python 3.11.18 build succeeded.
- All backend dependencies installed successfully.
- Uvicorn started successfully on injected port 10000.
- `/health` returned HTTP 200 with SQLite ready (`database_ready: true`) and embeddings initialized (`gs_embeddings.initialized: true`).
- Catalog endpoint returned three records from the 4,559-item catalog.
- Temporary service URL: https://scentrix-api-native-check.onrender.com
- Render deployed source SHA: a579425.
- Native deployment was configured manually through the dashboard, not through render.yaml.

Still UNVERIFIED (explicitly not proven by this check):
- Production Blueprint synchronization: whether applying the converted render.yaml to the production scentrix-api service reproduces this manually-configured shape exactly.
- Production migration: the live production service was not modified, switched, or redeployed; no production Neon connection was used by the temporary service.

Isolation held: temporary service used local SQLite default, no production DATABASE_URL/secrets copied, production service untouched, no production deployment triggered.

Next action: user deletes the temporary service; agent verifies deletion by probe (404 expected). Plan 01-02 may now proceed per its Wave-2 dependency on this proof.

## Task 6 — Scope + authorization audit (Plan 01-01): PASS

- `git diff --exit-code backend/Dockerfile .dockerignore` = clean/empty (rollback artifacts byte-unchanged).
- Plan 01-01 changes confined to `render.yaml` (commit 4b5e1c1) + planning artifacts; no backend/app code touched.
- No merge, no push to main, no production deploy: production `scentrix-api` untouched, Deploy Hook never called by this plan, `autoDeployTrigger: "off"` preserved in render.yaml.
- Production Blueprint synchronization + production migration remain explicitly UNVERIFIED (Phase 2 gate) — the Task 5 proof was a manually-configured dashboard service at source SHA a579425, not the converted render.yaml applied to prod.
- Temp service `scentrix-api-native-check` still LIVE at audit time (probe 200, sqlite ready, embeddings initialized); deletion pending user dashboard action, then agent 404 verification.

