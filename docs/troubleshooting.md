# Troubleshooting

## Symptoms and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| Every browser request fails; `curl` from a terminal works | `ALLOWED_ORIGINS` does not include the frontend origin | Add the exact origin (no trailing slash) to `ALLOWED_ORIGINS` and save — Render redeploys. See [Configuration](configuration.md). |
| Frontend shows "could not load" / empty catalog against a deployed API | `NEXT_PUBLIC_API_URL` still points at `localhost` (or at an old URL) | It is inlined at build time — set it in the frontend build environment and **rebuild**. |
| First live request takes ~60 s, then everything is fast | Free Render instance was asleep | Expected. The client retries once (80 s timeout) and shows "Waking up the server". To reduce it, the keep-warm workflow already pings `/health` every 16 min. |
| `/health` shows `database_ready: false` | `DATABASE_URL` unreachable or Neon waking | Check the value in Render env vars (must contain `-pooler` for Neon). Catalog/recommendations still work; only quiz sessions need the DB. The schema init retries every 10 s (`ensure_schema`). |
| Quiz returns "session not found" / 404 | Session expired (30-min TTL from creation) or the database is down | Start a new quiz. TTL is not refreshed by answering — see `QUIZ_TTL` in `backend/app/services/quiz_sessions.py`. |
| Recommendations always look "popular", never personal | All ratings are neutral (5) or no ratings yet | Rate with Dislike (1–4) or Love (6–10). All-5s carries no directional signal (`w = 0`) and falls back to popularity by design. |
| Backend fails to start with `ModuleNotFoundError: pydantic_settings` | Dependencies not installed in the active venv | Install serving deps (`pip install -r requirements.txt` or `pip install -e ".[dev]"`) into the interpreter you launch with. On Windows use `venv\Scripts\python.exe -m pip …`. |
| PowerShell: `venv\Scripts\pip` is misread as `Module\Command` | Bare script shim invoked directly | Always use `venv\Scripts\python.exe -m pip …`. |
| Frontend dev server lands on :3001 instead of :3000 | Port 3000 held by a stale process | Stop the stale node process, or use `start.ps1` (it frees 3000/8000 first). |
| Worker returns Error 1101 after a dependency bump | OpenNext/Next version mismatch (see [Deployment](deployment.md#version-pins-are-deliberate)) | Restore the pinned `next` 16.3.8 / `@opennextjs/cloudflare` 1.20.9, rebuild, and test locally with `wrangler dev` before deploying. |

## Known limitations

These are **product/UI issues documented here so the docs stay honest**. Fixing them means changing application code, which is out of scope for a documentation-only change — they are listed, not hidden:

1. **Stale landing-page marketing copy.** `frontend/src/components/HeroSection.tsx` (subtitle naming "Aethera"; stat blocks "5,130+ / 91.5% / 50K+") and `SocialProof.tsx` / `HowItWorks.tsx` (same figures, plus testimonials attributed to Sarah M. / James L. / Emma R.) do **not** match the verified catalog (4,559 fragrances) or any measured accuracy in this repo. Do not quote those numbers; the verified figures are in [ML & evaluation](ml-and-evaluation.md).
2. **No CI test workflow.** `.github/workflows/` contains only `keep-warm.yml`. Tests are run manually — see [Testing](testing.md).
3. **No license file.** `backend/pyproject.toml` declares MIT, but there is no top-level `LICENSE` file in the repository. Add one before reusing/redistributing.
4. **Evaluation is intrinsic only.** There is no real user-interaction data; recommendation quality for real users is unvalidated (see [ML & evaluation](ml-and-evaluation.md)).
5. **Quiz needs the database.** If Neon is down the quiz fails while catalog/recommendations keep serving — deliberate degradation, documented in [Architecture](architecture.md#persistence-boundaries).

## Still stuck?

Check `/health` first (`database_ready`, `gs_embeddings.initialized`), then the browser console/network tab for CORS or timeout errors, then the Render service logs. The interactive API explorer at `/docs` separates "API down" from "frontend wiring" quickly.
