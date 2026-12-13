# CONVENTIONS.md — Scentrix code conventions

Last mapped: a579425

Configured (not aspirational) style, naming, error handling, imports, API and git conventions at HEAD a579425 (branch release/gated-ci-cd). Frontend Next.js 16.3.8 + React 19.3.1 + TS 5.9.3; backend FastAPI >=0.104.1 / Python >=3.11.

## Code style / tooling actually configured

Frontend: ESLint 9 flat config frontend/eslint.config.mjs (eslint-config-next core-web-vitals + typescript; three warn-downgraded legacy rules: no-explicit-any, react/no-unescaped-entities, react-hooks/set-state-in-effect; tests/ ignored). Prettier frontend/.prettierrc: semi, singleQuote, trailingComma es5, printWidth 100, tabWidth 2, lf. TS frontend/tsconfig.json: strict, ES2017, bundler resolution, alias @/* -> ./src/*. Scripts: lint = eslint . --fix (CI runs npx eslint . WITHOUT --fix so it can fail), format, type-check = tsc --noEmit. NO .editorconfig, NO pre-commit/husky — discipline is by-command. Tailwind v4 via PostCSS + hand-written per-page CSS co-located (mixed naming: navbar.css vs RatingControls.css).

Backend: Ruff configured TWICE — backend/pyproject.toml [tool.ruff] and backend/ruff.toml (line-length 100, py311, select E/W/F/I/C/B/UP). Ruff discovery prefers ruff.toml when both exist, so ruff.toml extras (B008 ignore for FastAPI Depends, per-file __init__ F401, mccabe 20) likely win; pyproject select list may be dead. mypy in pyproject (python 3.11, check_untyped_defs, disallow_incomplete_defs; CI advisory/non-blocking). Black declared in dev extra, NO [tool.black], never invoked in CI. NO flake8 (Ruff covers E/W/F). NO migrations: backend/alembic.ini exists but no alembic/ dir or dep; ensure_schema()/create_all in backend/app/database.py.

## Naming

Frontend: PascalCase .tsx components, default-exported page.tsx per route; camelCase lib modules (api.ts, hooks.ts, quizTheme.ts), kebab stores (app-store.ts); hooks useX (useRecommendations, useAdaptiveQuizSession); UPPER_SNAKE constants (BASE_URL, WARM_TIMEOUT 10s, COLD_START_TIMEOUT 80s, RETRYABLE_STATUS 502/503/504). Types inline in consuming module (no central types/ except ambient dom.d.ts).

Backend: snake_case modules/functions, _private helpers; PascalCase classes; module singletons lower_snake (gs_service); single-file schemas.py/models.py (all entities together). Fragrance ids canonical frag_<brand>_<name>_<year> via _normalize_id. Tests: test_<module>.py, *.spec.ts (Playwright).

## Error handling

Backend house pattern: logger = logging.getLogger(__name__) per module (no central config, no Sentry/correlation-id — main.py docstring admits minimal). Sync def handlers (threadpool). HTTPException with generic detail strings; bare ints in catalog.py (404/500) vs status.HTTP_* constants in quiz.py/users.py — inconsistency. DB commit failures: rollback + logger.error + 500 generic detail (recommendations.py rate/batch-rate). Graceful degradation: embeddings load failure -> popularity fallback; DB down at startup -> warning, file-backed serving continues; ensure_schema retry cooldown 10s.

Frontend: single axios instance frontend/src/lib/api.ts; response interceptor retries ONCE at 80s on timeout/network/502/503/504 (Render free-tier wake), never 4xx; cold-start toast via zustand. TanStack Query hooks (useRecommendations retry<2 except 403). KNOWN inconsistency: api.getFragranceCatalog swallows errors returning {items:[],total:0} (shape mismatches backend envelope); other methods propagate. No uniform error boundary.

Auth legacy: HTTPBearer(auto_error=False); missing -> 401 + WWW-Authenticate Bearer; get_optional_user_id swallows to None.

## Imports / API conventions

Frontend @/* alias (tsconfig). Backend app.* absolute imports; sys.path bootstrap in tests/conftest.py. API envelope {status:success, data:...} (StandardResponse in schemas.py); errors are FastAPI {detail}. Pagination on catalog: limit/offset + page/page_size both accepted (router). Ratings 1-10 validated in schemas (ge=1, le=10).

## Git conventions (from log -30)

Conventional-ish prefixes: feat(scope):, fix(scope):, ci:, docs:, test:, build:, revert(scope):. Examples: feat(images):, fix(ci):, test: overhaul CI.... Branch at mapping: release/gated-ci-cd. Recent fix clusters = deploy/CI fragility (Next pin 89dfe50, postgres driver pin, catalog memoise, comma ALLOWED_ORIGINS). Atomic docs commits expected by GSD workflow.
