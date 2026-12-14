---
phase: 03-simplify-remaining-cicd-workflow
plan: 01
subsystem: ci-cd
tags: [github-actions, bash, python, dependency-parity, path-classifier]
requires:
  - phase: 02-verify-actual-production-deployment
    provides: Native Python production verification (GO) and baseline origin/main c688dcf
provides:
  - Four-output fail-closed Layer 1 classifier with blocked_unknown guard
  - 52-case classifier regression suite (incl. D-05 push rows and D-08 D/M/A Docker rows)
  - Extras-aware runtime dependency parity + permanent Python-pin assertion script and 14-case test suite
  - Rewired ci-cd.yml (485 lines, <508 bar met) and 3.11.18-aligned visual-snapshots.yml
  - Fresh D-13 baseline, Task 4b truth table, D-14 pass audit in 03-EXECUTION.md, and regenerated 03-VERIFICATION.md
affects: [03-02-docs-and-docker-retirement]
tech-stack:
  added: []
  patterns:
    - Four-output Layer 1 classification (validate vs deploy split + blocked_unknown)
    - Failure-vs-skip status-function gating across deploy-backend, deploy-frontend, and smoke
    - Python tomllib + PEP 503 extras-preserving dependency parity check
key-files:
  created:
    - .github/scripts/check-deps-parity.sh
    - .github/scripts/test-deps-parity.sh
    - .planning/phases/03-simplify-remaining-cicd-workflow/03-EXECUTION.md
    - .planning/phases/03-simplify-remaining-cicd-workflow/03-VERIFICATION.md
    - .planning/phases/03-simplify-remaining-cicd-workflow/03-01-SUMMARY.md
  modified:
    - .github/scripts/classify-changes.sh
    - .github/scripts/test-classify-changes.sh
    - .github/workflows/ci-cd.yml
    - .github/workflows/visual-snapshots.yml
key-decisions:
  - "Dropped EVENT_NAME=push force-both override; all events classify uniformly via D-05 matrix."
  - "Placed blocked_unknown guard inside changes job and gated always() downstream jobs on needs.changes.result == 'success' so unknown/malformed paths fail loudly and skip all deploys."
  - "Preserved frontend in deploy-backend needs with needs.frontend.result != 'failure' && != 'cancelled' so backend-only skips frontend without blocking deploy-backend, while both-layers failures still block."
patterns-established:
  - "All deploy/smoke jobs explicitly distinguish skipped optional layers from failed required layers."
requirements-completed: [CICD-01, CICD-02, CICD-03]
duration: local-validated
completed: 2026-12-14
---

# Phase 03 Plan 01 Summary: Four-output classifier + workflow rewiring

**Implemented and locally validated Plan `03-01` on `feat/phase-3-03-01-classifier` off `origin/main` (`c688dcf`), reducing `ci-cd.yml` from 508 to 485 lines with zero coverage lost and without merging, pushing, deploying, or deleting Docker files.**

## Key Changes
- **Classifier & tests (Tasks 2–3):** Replaced the two-output push-forcing classifier in `.github/scripts/classify-changes.sh` with five outputs (`backend_validate`, `frontend_validate`, `backend_deploy`, `frontend_deploy`, `blocked_unknown`) plus `unknown_paths` logging; extended `.github/scripts/test-classify-changes.sh` to **52 passing cases** including D-05 push rows, `render.yaml`, and D-08 deletion/modification/restoration rows for `backend/Dockerfile` and `.dockerignore`.
- **Workflow rewiring & truth table (Task 4/4b):** Recorded the full 16-row gating truth table in `03-EXECUTION.md`, wired `changes` outputs + `Guard against unknown paths`, updated `backend`/`frontend`/`e2e`/`deploy-backend`/`deploy-frontend`/`smoke` `needs:` and `if:` expressions with explicit failure-vs-skip guards, preserved all deploy/concurrency/Production invariants, and trimmed stale comments down to **485 lines**.
- **Dependency parity & Python pin guard (Tasks 5–6):** Added `.github/scripts/check-deps-parity.sh` + `.github/scripts/test-deps-parity.sh` (**14 passing cases**), wired it into the `backend` job, aligned `.github/workflows/visual-snapshots.yml` to `"3.11.18"`, and removed false `visual-regression job` comments while documenting the D-01 18-baseline gate.
- **Measurements & verification (Tasks 1, 7):** Recorded D-13 baseline and D-14 pass audit in `03-EXECUTION.md` and regenerated `03-VERIFICATION.md` from actual local test results.

## Deviations / Holds
- **None in `03-01` scope.** Per owner instructions, execution stops at the Review Checkpoint after `03-01`: no merge, no push, no production deploy, and `03-02` (including `backend/Dockerfile` and `.dockerignore` deletion) has not started.
