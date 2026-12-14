---
phase: 02-verify-actual-production-deployment
plan: 01
subsystem: infra
tags: [render, python-3.11.18, github-actions, postgresql, production-switch]

requires:
  - phase: 01-native-python-deployment
    provides: Native Python render.yaml declaration and Docker-free CI backend checks
provides:
  - Production service scentrix-api (srv-dbc4149srm7s739jc660) switched cleanly from Docker to native Python 3.11.18
  - Exact-SHA completion-gated deployment dep-dcfpl5utlv9c73ed0qvg live at main SHA e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1
  - Production /health 200 (database=postgresql, database_ready=true, gs_embeddings.initialized=true) and catalog 4,559 + detail 200 proof
  - Full pre-switch Docker rollback snapshot and pre-authorized recovery record in 02-EXECUTION.md
affects: [02-02, 03-simplify-remaining-ci-cd-workflow]

actuals:
  tokens: 0
  tasks: 7
  commits: 3

tech-stack:
  added: []
  patterns:
    - "GitHub Production required-reviewer approval gate (environment 16377221717) enforces single deploy authority"
    - "Render Blueprint autoSync=false + service autoDeployTrigger=off prevents competing merges-to-deploy"
    - "Nested deploy.id extraction and CRLF-safe CORS smoke parsing in .github/workflows/ci-cd.yml"

key-files:
  created:
    - .planning/phases/02-verify-actual-production-deployment/02-EXECUTION.md
  modified: []

key-decisions:
  - "Added GitHub Production required-reviewer gate and disconnected Cloudflare Workers Builds Git integration to keep GitHub Actions as sole deploy authority"
  - "Applied Render Blueprint/service config migration (rootDir=backend, runtime=python, PYTHON_VERSION=3.11.18) via API without triggering an unapproved deploy"
  - "Preserved Snapshot B Docker rollback target without modifying backend/Dockerfile or root .dockerignore (retired only on Phase 2 GO in Phase 3)"

patterns-established:
  - "Completion-gated exact-SHA Render deployment with nested deploy.id parsing"

requirements-completed: [VERF-01, VERF-02]

coverage:
  - id: D1
    description: "Render scentrix-api service runs exact merged SHA e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1 on native Python runtime with PostgreSQL and offline embeddings ready"
    requirement: "VERF-01"
    verification:
      - kind: integration
        ref: "02-EXECUTION.md#addendum-14---pr-4-fixcors-smoke-crlf-merge-and-final-production-workflow-49231938711-sha-e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1-record-bh"
        status: pass
    human_judgment: false
  - id: D2
    description: "Production catalog endpoint returns 4,559 fragrances and fragrance detail endpoint returns HTTP 200"
    requirement: "VERF-02"
    verification:
      - kind: integration
        ref: "02-EXECUTION.md#2-stage-1--backend-deployment-151458677576"
        status: pass
    human_judgment: false

duration: 2d
completed: 2026-12-14
status: complete
---

# Phase 2 Plan 01: Authorization-gated Production Runtime Switch Summary

**`scentrix-api` (`srv-dbc4149srm7s739jc660`) switched cleanly from Docker to native Python `3.11.18` under single-authority GitHub Actions gating and verified live at `main` SHA `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1` (`dep-dcfpl5utlv9c73ed0qvg`) with PostgreSQL and embeddings ready and `4,559` fragrances served.**

## Performance

- **Duration:** Multi-session gated rollout (`2026-12-13T08:29Z` preflight through `2026-12-14T07:32Z` final Stage 1/2 completion)
- **Started:** 2026-12-13T08:29:00Z
- **Completed:** 2026-12-14T07:29:56Z
- **Tasks:** 6 executed (Task 7 rollback branch unused — all gates passed)
- **Files modified:** CI fixes landed on `main` via PRs #2/#3/#4; planning evidence recorded in `.planning/phases/02-verify-actual-production-deployment/02-EXECUTION.md`

## Accomplishments
- Captured the full pre-switch read-only baseline, Snapshot B Docker rollback config (`dep-dbc6alh5efls73be0pm0`, commit `d1b0424d103568d518fb933c0ae7d5f3646f33df`), and Blueprint/Auto-Sync proof.
- Disconnected Cloudflare Workers Builds Git integration and enabled the GitHub `Production` environment (`16377221717`) required-reviewer gate so GitHub Actions remained the sole deploy authority.
- Migrated Blueprint `exs-dbc40pjbc2fs73b7eg4g` and service `srv-dbc4149srm7s739jc660` (`branch=main`, `rootDir=backend`, `runtime=python`, `autoDeployTrigger=off`, single-var `PYTHON_VERSION=3.11.18`) via Render API without triggering an unapproved deploy.
- Verified backend production deployments through completion-gated run `49231938711` (`Deploy backend` job `151458677576` `success`, Render deploy `dep-dcfpl5utlv9c73ed0qvg` `live` at `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`), returning HTTP `200` on `/health` (`database="postgresql"`, `database_ready=true`, `gs_embeddings.initialized=true`), `/fragrances/catalog?limit=1` (`total=4559`), and `/fragrances/frag_mugler_alien_2005`.

## Task Commits

Changes merged to `main` through authorized PRs during controlled Phase 2 execution:

1. **PR #1 (Phase 1 -> `main`)** - merged `release/gated-ci-cd` (`7262c02` -> `8772a35` chain)
2. **PR #2 (`fix/ci-hidden-artifact-upload`)** - `142f9ea` / `8772a35` (include hidden `.open-next` files in Workers bundle artifact)
3. **PR #3 (`fix/render-deploy-id-parsing`)** - `05b1775` / `c44ee51` (read nested `deploy.id` from Render Deploy Hook HTTP 200 body)
4. **PR #4 (`fix/cors-smoke-crlf`)** - `989a200` / `e4201c7` (normalize CRLF and match CORS origin literally in `.github/workflows/ci-cd.yml` smoke check)

## Files Created/Modified
- `.planning/phases/02-verify-actual-production-deployment/02-EXECUTION.md` - Complete preflight, authorization checkpoints, API migration log, CI/Render deploy logs, and probe evidence.
- CI fixes committed on `main`: `.github/workflows/ci-cd.yml` and `scripts/test_cors_preflight_parsing.py` via PRs #2, #3, #4.
- `render.yaml`, `backend/Dockerfile`, and root `.dockerignore` left unmodified.

## Decisions Made
- Disconnected Cloudflare Workers Builds automatic Git integration and enforced GitHub `Production` environment required-reviewer approval before switching production traffic.
- Executed configuration-only Render API PATCH + `PYTHON_VERSION=3.11.18` single-variable PUT prior to approving the backend deploy gate.

## Deviations from Plan
Three narrowly scoped CI workflow fixes (`PR #2` hidden `.open-next` artifact upload, `PR #3` nested `deploy.id` parsing from Render hook JSON, and `PR #4` CRLF-safe CORS preflight assertion) were authorized and merged onto `main` after live workflow runs surfaced them. Production `render.yaml` and application code required no changes.

## Issues Encountered
- Render API key in initial session was absent (`dashboard-manual` fallback used until scoped workspace API key enabled API verification/PATCH).
- Old Docker container exited after config PATCH (expected runtime mismatch prior to first Python build) and recovered cleanly once the waiting native-Python deploy (`dep-dcfeev2vcj2c73cut93g`) built and went live.
- Task 7 (Docker rollback) was not triggered because every native-runtime verification gate passed.

## User Setup Required
Manual owner revocation of the temporary workspace-wide Render API key via Render Dashboard -> Account Settings -> API Keys (Render REST API v1 exposes no key-revocation endpoint; local `RENDER_API_KEY` env var has been removed).

## Next Phase Readiness
Wave 1 backend native runtime and catalog checks (`VERF-01`, `VERF-02`) are live and verified at `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`, satisfying all preconditions for Plan `02-02` (`VERF-03`, `VERF-04`, `VERF-05`).

---
*Phase: 02-verify-actual-production-deployment*
*Completed: 2026-12-14*
