# INTEGRATIONS.md — Scentrix integrations

Last mapped: a579425

What the deployed app actually talks to, what is installed-but-inactive, and what env vars each integration needs. HEAD a579425; code wins over docs.

## Runtime (serving) — actually called from code

| Integration | Evidence | Notes |
|---|---|---|
| Own FastAPI backend | frontend/src/lib/api.ts BASE_URL = NEXT_PUBLIC_API_URL || http://localhost:8000 | ONLY runtime HTTP dependency. Build-time inlined by Next; prod https://scentrix-api.onrender.com set at build/CI (.github/workflows/ci-cd.yml checks no localhost fallback leaks into bundle). |
| Neon Postgres (prod) / SQLite (local) | backend/app/config.py DATABASE_URL; backend/app/database.py sync engine | Prod string lives only in Render env (render.yaml sync:false). Hostname must contain -pooler. App boots DB-down (file-backed reco) except quiz. |
| Cloudflare Workers (frontend hosting) | frontend/wrangler.jsonc (name scentrix, main .open-next/worker.js, ASSETS binding) | Static 4,559 WebP under frontend/public/fragrances/ served as Worker assets, not fetched at runtime. No images binding, no next/image. |
| Render (backend hosting) | render.yaml (Docker, free plan, frankfurt, healthCheckPath /health, autoDeploy off) | Gated exact-SHA deploy via hook after CI (ci-cd.yml). Cold start after ~15 min idle; keep-warm.yml pings /health every 16 min. |
| GitHub Actions CI/CD | .github/workflows/ci-cd.yml, keep-warm.yml, visual-snapshots.yml | PR validate-only; push-to-main gated deploy backend-first then frontend. Secrets below. |

No other external APIs are called at serving time: grep of backend/app and frontend/src finds no httpx/requests/OpenAI/analytics calls except PostHog (inactive, below) and localhost defaults. No webhooks received; no S3/R2/KV/D1 (open-next.config.ts R2 cache commented out).

## Installed but INACTIVE / legacy

- PostHog analytics: posthog-js ^1.372.1 in frontend/package.json; import/init COMMENTED OUT in frontend/src/components/Providers.tsx and frontend/src/app/layout.tsx (stub PostHogProvider). NEXT_PUBLIC_POSTHOG_KEY/HOST in frontend/.env.example (host default https://us.i.posthog.com). Enabling = uncomment + set key. Currently zero analytics events leave the browser.
- Legacy auth: backend/app/auth/* + python-jose/passlib/bcrypt deps + /users/* router + authed /recommendations/rate|batch-rate|personalized + quiz /finalize. Frontend never calls them (verified frontend/src/lib/api.ts). JWT_SECRET_KEY read lazily via os.getenv (NOT in Settings); app boots without it. create_access_token never called in product flow.
- Alembic: backend/alembic.ini exists (points at nonexistent app/migrations); alembic NOT a dependency; schema via create_all. Not an integration.
- Image fetch pipeline: 4,559 photos landed as static files (commits 128d66c, 28875a9 derives /fragrances/<id>.webp client-side in api.ts). No runtime image API; source scraping scripts are not in serving path.

## Env vars by integration

Backend (backend/app/config.py Settings — ONLY these two are parsed): DATABASE_URL (default sqlite:///./scentrix.db), ALLOWED_ORIGINS (comma or JSON array; default localhost:3000/3001-ish variants; prod adds https://scentrix.iamsujoy004.workers.dev). JWT_SECRET_KEY legacy-only (os.getenv in auth.py).

Frontend (build-time NEXT_PUBLIC_*): NEXT_PUBLIC_API_URL (default http://localhost:8000), NEXT_PUBLIC_POSTHOG_KEY/HOST (inactive).

CI/deploy secrets (never committed; .env.example header): RENDER_DEPLOY_HOOK_URL, RENDER_API_KEY, RENDER_SERVICE_ID (non-sensitive srv-...), CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID. Playwright-only: E2E_API_URL (default http://localhost:8001), E2E_DATABASE_URL (throwaway SQLite in tmpdir).

Keep the three .env.example files (/, backend/, frontend/) in sync — stated convention, repeatedly drifted (docker-compose comment).
