# Phase 3 verification — Simplify remaining CI/CD workflow

Date: 2026-12-14. Branch: feat/phase-3-cicd-simplification (validate-only; no merge, no production deploy without explicit owner authorization per .planning/config.json authorization gate).

## Requirements

- CICD-01 (no stale Docker/Buildx references): PASS. Post-edit grep for docker/buildx across .github/workflows/ci-cd.yml returns 0 hits; remaining hits repo-wide in deployment docs are retired/history only (DEPLOYMENT.md retired-smoke note, frontend/README.md no-root-Dockerfile truth, render.yaml retired note).
- CICD-02 (preserve gated deploy semantics): PASS. No job, step, condition, needs, env, timeout, or secret reference changed. Invariants re-grepped after edits: PR validate-only (deploy jobs if push + refs/heads/main), concurrency production group never cancelled (cancel-in-progress only for pull_request), exact-SHA hook ref + commit.id poll equality, freshness head_sha == github.sha, deploy-frontend needs deploy-backend, smoke health/CORS unchanged.
- CICD-03 (unified Python pin): PASS. visual-snapshots.yml 3.11 -> 3.11.18; pins now uniform 3.11.18 in ci-cd.yml (x2), visual-snapshots.yml, render.yaml.
- CICD-04 (measurements recorded): PASS. Below.

## Measurements

- Historical ci-cd.yml baseline (PROJECT.md): 577 lines -> pre-Phase-3 508 -> post-Phase-3 508 (comment/pin lines only; same line count). Jobs 7 -> 7, steps 33 -> 33: deliberately unchanged to preserve invariants.
- Retired surface: backend/Dockerfile (46 lines) + .dockerignore (55 lines) deleted in the separate retirement commit = 101 lines (14.6% of the 692-line workflow+Docker surface; 591 lines remain).
- Last green main push (run 49231938711) step timings for reference: backend ~29s, frontend ~117s, deploy-backend ~95s after Render queue, deploy-frontend ~64s, smoke ~5s; wall ~29m queue-dominated. No CI step was removed, so no timing regression is expected; PR checks on this branch are the validate-only regression signal.

## Local evidence

- YAML parse (python 3.13 + PyYAML): ci-cd.yml OK, visual-snapshots.yml OK, render.yaml OK. render.yaml diff is comment-only (zero value changes).
- Classifier suite (Git bash): 29 passed, 0 failed — unchanged after removing |.dockerignore from the shared-path case in .github/scripts/classify-changes.sh:53 (a .dockerignore-only diff now classifies fail-closed both-layers via the unknown-path rule instead).

## Commits

1. Workflows + docs + classifier (no logic change).
2. Retirement: delete backend/Dockerfile and .dockerignore (separate commit per Phase 2 D-14).
3. This verification + planning state updates.

PR checks (https://github.com/Sujoy-004/Scentrix/pull/6, run 49257176736): PASS — Classify changed paths 23s, Backend (pytest + Ruff) 34s, Frontend (lint + type-check + OpenNext build) 1m6s, Frontend e2e (blocking, isolated local backend) 3m31s; Deploy backend / Deploy frontend / Post-deploy verification SKIPPED (validate-only confirmed). No merge or production deploy performed; awaiting explicit owner authorization.
