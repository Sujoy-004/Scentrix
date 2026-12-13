# TESTING.md — Scentrix testing

Last mapped: a579425

Frameworks, layout, exact run commands, CI wiring, and known gaps at HEAD a579425.

## Frameworks & config

Backend: pytest >=7.4.3 + pytest-asyncio + pytest-cov (backend/pyproject.toml [tool.pytest.ini_options] testpaths=["tests"], addopts --cov=app html+term). httpx2 dev dep for starlette TestClient. Frontend e2e: Playwright ^1.48.0 (frontend/playwright.config.ts). MSW ^2.12.14 available for frontend mocks. Lint/type gates: ruff check app, mypy app (ADVISORY in CI — known StandardResponse debt, non-blocking), eslint (errors fail), tsc --noEmit.

## Layout

backend/tests/ (11 files + conftest.py): test_catalog, test_catalog_cache, test_config, test_database, test_dispatcher, test_embeddings, test_health, test_quiz, test_quiz_sessions, test_recommendations, test_semantic_recommendations. conftest.py bootstraps sys.path, init_db() + gs_service.initialize() once per session, TestClient fixture, cleans test rows (%@example.com pattern).

backend/ml/tests/ (15 files): test_graphsage, test_graph, test_graph_builder, test_embedding_validation, test_cold_start_eval, test_baselines, test_aggregator, test_metrics, test_significance, test_split, test_real_data_eval, test_integration, test_config, test_quiz_config, test_reporting. NOTE: pyproject testpaths=["tests"] — ml/tests may NOT run under default pytest invocation; check before relying.

frontend/tests/: families.spec, landing-buttons.spec, visual-regression.spec (+ committed win32 snapshots, 18 PNGs desktop/tablet/mobile x 6 pages), e2e/anonymous-flow.spec, e2e/phase-e-verification.spec, fixtures.ts, mocks/anonymousBackend.ts + handlers.ts.

## How to run

Backend: cd backend && pip install -e ".[dev]" && python -m pytest tests -q --no-cov (CI form, isolated SQLite in runner temp). With coverage: python -m pytest tests (addopts). ML eval: hatch eval script = python ml/eval/run_cold_start_eval.py --seed 42 --trials 300 --artifacts backend/app/data.

Frontend: cd frontend && npm ci && npm run test:e2e:functional (chromium, excludes Visual regression) | npm run test:e2e:visual | npx playwright test. Playwright config starts Next dev :3000 + isolated FastAPI :8001 with throwaway SQLite (E2E_API_URL / E2E_DATABASE_URL overrides; NEXT_PUBLIC_API_URL points app at :8001). Serial workers=1, retries=0 (shared temp DB would race).

All-in-one: ./start.ps1 (Windows) for manual dev, not tests.

## CI (.github/workflows/ci-cd.yml)

Jobs: changes (classify paths via .github/scripts/classify-changes.sh) -> backend (install dev extra, ruff check app, mypy advisory, pytest tests -q --no-cov, Docker build smoke root-context) ; frontend (npm ci, npx eslint ., type-check, next build, OpenNext build, assert no localhost fallback in bundle, upload workers bundle) ; frontend e2e (blocking, town.isolated local backend :8001, test:e2e:functional, ubuntu-24.04 pinned 623ff53) ; visual-regression (compare-only vs committed LINUX baselines, uploads report on failure — NOTE committed snapshots on disk are win32; Linux baselines live in workspace/visual-snapshots flow). Push-to-main: gated deploy backend-first (Render hook, exact SHA poll) then frontend. PRs validate-only.

## Known gaps

- ml/tests not in default testpaths (verify). No load/perf tests in CI (locust mentioned historically; none found at HEAD). No coverage gate threshold enforced. Visual baselines platform-sensitive (win32 PNGs committed; CI compares linux — see visual-snapshots.yml). Live prod (Render/Neon) never exercised by tests — e2e deliberately local-only.
