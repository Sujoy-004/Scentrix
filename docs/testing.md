# Testing

## Backend (pytest)

From `backend/` (serving deps + dev extra):

```bash
pip install -e ".[dev]"
python -m pytest tests -q
```

`backend/pyproject.toml` sets `testpaths = ["tests"]`, `asyncio_mode = "auto"`, and coverage reporting (`--cov=app`). The suite covers the dispatcher state transitions, user-vector + KNN behavior, feature-based scoring, catalog loading/query cache, the quiz flow and its persistent session store, database failure tolerance, CORS/env parsing, and the public `/health` check. Count at audit time (2026-12-15, Phase 4): **95 tests** collected in `backend/tests/`, including the Phase 4 golden-parity suite (`test_golden_parity.py` — 25 tests pinning States 0/1/2, quiz precedence, fallbacks, tie-breaks, and catalog filtering against a fixture captured from the pre-optimization backend) and the Stage B C3/C4 suite (`test_stage_b_c3_c4.py` — 11 tests), alongside `test_catalog.py`, `test_catalog_cache.py`, `test_config.py`, `test_database.py`, `test_dispatcher.py`, `test_embeddings.py`, `test_health.py`, `test_quiz.py`, `test_quiz_sessions.py`, `test_recommendations.py`, `test_semantic_recommendations.py`. Do not hard-code this number in release notes — count with:

```bash
python -m pytest tests --collect-only -q
```

## ML / training (pytest)

```bash
pip install -e ".[ml]"
python -m pytest ml/tests -q
```

**195 test functions** at audit time in `backend/ml/tests/` (graph builder, GraphSAGE, baselines, aggregator, cold-start & real-data eval, metrics/significance, reporting, split, embedding validation, config). These need the `ml` extra (torch, sentence-transformers, ranx).

## Frontend (Playwright)

From `frontend/`:

```bash
npm run test:e2e        # all Playwright specs (also `npm test`)
npm run test:e2e:ui     # UI mode
npm run test:e2e:debug  # debug inspector
npm run test:e2e:report # show last HTML report
```

Specs live in `frontend/tests/` (5 files at audit time, 2026-12-15: `e2e/anonymous-flow.spec.ts`, `e2e/phase-e-verification.spec.ts`, `families.spec.ts`, `landing-buttons.spec.ts`, `visual-regression.spec.ts`). Isolated CI runs set `E2E_API_URL=http://localhost:8001` (+ `NEXT_PUBLIC_API_URL=http://localhost:8001`, throwaway SQLite `E2E_DATABASE_URL`): Playwright then starts its own local FastAPI backend (`frontend/playwright.config.ts` `webServer`, port 8001) alongside `npm run dev`, so `route.fetch()` in `phase-e-verification.spec.ts` resolves against the isolated backend and no PR test traffic can reach production. Locally (no `E2E_API_URL`) run the backend yourself — see [Getting started](getting-started.md). There is no frontend unit-test runner configured; `type-check` (`tsc --noEmit`) and `lint` are the static gates.

## Playwright suites (functional vs visual)

Functional specs (PR-safe, isolated local backend on 8001 via `E2E_API_URL`, mocked at the configured API origin): `e2e/anonymous-flow.spec.ts`, `e2e/phase-e-verification.spec.ts`, `families.spec.ts`, `landing-buttons.spec.ts`. Deleted auth/profile/wishlist routes are not tested; assertions must fail on 404 rather than pass vacuously.

Visual regression (`visual-regression.spec.ts`) covers only current routes (home, families, family detail, quiz, recommendations, fragrance detail) at desktop/tablet/mobile. Baselines are Linux Chromium snapshots, generated ONLY by the manual `visual-snapshots` workflow (`.github/workflows/visual-snapshots.yml`, `workflow_dispatch`, ubuntu-24.04, `--update-snapshots`) and uploaded as a review artifact; ordinary CI never regenerates or auto-accepts visual differences. The `e2e` job runs functional E2E (`test:e2e:functional`); blocking visual comparison waits until all 18 Linux baselines are generated via `.github/workflows/visual-snapshots.yml`, manually reviewed, and committed under `frontend/tests/visual-regression.spec.ts-snapshots/`.

## CI reality check

Two GitHub Actions workflows exist. `.github/workflows/keep-warm.yml` pings the live `/health` endpoint every 16 minutes to keep the free Render instance awake (unchanged). `.github/workflows/ci-cd.yml` is the gated validation/deploy pipeline: a `changes` job first classifies the diff by path (`.github/scripts/classify-changes.sh`), emitting four validate/deploy outputs (`backend_validate`, `frontend_validate`, `backend_deploy`, `frontend_deploy`) plus `blocked_unknown` uniformly on PRs and pushes (docs-only runs neither; CI-only validates both and deploys neither; unknown paths fail closed and block deploys). PRs run backend (Ruff on `app/`, pytest with an isolated SQLite `DATABASE_URL`, and dependency/pin parity checks) and/or frontend (`npm ci`, ESLint without `--fix`, `tsc --noEmit`, `next build`, OpenNext build) validation and never deploy; pushes to `main` run the flagged validation jobs and deploy only the flagged layers on full success (Render Deploy Hook exact SHA, then Cloudflare Workers — reusing the exact OpenNext bundle the frontend job built for that SHA via a run-scoped artifact, no second install/build — then smoke checks). Mypy is advisory/non-blocking (`continue-on-error: true`, pre-existing `StandardResponse` debt). Playwright functional E2E (`npm run test:e2e:functional`) is **blocking** on qualifying pull requests when backend or frontend paths change (isolated local backend on `127.0.0.1:8001`, never production), and is skipped on pushes to `main` under the current workflow — see [DEPLOYMENT.md](../DEPLOYMENT.md#gated-cicd-pipeline-github-actions). Backend pytest in CI runs with `PYTHONHASHSEED=0` (backend job only) so hash-order-sensitive tests are deterministic in the isolated CI process; this does **not** make production `feature_based` ordering deterministic (set iteration still varies by process there). Locally, run with `PYTHONHASHSEED=0` to reproduce CI. `starlette.testclient` needs `httpx2` (declared in the `backend/pyproject.toml` dev extra), so `pip install -e ".[dev]"` alone runs the suite.

## Load testing

`backend/tests/load/README.md` documents the load-test setup; load results are not part of the default suite.
