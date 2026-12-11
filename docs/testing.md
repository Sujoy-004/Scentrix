# Testing

## Backend (pytest)

From `backend/` (serving deps + dev extra):

```bash
pip install -e ".[dev]"
python -m pytest tests -q
```

`backend/pyproject.toml` sets `testpaths = ["tests"]`, `asyncio_mode = "auto"`, and coverage reporting (`--cov=app`). The suite covers the dispatcher state transitions, user-vector + KNN behavior, feature-based scoring, catalog loading/query cache, the quiz flow and its persistent session store, database failure tolerance, CORS/env parsing, and the public `/health` check. Count at audit time: **59 test functions** in `backend/tests/` (files: `test_catalog.py`, `test_catalog_cache.py`, `test_config.py`, `test_database.py`, `test_dispatcher.py`, `test_embeddings.py`, `test_health.py`, `test_quiz.py`, `test_quiz_sessions.py`, `test_recommendations.py`, `test_semantic_recommendations.py`). Do not hard-code this number in release notes — count with:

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

Specs live in `frontend/tests/` (9 files at audit time: `e2e/anonymous-flow.spec.ts`, `e2e/api-integration.spec.ts`, `e2e/authenticated-flows.spec.ts`, `e2e/main-flows.spec.ts`, `e2e/phase-e-verification.spec.ts`, `e2e/rating_verify.spec.ts`, `families.spec.ts`, `landing-buttons.spec.ts`, `visual-regression.spec.ts`). E2E needs both servers running — see [Getting started](getting-started.md). There is no frontend unit-test runner configured; `type-check` (`tsc --noEmit`) and `lint` are the static gates.

## CI reality check

The only GitHub Actions workflow in the repo is `.github/workflows/keep-warm.yml`, which pings the live `/health` endpoint every 16 minutes to keep the free Render instance awake. **There is no CI test workflow** — backend/frontend tests are run manually (or by you, now). Any "CI passing" claim elsewhere should be treated as stale.

## Load testing

`backend/tests/load/README.md` documents the load-test setup; load results are not part of the default suite.
