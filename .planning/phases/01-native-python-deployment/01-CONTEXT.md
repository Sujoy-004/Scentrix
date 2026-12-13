# Phase 1: Native Python deployment, Docker out of CI - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Convert the Render backend service `scentrix-api` from the Docker runtime to a native Python web service (Python 3.11.18, build from `backend/requirements.txt`, start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`, rootDir `backend`), and remove the Docker build-smoke steps from the CI backend job. This phase proves the native runtime locally (fresh venv + boot smoke) and on one temporary Render test service. `backend/Dockerfile` and `.dockerignore` stay untouched as the rollback path until Phase 2 production verification passes.

**Execution boundary (initially):** only `render.yaml` and `.github/workflows/ci-cd.yml` change; `backend/app/main.py` changes only if inspection proves an actual startup issue. No production runtime switch, no merge, no push to `main`, no deployment without separate explicit user authorization.

No visual-testing expansion, no composite actions, no unrelated optimization, and no deployment-pipeline redesign in this phase.

</domain>

<decisions>
## Implementation Decisions

### Render service shape
- **D-01:** Convert the existing Render service `scentrix-api` in place (Blueprint sync / API runtime update). Do not create a replacement production service — service identity, URL, Deploy Hook target, and integrations must not change. — **Reversibility:** costly — undoing means flipping the service runtime back to Docker and re-validating the Blueprint association, hook, and env config against the original Docker shape.
- **D-02:** Before any change, verify the live service facts: actual Render service ID and Blueprint association, existing env-var configuration, current service URL, region, plan, health-check path, and the current deployment hook + auto-deploy setting. render.yaml is the repo declaration, not proof of live state.
- **D-03:** Keep `autoDeployTrigger: "off"` (gated exact-SHA deploys only). Preserve `DATABASE_URL` as `sync: false` — Render ignores `sync: false` variables during updates to an existing Blueprint, so the stored Neon value stays untouched. `ALLOWED_ORIGINS` value unchanged (frontend origins).

### Build and start commands
- **D-04:** Native config is exactly: runtime `python`, rootDir `backend`, build `pip install -r requirements.txt`, start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Requirements file: `backend/requirements.txt` (the same file the Docker image installs — do not change the install strategy during the runtime migration).
- **D-05:** rootDir `backend` (not repo-root `PYTHONPATH` tricks) so `app.main:app` resolves from the backend working directory. Serving artifacts load relative to the app package (`backend/app/data/`), proven by the boot smoke, not assumed.
- **D-06:** Keep the existing deploy invariants in render.yaml: plan free (0.1 CPU / 512 MB), region frankfurt, branch main, healthCheckPath /health.

### Python version pinning
- **D-07:** Pin Python **3.11.18** exactly via the `PYTHON_VERSION` env var in render.yaml (`value: "3.11.18"` — Render requires a fully qualified version with this variable). No `.python-version` or `runtime.txt` file.
- **D-08:** Change CI `python-version: "3.11"` to `"3.11.18"` in all three setup-python pins in `.github/workflows/ci-cd.yml` (backend job line 146, e2e job line 264, visual-regression job line 319 — verified by grep) so local, CI, and Render run the same patch version.

### Proof bar (local, before any Render touch)
- **D-09:** Fresh-venv smoke with production requirements must pass: clean dependency install, app import, app startup without errors, `GET /health` HTTP 200 with database ready and `gs_embeddings.initialized=true`, catalog list + detail endpoints returning real data, quiz session creation + at least one answer, guest recommendations returning a valid response, and CORS accepting the frontend origin.
- **D-10:** Build smoke requests from existing tests/API contracts — do not invent payloads. Verified contract surface: `GET /health` returns `{status: success, data: {status, database, database_ready, gs_embeddings.initialized}}` (backend/app/main.py:69-78); catalog `GET /fragrances/catalog` + `GET /fragrances/{id}` (backend/app/routers/catalog.py:277,327); quiz `POST /quiz/start`, `POST /quiz/{session_id}/answer`, `/{session_id}/evaluate`, `GET /quiz/{session_id}/next-questions`, `POST /quiz/{session_id}/guest-finalize` (backend/app/routers/quiz.py:270,341,394,482,648); guest reco `POST /recommendations/guest` (backend/app/routers/recommendations.py:132).
- **D-11:** Database-down test is separate: app must start with no reachable database, report `database_ready: false` in /health, and keep serving file-backed catalog requests. Database-dependent functionality (quiz sessions) is NOT required to work without a database. (Mechanism already exists: lifespan warns and continues, backend/app/main.py lifespan; health calls ensure_schema() per request.)
- **D-12:** CORS check uses the real frontend origins from ALLOWED_ORIGINS (http://localhost:3000, https://scentrix.iamsujoy004.workers.dev); CORSMiddleware reads settings.allowed_origins (backend/app/main.py, backend/app/config.py).

### Temporary Render test service (platform proof)
- **D-13:** After local checks pass, create one temporary native Python test service — not permanent staging. Release branch, identical build/start/rootDir/PYTHON_VERSION config, isolated SQLite database. Never connect it to production Neon; never expose production credentials.
- **D-14:** The temporary service exists only to prove the actual Render native build + startup + health behavior, then it is deleted. Zero-downtime deployment support on Render does not substitute for this proof.

### Scope guardrails
- **D-15:** Initial change set is only `render.yaml` + `.github/workflows/ci-cd.yml`; `backend/app/main.py` only if inspection proves a real startup issue. Removing the Docker smoke from CI = delete the `docker/setup-buildx-action` step and the `docker/build-push-action` step (ci-cd.yml:162-173) and rename the backend job label `Backend (pytest + Ruff + Docker build)` (ci-cd.yml:132) accordingly.
- **D-16:** Keep `backend/Dockerfile` and `.dockerignore` unmodified until native production deployment is verified (Phase 2 go/no-go). No production runtime switch, merge, push to main, or deployment without separate explicit authorization — this gate survives every plan in this phase.

### Claude's Discretion
- Exact smoke-test script form (pytest additions vs standalone script vs CI step) — pick the form that reuses existing tests/contracts with least new surface, and keep it out of the production deploy path.
- Temporary test-service naming/teardown mechanics in Render, as long as D-13/D-14 isolation rules hold.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase definition and requirements
- `.planning/ROADMAP.md` §Phase 1 — goal, requirements NDEP-01..05, 4 success criteria, draft plans 01-01/01-02
- `.planning/REQUIREMENTS.md` §Native Deployment (Phase 1) — NDEP-01..05 verbatim; Out of Scope table (Dockerfile deletion, auto-deploy, paid tiers all excluded)
- `.planning/PROJECT.md` — constraints: authorization gate, rollback safety, $0 budget, equivalence bar, gated exact-SHA invariants
- `.planning/STATE.md` — current position (Phase 1 Ready to plan)

### Current deployment surface (change targets)
- `render.yaml` — current Docker Blueprint (runtime: docker, dockerfilePath ./backend/Dockerfile, dockerContext ./, plan free, region frankfurt, branch main, healthCheckPath /health, autoDeployTrigger off, DATABASE_URL sync:false, ALLOWED_ORIGINS)
- `.github/workflows/ci-cd.yml` — 577 lines; backend job lines 131-173 (python 3.11 pin line 146, pip install -e ".[dev]", pytest, Docker smoke lines 162-173); other python pins lines 264, 319; deploy jobs must keep exact-SHA/backend-first/never-cancel invariants
- `backend/Dockerfile` — rollback artifact (DO NOT modify in this phase): python:3.11-slim, PYTHONPATH=/app, uvicorn on ${PORT:-8000}
- `.dockerignore` — rollback artifact (DO NOT modify in this phase)

### Backend runtime contracts (smoke-test source of truth)
- `backend/requirements.txt` — serving deps installed by the native build (same file Docker uses); psycopg2 sync driver note
- `backend/pyproject.toml` — python >=3.11, hatch api script `uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload` (working-directory/backend layout evidence)
- `backend/app/main.py` — lifespan (DB warn-and-continue + gs init), CORSMiddleware from settings, GET /health shape {status, database, database_ready, gs_embeddings.initialized} at lines 69-78
- `backend/app/config.py` — Settings: DATABASE_URL default sqlite, postgresql:// -> postgresql+psycopg2:// driver pin, ALLOWED_ORIGINS comma parsing
- `backend/app/routers/catalog.py` — GET /catalog (line 277), GET /{fragrance_id} (line 327)
- `backend/app/routers/quiz.py` — POST /start (270), /{session_id}/answer (341), /evaluate (394), GET /{session_id}/next-questions (482), /guest-finalize (648)
- `backend/app/routers/recommendations.py` — POST /guest (132) for the guest-reco smoke; POST /rate (93), /batch-rate (110) are legacy-authenticated, not smoke targets
- `backend/tests/test_health.py` — existing /health contract incl. gs_embeddings.initialized is True and anonymous access
- `backend/tests/test_database.py` — /health database_ready assertion pattern
- `DEPLOYMENT.md` — $0 deployment rationale and live URLs (docs alignment itself is Phase 3, CICD-04)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `backend/tests/` + conftest (session init_db + gs warmup): reuse for the boot smoke instead of inventing payloads (D-10)
- `backend/requirements.txt`: already the exact Docker serving-install file — native build installs it unchanged (D-04)
- File-backed serving: catalog JSON + embeddings under `backend/app/data/` load at startup via gs_service.initialize(); DB-down degrade already implemented in lifespan (D-11)

### Established Patterns
- Sync SQLAlchemy engine + psycopg2 pin in config.py: env contract must stay byte-identical (D-03/D-04)
- Gated deploys: autoDeployTrigger off + exact-SHA Deploy Hook + commit poll in ci-cd.yml deploy-backend job — Phase 1 must not weaken this (D-15/D-16)
- CI working-directory is already backend/ for the backend job (ci-cd.yml defaults.run.working-directory) — mirrors rootDir backend (D-05)

### Integration Points
- render.yaml envVars: only PYTHON_VERSION added; DATABASE_URL (sync:false) and ALLOWED_ORIGINS untouched (D-03, D-07)
- ci-cd.yml: three python-version pins (146, 264, 319) -> 3.11.18; Docker steps (162-173) removed; job display name updated (D-08, D-15)
- Temporary Render test service: same render config values, isolated SQLite, release branch, deleted after proof (D-13/D-14)

</code_context>

<specifics>
## Specific Ideas

- User directive (2026-12-13): decide now, keep Phase 1 narrow — no four separate design discussions; codebase evidence is sufficient for sensible defaults.
- User's exact native config table: Runtime python / Root directory backend / Build pip install -r requirements.txt / Start python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT.
- User's smoke table: install, import, startup, /health (DB + embeddings ready), catalog list+detail, quiz create+answer, guest recommendations, CORS — all from existing tests/contracts.
- User's staging stance: one temporary native test service after local pass, isolated SQLite, deleted after — platform proof only, no permanent staging, no prod Neon, no prod credentials.

</specifics>

<deferred>
## Deferred Ideas

- Optimizing the temp-service/local smoke further or automating it in CI beyond the existing backend job — Phase 3/4 territory if wanted.
- DATABASE_URL log-line removal and CORS tightening (SEC-03) — v2 milestone, not Phase 1.
- Retiring backend/Dockerfile — Phase 2 go decision, executed in Phase 3 cleanup scope.

</deferred>

---

*Phase: 1-Native Python deployment, Docker out of CI*
*Context gathered: 2026-12-13*
