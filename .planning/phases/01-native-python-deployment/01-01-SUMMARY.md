---
phase: 01-native-python-deployment
plan: 01
subsystem: infra
tags: [render, python-3.11.18, uvicorn, fastapi, sqlite, cors]

requires: []
provides:
  - Native Python Blueprint declaration in render.yaml (runtime python, rootDir backend, PYTHON_VERSION 3.11.18)
  - Local fresh-venv Python 3.11.18 boot smoke proof (health, catalog, quiz, guest recommendations, CORS)
  - Separate DB-down degrade smoke proof (/health database_ready=false, file-backed catalog 200)
  - Temporary Render native service proof (scentrix-api-native-check) and post-deletion 404 verification
affects: [01-02, 02-verify-actual-production-deployment]

actuals:
  tokens: 0
  tasks: 6
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Render native Python service with rootDir=backend so pip install -r requirements.txt and python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT resolve without PYTHONPATH overrides"
    - "Fully qualified PYTHON_VERSION=3.11.18 env var in render.yaml"

key-files:
  created:
    - .planning/phases/01-native-python-deployment/01-01-SMOKE.md
    - .planning/phases/01-native-python-deployment/01-01-SUMMARY.md
  modified:
    - render.yaml

key-decisions:
  - "Converted scentrix-api in render.yaml to runtime: python, rootDir: backend, buildCommand: pip install -r requirements.txt, startCommand: python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT, and PYTHON_VERSION=3.11.18 (D-04..D-07)"
  - "Preserved plan: free, region: frankfurt, branch: main, healthCheckPath: /health, autoDeployTrigger: 'off', DATABASE_URL (sync: false), and ALLOWED_ORIGINS verbatim (D-03, D-06)"
  - "Verified Render native build/start on isolated temporary SQLite service scentrix-api-native-check (created manually via dashboard due to absent local Render CLI/API credentials) before deleting it and verifying 404 (D-13, D-14)"

patterns-established:
  - "Backfilled closeout summary from 01-01-SMOKE.md and Phase 1 commits 4b5e1c1, f0061ab, 1cf558a"

requirements-completed: [NDEP-01, NDEP-02, NDEP-03, NDEP-04]

coverage:
  - id: D1
    description: "render.yaml declares scentrix-api as a native Python 3.11.18 service with preserved deploy/env contract"
    requirement: "NDEP-01"
    verification:
      - kind: integration
        ref: "01-01-SMOKE.md#task-4--renderyaml-conversion-done-uncommitted-at-audit-time"
        status: pass
    human_judgment: false
  - id: D2
    description: "Fresh-venv Python 3.11.18 boot smoke and temporary Render native service prove startup, embeddings, and endpoints"
    requirement: "NDEP-02"
    verification:
      - kind: integration
        ref: "01-01-SMOKE.md#task-2--fresh-venv-smoke-pass"
        status: pass
      - kind: integration
        ref: "01-01-SMOKE.md#final-verdict--task-5-pass-2026-12-13"
        status: pass
    human_judgment: false
  - id: D3
    description: "Catalog and Jaccard embeddings serving artifacts load under native rootDir=backend layout"
    requirement: "NDEP-03"
    verification:
      - kind: integration
        ref: "01-01-SMOKE.md#task-2--fresh-venv-smoke-pass"
        status: pass
    human_judgment: false
  - id: D4
    description: "DATABASE_URL and ALLOWED_ORIGINS contract unchanged; DB-down boot degrades to file-backed catalog serving"
    requirement: "NDEP-04"
    verification:
      - kind: integration
        ref: "01-01-SMOKE.md#task-3--db-down-smoke-pass"
        status: pass
    human_judgment: false

duration: backfill
completed: 2026-12-13
status: complete
---

# Phase 1 Plan 01: Native Conversion + Local Smoke + Temporary Render Proof Summary

**Converted `render.yaml` to native Python `3.11.18` (`rootDir: backend`, `pip install -r requirements.txt`, `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`) and proved the runtime via fresh-venv smoke, separate DB-down degrade test, and temporary Render service `scentrix-api-native-check` without touching production.**

## Performance

- **Duration:** Executed across 2026-12-13 (`4b5e1c1` at `10:09:43+05:30` through `1cf558a` at `12:43:09+05:30`); summary backfilled 2026-12-15 from `01-01-SMOKE.md` and git history
- **Started:** 2026-12-13T10:09:43+05:30 (commit `4b5e1c1`)
- **Completed:** 2026-12-13T12:43:09+05:30 (reconciliation commit `1cf558a`)
- **Tasks:** 6
- **Files modified:** `render.yaml` (+ planning evidence `01-01-SMOKE.md`)

## Accomplishments
- **Task 1 (Live Render baseline):** Recorded public read-only probe of `https://scentrix-api.onrender.com/health` (`200`, `database: postgresql`, `database_ready: true`, `gs_embeddings.initialized: true`); escalated missing local Render CLI/API credentials per checkpoint rules before any live touch.
- **Task 2 (Fresh-venv local smoke on Python 3.11.18):** Installed 36 packages from `backend/requirements.txt` in `.venv31118` via `uv`, imported `app.main`, started `uvicorn app.main:app` on `127.0.0.1:8011` with isolated `sqlite:///./smoke31118.db`, and passed `GET /health` (`200`, `database_ready: true`, `gs_embeddings.initialized: true`), `GET /fragrances/catalog?limit=3` (`200`, first item `frag_mugler_alien_2005`), `GET /fragrances/frag_mugler_alien_2005` (`200`), quiz start/answer (`200`), `POST /recommendations/guest` (`200`, both rated and empty ratings), and CORS origin echo for `https://scentrix.iamsujoy004.workers.dev`.
- **Task 3 (DB-down smoke):** Booted with unreachable `DATABASE_URL` (`postgresql://user:fake@127.0.0.1:1/unreachable`); verified `GET /health` returned `200` with `database_ready: false`, `gs_embeddings.initialized: true`, and `GET /fragrances/catalog?limit=3` returned `200` with 3 items.
- **Task 4 (`render.yaml` conversion):** Switched `runtime: docker` to `runtime: python`, removed `dockerfilePath` and `dockerContext`, added `rootDir: backend`, `buildCommand: pip install -r requirements.txt`, `startCommand: python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`, and `PYTHON_VERSION: "3.11.18"`, while preserving `plan`, `region`, `branch`, `healthCheckPath`, `autoDeployTrigger: "off"`, `DATABASE_URL` (`sync: false`), and `ALLOWED_ORIGINS`.
- **Task 5 (Temporary Render native proof):** User created temporary service `scentrix-api-native-check` (`https://scentrix-api-native-check.onrender.com`, source SHA `a579425`, isolated SQLite); verified Python `3.11.18` build, dependency install, uvicorn binding port `10000`, `GET /health` (`200`, `database_ready: true`, `gs_embeddings.initialized: true`), and `GET /fragrances/catalog?limit=3`; subsequently deleted by user and verified `404` (`1cf558a` / `STATE.md`).
- **Task 6 (Scope & authorization audit):** Confirmed `backend/Dockerfile` and `.dockerignore` remained byte-unchanged (`git diff --exit-code` clean), no production deploy was triggered, and no push/merge to `main` occurred inside Plan `01-01`.

## Task Commits

Recorded in Phase 1 git history:

1. **Tasks 1–4 (`render.yaml` conversion + initial smoke record):** `4b5e1c1` — `feat(01): convert render.yaml to native Python; local smoke PASS, temp-service checkpoint pending`
2. **Tasks 5–6 (Task 5 verdict + Task 6 audit appended to `01-01-SMOKE.md`):** `f0061ab` — `feat(01): drop Docker smoke from CI, pin Python 3.11.18; Phase 1 complete locally`
3. **Post-deletion & state reconciliation:** `1cf558a` — `docs: reconcile planning state after Phase 1`

## Files Created/Modified
- `render.yaml` - Converted `scentrix-api` from Docker to native Python `3.11.18` with `rootDir: backend`.
- `.planning/phases/01-native-python-deployment/01-01-SMOKE.md` - Recorded live probe, local 3.11.18 smoke, DB-down smoke, `render.yaml` checks, temporary Render proof, and scope audit.
- `.planning/phases/01-native-python-deployment/01-01-SUMMARY.md` - Backfilled plan summary from `01-01-SMOKE.md` and Phase 1 commits.

## Decisions Made
- Used `uv pip install -r backend/requirements.txt` for the local `.venv31118` smoke after verifying equivalent package resolution with `pip install --dry-run` (sandbox `pip install` hung).
- Executed Task 5 via user dashboard creation of `scentrix-api-native-check` (Option 2) because no Render CLI or `RENDER_*` credentials were present locally.

## Deviations from Plan
- **Task 5 manual dashboard creation:** Temporary Render service `scentrix-api-native-check` was created manually via the Render dashboard by the user rather than via local CLI/API automation; all isolation rules (SQLite only, no production Neon/Blueprint) held.
- **Closeout format:** Originally recorded in `01-01-SMOKE.md` and reconciled in `STATE.md`/`ROADMAP.md` (`1cf558a`) rather than emitting `01-01-SUMMARY.md`; this file backfills the missing summary without altering code.

## Issues Encountered
- Local sandbox `pip install` hung when piped; resolved using `uv pip install` after verifying identical package resolution via `pip install --dry-run`.
- Absent local Render API/CLI credentials required checkpoint handoff to the user for Task 5 service creation and deletion.

## User Setup Required
None — temporary service `scentrix-api-native-check` was deleted by the user and verified `404` during Phase 1 reconciliation (`1cf558a`).

## Next Phase Readiness
Local and temporary Render native proofs passed (`NDEP-01..04`), unblocking Wave 2 Plan `01-02` (CI Docker-smoke removal) and subsequent Phase 2 production verification.

---
*Phase: 01-native-python-deployment*
*Completed: 2026-12-13 (Summary backfilled: 2026-12-15)*
