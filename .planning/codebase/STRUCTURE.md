# STRUCTURE.md — Scentrix repository structure

Last mapped: a579425

This document orients a new contributor: annotated tree, where-to-find table, and entry points. Generated/ignored trees (node_modules/, .next/, .open-next/, .wrangler/, __pycache__, .venv/) are excluded.

## Annotated tree

```
Scentrix/
  .github/workflows/        CI/CD: ci-cd.yml (validate PRs, gated deploy push-to-main), keep-warm.yml (ping /health 16 min), visual-snapshots.yml
  .github/scripts/          classify-changes.sh (path classification for CI)
  backend/
    app/                    FastAPI serving app (this is what ships)
      main.py               App factory: lifespan, CORS, 4 routers, /health, /
      config.py             Settings (DATABASE_URL, ALLOWED_ORIGINS only)
      database.py           Sync SQLAlchemy engine, ensure_schema()
      models/models.py      User, FragranceRating, QuizSession (create_all)
      schemas/schemas.py    Single Pydantic module (envelope, quiz, reco, legacy auth)
      routers/              catalog.py /fragrances, quiz.py /fragrances/quiz/session, recommendations.py /recommendations, users.py /users (legacy)
      services/             dispatcher.py (3-state), catalog.py (SSOT loader), embeddings.py (gs_service KNN), popularity.py, feature_based.py (warm), quiz_sessions.py (DB store)
      auth/                 LEGACY JWT (auth.py, dependencies.py) — mounted, unused by frontend
      data/                 scentrix_master_cleaned.json (4559), node_embeddings_jaccard.npy, node_ids_jaccard.json, metadata.json
    ml/                     OFFLINE only (never in Docker image)
      eval/                 run_cold_start_eval.py + pipeline/metrics/ablations/runs/
      data/                 baseline/current/full/graph-only/text-only artifact sets
      tests/                ML unit tests (graphsage, graph, split, metrics...)
    tests/                  pytest serving tests + conftest.py
    train.py                Regenerates data/ artifacts (ml extra)
    Dockerfile              python:3.11-slim, root-context build
    pyproject.toml / requirements.txt / ruff.toml / alembic.ini (unused)
  frontend/
    src/app/                Next App Router pages: / (landing), /quiz, /recommendations, /families, /families/[family], /fragrances/[id]
    src/components/         HeroSection, Navbar, FragranceCard, StandardQuiz, RatingControls, Toast, skeletons...
    src/lib/                api.ts (axios), hooks.ts (ReactQuery), families.ts, family-mapping.ts, quizTheme.ts, reason-engine.ts
    src/stores/             app-store.ts (Zustand persist: ratings+quiz), toast-store.ts
    src/styles/             Per-section CSS
    public/fragrances/      4,559 WebP product photos (<id>.webp) + public/assets/ 21 files
    tests/                  Playwright e2e + visual-regression + mocks/fixtures
    package.json, wrangler.jsonc, open-next.config.ts, next.config.ts, playwright.config.ts
  docs/                       api, architecture, configuration, deployment, development, getting-started, ml-and-evaluation, testing, troubleshooting, user-guide
  video-production/         Product film assets (generated video, non-app)
  render.yaml                 Render Blueprint (backend service)
  start.ps1                   Windows one-command local dev
  DEPLOYMENT.md / README.md / .env.example
```

## Where to find things

| Need | Look at |
|---|---|
| Recommendation logic | backend/app/services/dispatcher.py (+ popularity/embeddings/feature_based) |
| API endpoints | backend/app/routers/*.py (prefixes above); frontend/src/lib/api.ts (client) |
| Catalog data | backend/app/data/scentrix_master_cleaned.json; loader backend/app/services/catalog.py |
| Embeddings | backend/app/data/node_embeddings_jaccard.npy + node_ids_jaccard.json; loader backend/app/services/embeddings.py |
| Quiz flow | backend/app/routers/quiz.py + services/quiz_sessions.py; UI frontend/src/components/StandardQuiz.tsx |
| DB schema | backend/app/models/models.py; engine backend/app/database.py |
| Config/env | backend/app/config.py (2 vars); .env.example (x3, keep in sync) |
| ML training/eval | backend/train.py; backend/ml/eval/run_cold_start_eval.py |
| Frontend pages | frontend/src/app/*/page.tsx |
| Tests | backend/tests/, backend/ml/tests/, frontend/tests/ |

## Entry points

- Frontend dev: `npm run dev` in frontend/ (Next dev :3000); prod Worker entry .open-next/worker.js (wrangler.jsonc).
- Backend dev: `uvicorn app.main:app --reload` in backend/ (:8000, /docs).
- All-in-one (Windows): `./start.ps1` from repo root.
- Docker backend: `docker build -f backend/Dockerfile -t scentrix-api .` (context = repo root).
