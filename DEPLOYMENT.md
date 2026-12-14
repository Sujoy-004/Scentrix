# Scentrix — deployment guide

Target: **$0/month, no credit card required**, three free tiers.

**This deployment is live:**

| | URL |
|---|---|
| Frontend (Cloudflare Workers) | https://scentrix.iamsujoy004.workers.dev |
| API (Render) | https://scentrix-api.onrender.com |
| Database (Neon) | `ep-…-pooler.c-14.us-east-1.aws.neon.tech/neondb` (the credentials live in Render's env var) |

```
Browser ──► Cloudflare Workers  ──► FastAPI on Render   ──► Neon Postgres
           (Next.js 16, static      (0.1 CPU / 512 MB,     (1 GB, scales to
            + 2 dynamic routes)      sleeps after 15 min)   zero after 5 min)
```

| Piece | Host | Free tier | Limit that bites first |
|---|---|---|---|
| Frontend | Cloudflare Workers | 100,000 req/day, 10 ms CPU/invocation | 100k req/day (~3k page views/day) |
| Backend | Render | 1 web service, 0.1 CPU, 512 MB, 750 instance-hours/month | 750 shared instance-hours; 15-min sleep → ~60 s cold start |
| Database | Neon | 1 GB, 100 CU-hrs/month, 5 GB egress/month | 100 CU-hrs/month |

**Deploy the backend first.** `NEXT_PUBLIC_API_URL` is inlined into the
frontend bundle at build time, so the frontend's build needs the backend's
public URL to already exist.

## Why these three

**Not Vercel.** The Hobby plan is *personal, non-commercial use only* (Vercel
ToS §4, Fair Use Guidelines). It also caps Active CPU at 4 hours/month, which
the catalog endpoint alone would exhaust at ~30–70k requests/month.

**Not Koyeb.** Mistral AI acquired Koyeb on 2026-02-17 and **closed the free
tier to new signups**: the free Instance now requires the Starter plan, which
requires a valid payment method, and signup defaults to the $29/month Pro
plan. Existing customers keep their access; new ones do not get it.

**Not Render Postgres.** Free Render Postgres databases expire 30 days after
creation (14-day grace, then the data is deleted). Neon has no expiry.

---

## 1. Neon — the database

1. Sign up at <https://neon.tech> → **Create a project** named `scentrix`.
2. **Region: pick `AWS EU Central 1` (Frankfurt)** to sit next to Render.
3. Click **Connect** in the console nav → the "Connect to your branch" modal:
   - Branch: `main` · Database: `neondb` · Role: `neondb_owner`
   - **Connection pooling: ON**
4. Copy the connection string.

> **The one thing that matters:** the hostname must contain **`-pooler`**.
> ✅ `postgresql://USER:PASS@ep-xxx-pooler.aws-eu-central-1.neon.tech/neondb?sslmode=require`
> ❌ `postgresql://USER:PASS@ep-xxx.aws-eu-central-1.neon.tech/neondb?sslmode=require` ← direct, no pooling

Nothing else to do. The API creates its own tables (`users`,
`fragrance_ratings`, `quiz_sessions`) on first boot via
`Base.metadata.create_all`. There is no migration step.

## 2. Render — the API

1. Sign up at <https://dashboard.render.com/register>. **No credit card
   needed** for the free tier.
2. **New → Blueprint** → connect GitHub → pick `Sujoy-004/Scentrix` → branch
   `main` (matches `render.yaml`).
   Render reads [`render.yaml`](render.yaml) from the repo root, which sets:
   native `runtime: python`, `rootDir: backend`,
   `buildCommand: pip install -r requirements.txt`,
   `startCommand: python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`,
   `PYTHON_VERSION: "3.11.18"`, `autoDeployTrigger: "off"`, `plan: free`,
   `region: frankfurt`, health check `/health`.
   *(Blueprint Auto Sync is disabled in the Render dashboard; semantic
   `render.yaml` edits require explicit service reconciliation rather than
   relying on the Deploy Hook alone.)*
3. Render prompts for **`DATABASE_URL`** — paste the Neon string from step 1.
   It is stored encrypted and never enters the repository.
4. Click **Apply**. The first build installs `backend/requirements.txt`
   (runtime dependencies only; no ML training stack).
5. Check `https://scentrix-api.onrender.com/health`:
   ```json
   {"status":"success","data":{"status":"ok","database":"postgresql",
     "database_ready":true,"gs_embeddings":{"initialized":true}}}
   ```

<details>
<summary>Prefer creating the Web Service manually in the dashboard?</summary>

**New → Web Service** → pick the repo → branch `main` →
*Language* **Python 3** → *Root Directory* `backend` →
*Build Command* `pip install -r requirements.txt` →
*Start Command* `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT` →
*Region* **Frankfurt** → compute plan **Free** → *Health Check Path* `/health` →
*Auto-Deploy* **Off** → add env vars `DATABASE_URL` (Neon), `ALLOWED_ORIGINS`,
and `PYTHON_VERSION=3.11.18`.

*(Historical note: prior to Phase 2 native-Python conversion, Render built
`backend/Dockerfile` from the repo root with root `.dockerignore`. That Docker
runtime is no longer active and is scheduled for separate file retirement in
Phase 3 once authorized; `backend/Dockerfile` and `.dockerignore` remain
retained in the repository until then.)*
</details>

## 3. Cloudflare Workers — the frontend

Cloudflare Workers **hosts** the live frontend
(`https://scentrix.iamsujoy004.workers.dev`), built with OpenNext (`@opennextjs/cloudflare`)
and Wrangler. **GitHub Actions is the sole production deployment controller** —
`.github/workflows/ci-cd.yml` (`deploy-frontend` job) deploys the exact
validated Workers bundle built for `github.sha`. Repository-connected Cloudflare Git auto-deploy is **not**
used and is unsupported; all production deploys route through the gated
CI/CD workflow below.

### Local Worker testing & emergency manual CLI deploy

```bash
cd frontend
npm ci
export NEXT_PUBLIC_API_URL="https://scentrix-api.onrender.com"
npx opennextjs-cloudflare build
npx wrangler dev --port 8790 --local   # local Worker verification
```

Only for emergency manual recovery (never as the normal release route):

```bash
cd frontend
npm ci
export NEXT_PUBLIC_API_URL="https://scentrix-api.onrender.com"
npx wrangler login
npm run deploy   # opennextjs-cloudflare build && opennextjs-cloudflare deploy
```

#### The Next.js version is pinned on purpose

`next` is pinned to **16.3.8** in `package.json`, and `@opennextjs/cloudflare`
to **1.20.9**.

- Next **16.4** introduced a `preview-props.json` server manifest. The
  OpenNext adapter's `loadManifest` does not know that path, so the worker
  throws `Unexpected loadManifest(/.next/server/preview-props.json) call!`
  and every request returns **Error 1101**. The adapter releases predate
  Next 16.4, so the fix is to stay on 16.3.x until OpenNext supports it.
- OpenNext 1.20.10+ pulls in a vulnerable `@node-minify/core`, so 1.20.9 is
  the newest safe version. It supports `next >= 16.3.8`, which is why the
  Next version is pinned to exactly that.

Test the worker locally before deploying — it is a 30-second loop and it
catches exactly this class of failure:

```bash
cd frontend
npx opennextjs-cloudflare build
npx wrangler dev --port 8790 --local   # then curl the routes
```

### After the first deploy

1. Note the worker URL, e.g. `https://scentrix.<subdomain>.workers.dev`.
2. Add it to Render's `ALLOWED_ORIGINS` env var and save — Render redeploys
   automatically. **Until this is done the API is unreachable from a browser.**
3. Attach a custom domain under **Workers → Settings → Domains & Routes**.
4. Add the custom domain to `ALLOWED_ORIGINS` too.

### Removing Vercel

Verified end state for this deployment:

| Check | Result |
|---|---|
| Vercel project `scentrix` | `get_project` → **404 not found** — already deleted |
| Projects in the account | one, and it is not Scentrix (`joblens-capstone-kiit0001`) |
| Vercel GitHub App | **uninstalled** from the account |
| Deployments ever recorded for this repo | one, from 2026-06-08, long superseded |

`https://scentrix.vercel.app` still answers with an old build. That is a
**stale CDN artefact of the deleted project**, not a live deployment: the
project is gone, so Vercel has nothing to build or deploy, and the GitHub App
that could have triggered a build is uninstalled. It ages out on its own; if
you want it gone today, ask Vercel support to release the `vercel.app`
subdomain.

The GitHub App was uninstalled rather than scoped down to a repo list,
because the other Vercel project is connected through a *different*
installation — the account-level one never covered that repository, so
removing it broke nothing.

---

## Gated CI/CD pipeline (GitHub Actions)

Every change reaches production through one path:

1. **Pull request → `main`**: validation only, never a deploy.
   `.github/scripts/classify-changes.sh` runs first in `changes` and skips
   untouched layers (docs-only skips both; unknown/malformed paths fail closed
   in `changes` and block the run). Backend job runs Python `3.11.18`,
   `pip install -e ".[dev]"` (the dev extra declares `httpx2`, which
   `starlette.testclient` requires), `.github/scripts/check-deps-parity.sh`
   (runtime dependency + Python-pin parity), Ruff on `app/`, and pytest
   against an isolated SQLite file in the runner temp. Frontend job runs
   Node 22, `npm ci`, ESLint without `--fix`, `tsc --noEmit`, `next build`,
   OpenNext build with artifact checks, and a no-`localhost:8000` bundle grep.
   Playwright functional e2e (Chromium only, blocking on PRs when backend or
   frontend changed) runs against an **isolated local backend** — Playwright
   starts FastAPI on `127.0.0.1:8001` with a throwaway SQLite database
   (`E2E_API_URL` / `E2E_DATABASE_URL` in the workflow; see
   `frontend/playwright.config.ts`) — so `route.fetch()` in
   `phase-e-verification.spec.ts` can never mutate production data, and no
   PR test traffic reaches the live API. Mypy runs advisory (pre-existing
   `StandardResponse` return-type errors, baseline debt).
2. **Push to `main`**: `.github/scripts/classify-changes.sh` emits four
   layer outputs (`backend_validate`, `frontend_validate`, `backend_deploy`,
   `frontend_deploy`) plus `blocked_unknown`. Docs-only, CI-only, and
   `backend/Dockerfile`/`.dockerignore` paths never deploy; unknown/malformed paths fail
   `changes` before any deploy job starts. Validation runs only for affected
   layers, and deployments pause at the **`Production` GitHub Environment**
   human approval gate (`branch_policy` + `required_reviewers` — a required
   reviewer must approve before deploy jobs execute; ruleset bypass for direct
   pushes does not bypass Production approval). Once approved:
   - **Backend-only**: `deploy-backend` triggers the Render Deploy Hook with
     `&ref=<full SHA>`, polls the Render API until that exact deployment is
     **`live`** and its **`commit.id`** equals the validated SHA (a freshness
     check first aborts if `main` moved past this SHA), then `smoke` runs.
   - **Frontend-only**: `deploy-backend` is skipped and `deploy-frontend`
     deploys the validated exact-SHA OpenNext bundle to the `scentrix`
     Cloudflare Worker, then `smoke` runs.
   - **Both layers**: `deploy-backend` runs to exact-SHA `live` first, then
     `deploy-frontend`, then `smoke` (`/health` returns 200 with
     `database_ready: true`, frontend returns 200, and CORS preflight echoes
     the Workers origin). A failed backend validation or backend deploy
     always blocks `deploy-frontend`.
3. **Concurrency**: PR runs cancel superseded runs of the same PR only;
   different PRs never cancel each other. Push/deploy runs share one
   `production` group with `cancel-in-progress: false`, so an active
   production deploy is never cancelled by a PR run and deploys serialize.

Render auto-deploy is **off** (`autoDeployTrigger: "off"` in `render.yaml`);
nothing deploys on commit. `checksPass` was considered and rejected: Render
waits for **all** checks on the commit — including the keep-warm schedule
check — and deploys nothing when zero checks exist. The Deploy Hook path
gates on exactly this workflow's job graph and pins the exact SHA.

### Render deployment polling: HTTP 200 vs 202

- **HTTP 200** — the Deploy Hook succeeded and its body contains the new
  deploy (`deploy.id`). The workflow captures that ID from the captured
  HTTP status + response body (never from a bare `curl -f` success).
- **HTTP 202** — Render queued the deployment but the body carries **no**
  deploy ID. The workflow must **not** re-trigger (the request may already
  have queued a deploy). Instead it discovers the queued deploy through
  **List Deploys** (`GET /v1/services/{serviceId}/deploys?createdAfter=…`):
  exact `commit.id`, `trigger: deploy_hook`, created at/after the trigger
  instant (120 s clock-skew allowance). If the match is not exactly one
  deployment, the job **fails closed** for manual inspection in the
  Render dashboard. 202 can therefore never silently pass.
- **Polling** (`GET /v1/services/{serviceId}/deploys/{deployId}`,
  `Authorization: Bearer …`, 120 × 15 s ≈ 30 min within a 45-minute job
  timeout): in-progress statuses `created`, `queued`, `build_in_progress`,
  `update_in_progress`, `pre_deploy_in_progress` keep waiting; terminal
  failures `build_failed`, `update_failed`, `canceled`,
  `pre_deploy_failed`, `deactivated` fail immediately; `live` succeeds
  **only** when `commit.id` equals the validated `github.sha` (the real
  schema nests the source commit under `commit.id` — there is no flat
  `commitId` field). Any unexpected status, mismatched SHA, or poll
  timeout fails the release before the frontend is touched.

Required GitHub Actions configuration (names only; values never in the repo):

| Name | Kind | Used by | Source |
|---|---|---|---|
| `RENDER_DEPLOY_HOOK_URL` | secret | backend deploy trigger | Render dashboard → `scentrix-api` → Settings → Deploy Hook |
| `RENDER_API_KEY` | secret | deployment-status queries (Bearer) | Render dashboard → Account Settings → API Keys |
| `RENDER_SERVICE_ID` | **variable** (secret fallback) | `srv-…` service id in API URLs | service URL in the Render dashboard; non-sensitive, prefer a repo variable |
| `CLOUDFLARE_API_TOKEN` | secret | frontend deploy | Cloudflare → My Profile → API Tokens, template "Edit Cloudflare Workers", scoped to this account |
| `CLOUDFLARE_ACCOUNT_ID` | secret | frontend deploy | Cloudflare account ID from the dashboard |

If a value is missing, the corresponding deploy job fails with an explicit
error before any trigger; validation jobs are unaffected. Deploy jobs target
the existing `Production` GitHub Environment, which enforces
**`branch_policy` (protected branches only) and `required_reviewers`** — a
human reviewer must approve pending `Production` deployments before Render or
Cloudflare deploys run. `keep-warm.yml` (the 16-minute `/health` ping) is
unchanged and independent.

**Partial release (backend live, frontend failed).** The new backend is
live while production still serves the previous frontend build. This is
safe-by-design (the API is backward-compatible with the previous frontend;
no schema migrations exist — tables come from `metadata.create_all`), but
treat it as an incident until reconciled: (1) check the failed
`deploy-frontend` log (usually a missing/expired Cloudflare secret or a
rejected token); (2) fix the cause, then re-run the workflow's
`deploy-frontend` + `smoke` jobs (Actions → run → Re-run jobs) **or**
deploy manually with `npx opennextjs-cloudflare build && npx opennextjs-cloudflare deploy`
from `frontend/` with the production `NEXT_PUBLIC_API_URL`; (3) confirm
the smoke checks pass. **Do not roll the backend back** for a frontend-only
failure unless the smoke/frontend checks also fail — the last known-good
backend stays live. There is no automatic rollback: Render and Cloudflare
version history is the recovery mechanism.

**Rollback.** Backend: Render dashboard → `scentrix-api` → Events/Deploys →
redeploy the previous commit, or post the Deploy Hook with that commit's
`ref=` (then watch it to `live` in the dashboard). Frontend:
`npx wrangler versions list` in `frontend/`, then
`npx wrangler versions deploy <version-id>` (or roll back in the dashboard).
No schema changes are involved: the API creates tables with
`Base.metadata.create_all` on boot; there are no migrations to roll back.

---

## Environment variable reference

### Backend (Render)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | **yes in production** | `sqlite:///./scentrix.db` | `postgresql://…` for Neon, `sqlite:////tmp/scentrix.db` for a throwaway container. The driver is pinned to psycopg2 in `config.py`, so a bare `postgresql://` URL from any provider works as-is. |
| `ALLOWED_ORIGINS` | **yes in production** | localhost only | comma-separated browser origins |
| `JWT_SECRET_KEY` | no | — | only the retired `/users/*` and rating endpoints use it |

> **The database is on the critical path for the quiz.** If Neon is down, the
> catalog and the recommendations still work, but the quiz fails. This is
> deliberate: the product flow stores nothing, so a database outage degrades
> one feature instead of the whole site.

### Frontend (Cloudflare build)

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | **yes** | inlined at build time; the browser calls the API directly |
| `NEXT_PUBLIC_POSTHOG_KEY` | no | analytics; leave unset to disable |

---

## Free tier limits in practice

| Limit | Value | What happens when you hit it |
|---|---|---|
| Render instance hours | 750/month/workspace | all free web services suspended until the next month |
| Render sleep | 15 min idle → ~60 s wake | the first request after idle waits; the frontend retries for you |
| Render bandwidth | 5 GB/month (Hobby workspace) | over the limit, services are suspended if no card is on file |
| Render regions | Oregon, Ohio, Virginia, Frankfurt, Singapore | pick the one nearest your users |
| Workers requests | 100,000/day | requests start failing with 429 |
| Workers CPU | 10 ms/invocation | the two dynamic routes are server-rendered; the static ones cost nothing |
| Worker size | 3 MB gzip / 10 MB raw | currently 1,177 KiB gzip / 5,590 KiB raw |
| Neon compute | 100 CU-hrs/month | a suspended project costs no compute |
| Neon idle | suspends after 5 min | reconnects automatically (the engine pre-pings) |
| Neon storage | 1 GB | quiz sessions are swept on expiry; nothing grows unbounded |

### The cold-start problem (and what was done about it)

A free Render instance sleeps 15 minutes after the last request and takes
about a minute to boot. A naive 20 s client timeout would turn that into a
failed request, so the API client does this:

1. Try with a **10 s** timeout — a warm instance answers in ~50 ms.
2. On a timeout, network error, or 502/503/504, assume the instance is
   booting: show a *"Waking up the server — this can take up to a minute"*
   toast and retry once with an **80 s** timeout.

So the first visitor after a quiet period waits up to a minute, and sees why,
instead of an error. Every request after that is fast.

**Keep-warm (active).** `.github/workflows/keep-warm.yml` pings `/health`
every 16 minutes (~675 of the 750 monthly instance-hours, leaving a 1-in-16
chance of a cold start). It is independent of the gated CI/CD pipeline above:
its schedule checks never trigger (or block) a deploy. See
[`docs/deployment.md`](docs/deployment.md).

### Known limits of this architecture

- **The database is on the critical path for the quiz.** If Neon is down, the
  catalog and the recommendations still work, but the quiz fails. This is
  deliberate: the product flow stores nothing, so a database outage degrades
  one feature instead of the whole site.
- **`NEXT_PUBLIC_API_URL` is frozen at build time.** Changing the backend URL
  means rebuilding the frontend.
- **The 10 ms Workers CPU limit applies to the two dynamic routes.** They
  render a client component shell, so the cost is small, but a heavier page
  would need to become static.

---

## Local verification

```bash
# Backend
cd backend
python -m pytest tests -q                      # 59 test functions (counted; see docs/testing.md)
python -m uvicorn app.main:app --reload

# Frontend
cd frontend
npm ci
npm run build                                  # must pass
npx tsc --noEmit                               # must pass
npm run lint                                   # 0 errors expected

# Cloudflare runtime, locally
npx opennextjs-cloudflare build
npx wrangler dev --port 8787 --local
```

The native Render runtime environment can be verified locally without Render
using a clean Python `3.11.18` virtualenv with only `backend/requirements.txt`
installed from `backend/` (`PORT=10000 python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`).

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Every browser request fails, `curl` works | `ALLOWED_ORIGINS` does not include the frontend origin | add the exact origin, no trailing slash, then save (Render redeploys) |
| The frontend shows "could not load this fragrance" | `NEXT_PUBLIC_API_URL` points at localhost | it is inlined at build time — set it and rebuild |
| First request takes ~60 s | the Render instance was asleep | expected; the client retries automatically |
| Backend returns 500 at boot | `DATABASE_URL` unreachable | check `/health` → `database_ready`; the API still serves the catalog |
| Quiz returns 404 "Quiz session not found" | session expired (30 min) or the database is down | start a new quiz; check `database_ready` |
| Workers returns 404 on a dynamic route | the route was not prerendered | `/families/[family]` and `/fragrances/[id]` are server-rendered, not static |
| Build fails with `Cannot find name 'used'` | a stale `.next/dev` directory | `npm run build` clears it automatically |
| Render build fails on dependency or Python version mismatch | `backend/requirements.txt` or `render.yaml` `PYTHON_VERSION` drifted | run `bash .github/scripts/check-deps-parity.sh` locally and keep `requirements.txt` + `pyproject.toml` runtime deps + `3.11.18` pins aligned |
