# STACK.md — Scentrix technology stack

Last mapped: a579425

Versions, data artifacts, tooling commands and env vars below are taken from manifests and code at HEAD (frontend/package.json, backend/pyproject.toml, backend/requirements.txt, render.yaml, frontend/wrangler.jsonc), cross-checked against docs/ and flagged where they disagree.

## Languages & runtimes

| Area | Pin | Source |
|---|---|---|
| Frontend | TypeScript 5.9.3, React 19.3.1, Next.js 16.3.8 (exact pin, no caret) | frontend/package.json |
| Frontend types | @types/node 20.19.37; @types/react(-dom) 19.3.0 | frontend/package.json devDependencies |
| Frontend CI | Node 22 | .github/workflows/ci-cd.yml setup-node |
| Backend | Python >=3.11 (ruff/mypy target py311/3.11) | backend/pyproject.toml requires-python |
| Backend Docker | python:3.11-slim | backend/Dockerfile |
| Backend CI | Python 3.11 | .github/workflows/ci-cd.yml setup-python |
| ML train-time record | Python 3.11.8, torch 2.14.0+cpu, sentence-transformers 6.0.1 | backend/app/data/metadata.json reproducibility |

No .nvmrc, .node-version, .python-version or .tool-versions exists at repo root or in frontend/ (glob-verified; only hits inside node_modules). The mapping machine (Python 3.13 / Node 26) is not a repo pin.

Deliberate pin warning: next 16.3.8 + @opennextjs/cloudflare 1.20.9 are pinned in DEPLOYMENT.md/docs/deployment.md and the manifest. Next 16.4 preview-props.json breaks the OpenNext adapter (Error 1101); OpenNext 1.20.10+ pulls vulnerable @node-minify/core. Test locally first: opennextjs-cloudflare build, then wrangler dev.

## Frameworks & key libraries

### Frontend (frontend/package.json)

Runtime: next 16.3.8, react/react-dom 19.3.1, @tanstack/react-query ^5.35.0, axios ^1.15.0 (sole HTTP client, frontend/src/lib/api.ts), zustand ^4.4.0, framer-motion ^12.38.0, lucide-react ^1.7.0, posthog-js ^1.372.1 (installed, inactive — see INTEGRATIONS.md).

Dev/build: @opennextjs/cloudflare ^1.20.9, wrangler ^4.151.3, tailwindcss ^4 + @tailwindcss/postcss ^4 (frontend/postcss.config.mjs), typescript 5.9.3, eslint ^9 + eslint-config-next 16.3.8, prettier ^3.1.1, @playwright/test ^1.48.0, msw ^2.12.14.

Styling/fonts: Tailwind v4 via PostCSS. Cormorant_Garamond from next/font/google in frontend/src/app/layout.tsx (swap). No next/image anywhere.

### Backend (backend/requirements.txt = backend/pyproject.toml dependencies)

Serving: fastapi >=0.104.1, uvicorn[standard] >=0.24.0, sqlalchemy >=2.0, pydantic[email] >=2.0, pydantic-settings >=2.3.0, python-dotenv >=1.0.1, python-multipart >=0.0.0, numpy >=1.26.4,<2 (only serving ML dep), psycopg2-binary >=2.9.9, python-jose[cryptography] >=3.3.0 + passlib==1.7.4 + bcrypt==4.0.1 (legacy auth only).

Extras in backend/pyproject.toml: dev = httpx2>=2.0,<3, ruff>=0.1.8, mypy>=1.7.0, pytest>=7.4.3, pytest-asyncio, pytest-cov, black>=23.12.0, types-passlib, types-python-jose. ml (offline only, not in Docker) = torch>=2.0, sentence-transformers>=3.0, pandas>=2.0, ranx>=0.3.21, huggingface-hub>=0.20.

### ML offline (backend/train.py)

Torch + sentence-transformers regenerate artifacts: SentenceTransformer all-MiniLM-L6-v2 (384-d text), Jaccard graph, 2-layer GraphSAGE trained inline (original checkpoint gitignored/unrecoverable per docstring). Serving (backend/app/services/embeddings.py) does no inference, no forward pass — numpy load + KNN/user-vector only.

## Data layer

DB: sync SQLAlchemy (backend/app/database.py create_engine, pool_pre_ping=True, pool_recycle=300, Postgres connect_timeout=10). Local SQLite default sqlite:///./scentrix.db; production Neon pooled Postgres, hostname must contain -pooler. backend/app/config.py pin_postgres_driver rewrites postgresql:// to postgresql+psycopg2:// (SQLAlchemy 2.1 default changed). postgresql+asyncpg unsupported.

Schema: Base.metadata.create_all via ensure_schema() at startup, 10s retry cooldown, app boots without DB (catalog/recommender file-backed). Tables users, fragrance_ratings, quiz_sessions (backend/app/models/models.py). No migration step: backend/alembic.ini exists but alembic is not a dependency and nothing in backend/app/ calls it. Quiz TTL 30 min (QUIZ_TTL, backend/app/services/quiz_sessions.py per docs/configuration.md).

Precomputed artifacts in backend/app/data/ (shipped in Docker image):
- scentrix_master_cleaned.json (3,430,326 B): 4,559 fragrances, all with image_url /fragrances/id.webp (parsed/verified).
- node_embeddings_jaccard.npy (1,167,232 B): float32 [4559,64] L2-normalized.
- node_ids_jaccard.json (201,840 B): 4,559 ids in catalog order.
- metadata.json (2,810 B): training provenance, catalog SHA, all-MiniLM-L6-v2, validation gates.
Loader backend/app/services/embeddings.py GraphSAGEService.initialize() validates shape/dtype/NaN/Inf/duplicates; failure falls back to popularity (backend/app/main.py lifespan).

Images: 4,559 WebP in frontend/public/fragrances/ + 21 assets in frontend/public/assets/. Static Worker assets, not runtime-fetched.

## Build / dev / run tooling

start.ps1 (repo root, Windows): creates backend/venv, pip install -r backend/requirements.txt, npm install if needed, frees ports 3000/8000 (kills node/python listeners), opens uvicorn app.main:app --reload (8000) and npm run dev -p 3000 windows.

Frontend scripts (frontend/package.json): dev=next dev; build=next build (prebuild clears .next/dev); start=next start; lint=eslint . --fix (CI uses npx eslint . without fix); format=prettier --write .; type-check=tsc --noEmit; test/test:e2e=playwright test; test:e2e:functional (chromium, grep-invert Visual regression); test:e2e:visual; preview/deploy/upload=opennextjs-cloudflare build + preview/deploy/upload; cf-typegen=wrangler types.

Backend hatch scripts (backend/pyproject.toml): default api = uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload; ml adds train=python train.py and eval=python ml/eval/run_cold_start_eval.py --seed 42 --trials 300 --artifacts backend/app/data. Install: pip install -r backend/requirements.txt, or -e .[dev], or -e .[ml].

Dockerfile (backend/Dockerfile): build context repo root — docker build -f backend/Dockerfile -t scentrix-api . ; requirements only (ml ~2.5GB torch excluded), COPY backend/app, non-root appuser, HEALTHCHECK curl /health on PORT (default 8000), CMD uvicorn on PORT.

Deploy configs:
- render.yaml: service scentrix-api, Docker, dockerfilePath ./backend/Dockerfile, context ./, plan free, region frankfurt, branch main, healthCheckPath /health, autoDeployTrigger off, env DATABASE_URL (sync:false) + ALLOWED_ORIGINS.
- frontend/wrangler.jsonc: name scentrix, main .open-next/worker.js, compatibility_date 2026-10-21, flags nodejs_compat + global_fetch_strictly_public, ASSETS binding .open-next/assets, WORKER_SELF_REFERENCE service scentrix. No images binding.
- frontend/open-next.config.ts: default defineCloudflareConfig({}) with R2 incremental cache commented out — no R2/KV/D1 cache configured.
- frontend/next.config.ts: dev-only initOpenNextCloudflareForDev, allowedDevOrigins localhost/127.0.0.1/172.16.0.2, redirect /onboarding/quiz -> /quiz.
- No Makefile, justfile, or docker-compose in repo (excluding node_modules).

CI/CD (.github/workflows/ci-cd.yml + keep-warm.yml, visual-snapshots.yml): PR validate-only, push-to-main gated deploy backend-first (Render deploy hook, exact SHA, poll until live) then frontend. keep-warm pings /health every 16 min. Details in INTEGRATIONS.md.

## Environment / config (grouped)

Backend serving (only DATABASE_URL + ALLOWED_ORIGINS read by backend/app/config.py Settings, env_file .env, extra ignore):
- DATABASE_URL default sqlite:///./scentrix.db; production Neon pooled postgresql://...-pooler...?sslmode=require on Render only.
- ALLOWED_ORIGINS comma-separated, default localhost:3000/3001 variants on 3000+8000; production render.yaml adds scentrix.iamsujoy004.workers.dev.
- JWT_SECRET_KEY: NOT in Settings; read lazily via os.getenv in backend/app/auth/auth.py for legacy auth only; app starts without it (.env.example, docs/configuration.md).

Frontend (build-time NEXT_PUBLIC_* inlined by Next):
- NEXT_PUBLIC_API_URL default http://localhost:8000 (frontend/src/lib/api.ts); production https://scentrix-api.onrender.com set at build/CI.
- NEXT_PUBLIC_POSTHOG_KEY/HOST optional/disabled (frontend/.env.example); host default https://us.i.posthog.com in commented code.

CI/deploy secrets (never in repo, per .env.example header): RENDER_DEPLOY_HOOK_URL, RENDER_API_KEY, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID; non-sensitive RENDER_SERVICE_ID (srv-...). Playwright-only: E2E_API_URL, E2E_DATABASE_URL, NEXT_PUBLIC_API_URL (frontend/playwright.config.ts).
Keep three .env.example files in sync: /.env.example, backend/.env.example, frontend/.env.example.

## Testing / lint tooling (pointer only — quality mapper details TESTING.md)

Backend: pytest+pytest-asyncio+pytest-cov (addopts --cov=app html+term in pyproject), ruff (backend/ruff.toml + pyproject tool.ruff, E/W/F/I/C/B/UP, line-length 100), mypy (advisory in CI), black in dev extra. Frontend: eslint 9 (frontend/eslint.config.mjs, core-web-vitals+typescript, tests ignored), prettier 3, tsc --noEmit, Playwright (frontend/playwright.config.ts, isolated backend :8001 throwaway SQLite) + msw. CI commands in .github/workflows/ci-cd.yml.

## Docs cross-check disagreements flagged

- docs/deployment.md and root DEPLOYMENT.md agree with manifests on pins/hosts; DEPLOYMENT.md Neon hostname example (c-14.us-east-1) vs docs (eu-central/frankfurt guidance) — region example variance only, credential in Render env either way.
- frontend/.env.example mentions docker-compose.yml (no compose file exists in repo) — stale comment.
- backend/alembic.ini implies migrations; code uses create_all only, alembic not installed.
- posthog-js present in package.json and env examples, but disabled in code (see INTEGRATIONS.md).
