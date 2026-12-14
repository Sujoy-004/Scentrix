# Deployment

The live stack costs **$0/month** on free tiers (no credit card):

| Piece | Host | URL |
|---|---|---|
| Frontend | Cloudflare Workers (OpenNext) | <https://scentrix.iamsujoy004.workers.dev> |
| API | Render Free (Native Python, Frankfurt) | <https://scentrix-api.onrender.com> (`/health`, `/docs`) |
| Database | Neon Postgres (pooled) | connection string lives in Render env vars only |

## Order matters

Deploy the **backend first**: `NEXT_PUBLIC_API_URL` is inlined into the frontend bundle at build time, so the frontend build needs the backend's public URL to exist.

## 1. Neon (database)

Create a project (region near Render, e.g. Frankfurt), enable **connection pooling**, and copy the connection string. The hostname must contain `-pooler`. Nothing else to configure — the API creates its tables on first boot; there is no migration step.

## 2. Render (API)

Apply the Blueprint (`render.yaml` at the repo root, branch `main`): Native Python runtime (`rootDir: backend`, build `pip install -r requirements.txt`, start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `PYTHON_VERSION` 3.11.18), free plan, Frankfurt, health check `/health`. Render prompts for `DATABASE_URL`; `ALLOWED_ORIGINS` is preset to localhost + the Workers URL. First build takes a few minutes.

## 3. Cloudflare Workers (frontend)

```bash
cd frontend
npm ci
export NEXT_PUBLIC_API_URL="https://scentrix-api.onrender.com"
npm run deploy   # opennextjs-cloudflare build && deploy
```

Or connect the GitHub repo in the dashboard (root directory `frontend`, build `npx opennextjs-cloudflare build`, deploy `npx opennextjs-cloudflare deploy`, build variable `NEXT_PUBLIC_API_URL`).

After the first deploy, add the worker origin (and any custom domain) to Render's `ALLOWED_ORIGINS` — **until then the API is unreachable from a browser**.

## Gated CI/CD pipeline

`.github/workflows/ci-cd.yml` is the only path to production: PRs validate only and never deploy (Playwright e2e runs against an isolated local backend on `localhost:8001` with throwaway SQLite — never the production API); a push to `main` re-runs validation and, only if the backend job (pytest + Ruff on `app/`) and frontend job (ESLint, `tsc`, `next build`, OpenNext build) succeed, deploys **backend first** (Render Deploy Hook, exact `ref=<SHA>`; Render auto-deploy is `off` in `render.yaml`) and **waits until that exact deploy is `live` with `commit.id` == the validated SHA** (HTTP 200 → `deploy.id`; HTTP 202 → discovered via List Deploys, never re-triggered; polling via `GET /v1/services/{id}/deploys/{id}`), and only then deploys the frontend (Cloudflare Worker `scentrix`) and smoke-checks `/health`, the frontend, and CORS. Secrets: `RENDER_DEPLOY_HOOK_URL`, `RENDER_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; non-sensitive variable: `RENDER_SERVICE_ID` (`srv-…`). Full details, failure handling, partial-release recovery, and rollback: [DEPLOYMENT.md](../DEPLOYMENT.md#gated-cicd-pipeline-github-actions).

> **Version pins are deliberate:** `next` 16.3.8 + `@opennextjs/cloudflare` 1.20.9 in `frontend/package.json`. Newer Next/OpenNext combinations broke the adapter (`preview-props.json` manifest / vulnerable `@node-minify/core`). Do not bump blindly; test the worker locally first (`npx opennextjs-cloudflare build && npx wrangler dev --port 8790 --local`).

## Free-tier limits that bite

| Limit | Value | Effect |
|---|---|---|
| Render sleep | 15 min idle → ~60 s wake | Frontend client retries once with an 80 s timeout and shows a toast (`frontend/src/lib/api.ts`). |
| Render hours | 750 instance-hours/month | Keep-warm ping every 16 min (`.github/workflows/keep-warm.yml`) uses ~675 h/month — inside budget, deliberately not shorter. |
| Workers requests | 100,000/day; 10 ms CPU/invocation | The two dynamic routes (`/fragrances/[id]`, `/families/[family]`) render a client shell to stay cheap. |
| Neon compute | 100 CU-hrs/month; suspends after 5 min idle | Engine pre-pings/recycles connections (`pool_pre_ping`, `pool_recycle=300`). |

## Why this stack (and not the obvious alternatives)

Documented in the repo-root [DEPLOYMENT.md](../DEPLOYMENT.md): Vercel Hobby is personal/non-commercial only and caps Active CPU; Koyeb closed its free tier to new signups after its acquisition; Render Postgres free databases expire after 30 days. The full rationale, Vercel teardown record, and troubleshooting table live there — this page is the short version. Keep both in sync when deployment changes.

## Verify a deploy

```bash
curl https://scentrix-api.onrender.com/health
# {"status":"success","data":{"status":"ok","database_ready":true,"gs_embeddings":{"initialized":true}}}
```

Then load the frontend and run one quiz + one recommendation request in the browser (CORS errors only show up in a real browser origin).
