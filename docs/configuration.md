# Configuration

All settings are environment variables. No secrets belong in the repository — use the placeholders shown here.

## Backend (`backend/app/config.py`, pydantic-settings)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | No (required in production) | `sqlite:///./scentrix.db` | Sync SQLAlchemy engine. Use `postgresql://…` for Neon/Postgres — the app rewrites it to `postgresql+psycopg2://` automatically (`pin_postgres_driver` in `backend/app/config.py`). Do **not** use `postgresql+asyncpg://` (async driver, unsupported by the sync engine). Throwaway container: `sqlite:////tmp/scentrix.db`. |
| `ALLOWED_ORIGINS` | **Yes in production** | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000,http://127.0.0.1:8000` | Comma-separated browser origins allowed by CORS. The deployed frontend origin **must** be listed or every browser request is blocked. |
| `JWT_SECRET_KEY` | No | — | Legacy only. Authentication was retired from the product flow; the app starts without it. Only the legacy `/users/*` and rating helpers reference tokens. |

Local file: copy `backend/.env.example` to `backend/.env` only if you need overrides. In containers/PaaS, set real environment variables instead.

Example (placeholders only):

```bash
DATABASE_URL=postgresql://USER:PASSWORD@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
ALLOWED_ORIGINS=https://your-frontend.example.com
```

The Neon hostname must contain `-pooler` for connection pooling. See [Deployment](deployment.md).

## Frontend (`frontend/.env.example`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | No locally; **yes for deploy** | `http://localhost:8000` (`frontend/src/lib/api.ts`) | Inlined into the bundle at **build time** by Next.js. Changing it requires a rebuild. |
| `NEXT_PUBLIC_POSTHOG_KEY` | No | — (analytics disabled) | PostHog analytics; leave unset to disable. |
| `NEXT_PUBLIC_POSTHOG_HOST` | No | — | PostHog host override. |

Local file: copy `frontend/.env.example` to `frontend/.env.local`.

## Database behavior worth knowing

- Tables (`users`, `fragrance_ratings`, `quiz_sessions`) are created on startup via `Base.metadata.create_all` (`backend/app/database.py`, `ensure_schema()` with a 10-second retry cooldown). There is no migration step.
- If the database is unreachable at boot, the catalog and recommendations (file-backed) still work; quiz sessions report the problem. The catalog JSON and embeddings are loaded from `backend/app/data/` regardless.
- Quiz sessions expire **30 minutes after creation** (`QUIZ_TTL` in `backend/app/services/quiz_sessions.py`), enforced on read.

## See also

- [Getting started](getting-started.md)
- [Deployment](deployment.md) — where each variable lives in the free-tier stack.
- [Troubleshooting](troubleshooting.md)
