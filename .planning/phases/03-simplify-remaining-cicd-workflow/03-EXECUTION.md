# Phase 03 Execution Record — Simplify remaining CI/CD workflow

## Baselines (captured before edits, 2026-12-14)

| Metric | Value |
|---|---|
| .github/workflows/ci-cd.yml | 508 lines (88 comment-only, 18 blank, 402 code); 7 jobs (changes, backend, frontend, e2e, deploy-backend, deploy-frontend, smoke); 23 named steps + 10 uses-only steps = 33 steps |
| Historical ci-cd baseline (PROJECT.md / ROADMAP) | 577 lines (pre-Phase-1, included Docker build smoke) |
| .github/workflows/visual-snapshots.yml | 83 lines; python-version 3.11 pin at line 62 (drift vs 3.11.18) |
| backend/Dockerfile | 46 lines |
| .dockerignore | 55 lines |
| Classifier tests (Git bash, pre-edit) | 29 passed, 0 failed |
| Last green main push run 49231938711 (2026-12-14) | backend 07:03:16-07:03:45 (~29s), frontend 07:03:17-07:05:14 (~117s), e2e skipped on push, deploy-backend 07:28:21-07:29:56 (~95s, after Render queue), deploy-frontend 07:30:49-07:31:53 (~64s), smoke 07:31:57-07:32:02 (~5s); wall 07:02:55-07:32:02 (~29m, Render queue dominates) |
| Live production | scentrix-api native Python dep-dcfpl5utlv9c73ed0qvg live at e4201c7; VERF-05 GO owner-confirmed 2026-12-14T09:12:33Z (02-EXECUTION.md:700-726) |

## 03-01 edits
- ci-cd.yml header: removed '; Docker smoke uses Buildx GHA layer cache.' stale clause.
- ci-cd.yml deploy-backend timeout comment: 'budget a full Docker build cycle' -> 'budget a full native pip-install build cycle'.
- visual-snapshots.yml: python-version 3.11 -> 3.11.18.

## CICD-02 invariant audit (filled by verification step)
- TBD after verification greps.
