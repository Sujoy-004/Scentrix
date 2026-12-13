# Plan 01-02 Execution Notes — CI Docker-smoke removal + Python 3.11.18 pins

Date: 2026-12-13 · Branch: release/gated-ci-cd

## Task 1 — Python pins: DONE
- python-version "3.11" -> "3.11.18" at all three setup-python sites in .github/workflows/ci-cd.yml (backend, e2e, visual-regression jobs; lines 146, 253, 308 after edit). Cache settings untouched.
- FALLBACK check: 3.11.18 resolution in the setup-python action manifest is NOT yet proven (no CI run yet on this branch); if the first branch CI run fails at setup-python, revert pins to 3.11 and record here (Plan 01-02 Task 1 fallback).
- Out of plan scope, noted: .github/workflows/visual-snapshots.yml:62 still pins "3.11" (separate workflow, not in 01-02 files_modified) — flag for Phase 3.

## Task 2 — Docker smoke removal: DONE
- Deleted docker/setup-buildx-action + docker/build-push-action (Docker build smoke) steps from backend job.
- Renamed job: Backend (pytest + Ruff + Docker build) -> Backend (pytest + Ruff). Backend job now 6 steps: checkout, setup-python, install dev extra, Ruff, Mypy advisory, Pytest isolated-SQLite.
- Remaining docker mentions in ci-cd.yml are pre-existing comments only: line 26 (header: Docker smoke uses Buildx GHA layer cache) and line 342 (smoke-job timing comment re Docker build cycle) — stale comments assigned to Phase 3 (CICD-01), untouched here per scope.

## Task 3 — Invariant + scope audit: PASS
- git diff confined to .github/workflows/ci-cd.yml (this plan) + render.yaml (Plan 01-01, committed 4b5e1c1) + planning docs. backend/Dockerfile and .dockerignore diff empty (rollback intact).
- Deploy jobs untouched: diff contains no hunks in deploy-backend / deploy-frontend / smoke jobs. Exact-SHA Deploy Hook (ref=TARGET_SHA, line 386), commit.id poll assertion, production concurrency group, backend-first ordering all byte-identical (grep-verified).
- YAML parses: 8 jobs [changes, backend, frontend, e2e, visual-regression, deploy-backend, deploy-frontend, smoke].
- No merge to main, no push, no production deploy performed. Phase 2 authorization gate remains before any production switch.
