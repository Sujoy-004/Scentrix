# Getting started

Run Scentrix locally: a FastAPI backend on port 8000 and a Next.js frontend on port 3000. The product flow is anonymous — no account, no JWT secret, no Docker/Redis/Neo4j required.

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Python | 3.11 (pinned 3.11.18 in `render.yaml`/CI) | backend (`backend/pyproject.toml` sets `requires-python >= 3.11`) |
| Node.js | 22 recommended (CI uses 22; `frontend/package.json` sets no `engines` pin) | frontend (`frontend/package.json`) |
| PowerShell 7+ | — | Windows one-command launcher `start.ps1` (optional) |

## Option A — one command (Windows)

From the repository root:

```powershell
.\start.ps1
```

`start.ps1` creates `backend/venv` on first run, installs `backend/requirements.txt`, runs `npm install` in `frontend/` if needed, frees ports 3000/8000 from stale node/python processes, then launches both servers in separate windows.

- Frontend → <http://localhost:3000>
- Backend → <http://localhost:8000> (interactive API explorer at `/docs`)

## Option B — two terminals (any platform)

### 1. Backend (from `backend/`)

```bash
cd backend
python -m venv venv
```

Windows (PowerShell):

```powershell
venv\Scripts\python.exe -m pip install -r requirements.txt
venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

macOS / Linux:

```bash
source venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

> Always invoke the interpreter as `venv\Scripts\python.exe -m pip …` on Windows. A bare `venv\Scripts\pip` is misread by PowerShell as `Module\Command` and fails.

Verify:

```bash
curl http://localhost:8000/health
# {"status":"success","data":{"status":"ok", ...}}
```

The backend runs with **no `.env` file**: `DATABASE_URL` defaults to a local SQLite file and `ALLOWED_ORIGINS` defaults to localhost origins. See [Configuration](configuration.md).

### 2. Frontend (from `frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:3000>. The frontend reads `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`); copy `frontend/.env.example` to `frontend/.env.local` only to override it. It is inlined at **build time**, so changing it requires a rebuild/restart of the dev server.

## What you should see

1. Home page with the fragrance catalog grid.
2. `/families` lists 18 fragrance families.
3. `/quiz` asks you to rate seed fragrances on a 1–10 scale.
4. `/recommendations` shows a state badge (Anonymous / Cold / Warm) with matching fragrances.

If the first API call takes up to a minute locally that is unusual — locally the backend starts immediately. (The one-minute wake-up applies to the free-tier Render deployment; the frontend retries automatically and shows a "Waking up the server" toast. See [Deployment](deployment.md).)

## Next steps

- [User guide](user-guide.md) — how discovery works from a visitor's point of view.
- [Architecture](architecture.md) — the 3-state dispatcher and data flow.
- [API reference](api.md) — every endpoint.
- [Troubleshooting](troubleshooting.md) — CORS, cold starts, quiz expiry.
