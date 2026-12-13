# CONCERNS.md — Scentrix concerns & tech debt

Last mapped: a579425. Evidence-based (code/config/commits); severity = parent judgement. 0 TODO/FIXME/HACK markers in backend/app + frontend/src (git grep); only pass statements: backend/app/config.py:58 except-pass, feature_based.py __init__ pass. No NotImplemented stubs.

## HIGH

- Legacy auth still LIVE surface: backend/app/main.py:66 mounts users router; /recommendations/rate,/batch-rate,/personalized + quiz /finalize require JWT (get_current_user_id); backend/app/auth/* + UserRegister/UserLogin/TokenResponse schemas unused (create_access_token never called) yet passlib==1.7.4/bcrypt==4.0.1/python-jose remain serving deps. Impact: dead attack surface + dep risk for a retired feature.
- CORS + no rate limiting: main.py allow_credentials=True + allow_methods/headers ["*"] with env ALLOWED_ORIGINS (render.yaml presets localhost + workers.dev); docstring admits no rate limiting. Impact: any allowed origin can hammer guest endpoints unthrottled.
- DB URL leaked to logs: main.py:30 logger.info logs settings.database_url at startup (Neon credentials in Render logs). Impact: credential exposure in log plane.

## MEDIUM

- Unbounded rating lists: individual ratings bounded ge=1 le=10 (schemas.py) BUT BatchRatingRequest.ratings and GuestRecommendationBody.ratings have NO max_length (recommendations.py) — unbounded CPU/DoS on guest endpoint. Catalog q capped 100 but brand/family/accord unbounded Query.
- Per-request full-catalog work: embeddings KNN = np.dot 4559x64 + full argsort per request (top_k=200 dispatcher); catalog filter scans 4559 rows/request (mitigated: lru_cache maxsize=32). In-memory artifacts (npy 1.17MB, JSON 3.43MB) fit 512MB but reload/cache duplication risk on constrained free tier.
- Sync everywhere: sync SQLAlchemy + sync handlers (threadpool); pool_pre_ping/recycle=300; asyncpg explicitly unsupported. DB-down tolerated except quiz endpoints fail.
- Free-tier deploy fragility: render.yaml plan free (0.1 CPU/512MB), autoDeploy off; keep-warm pings every 16 min vs 15-min sleep (~60s cold starts, 750h/mo budget). 4,559 WebP = 51MB Worker assets.
- Quiz ownership bypass: _require_owned_session allows owner_id=0 (guest sentinel) for any user_id=0 caller (quiz.py) — guests share a namespace. TTL 30 min from creation, purge-on-create only.
- Scale: SQLite default locally; prod REQUIRES Neon pooled (-pooler). Quiz sessions DB-backed (multi-worker ok) but catalog/embeddings caches are single-process in-memory, not shared.

## LOW / drift

- docs/architecture.md says 18 families; frontend/src/lib/families.ts has 20 slugs. DEPLOYMENT.md Neon example us-east-1 vs guidance EU/frankfurt. backend/alembic.ini points at nonexistent migrations dir (create_all only). frontend/.env.example mentions nonexistent docker-compose.yml. schemas RecommendationInteraction* defined, no router uses them. Eval graphsage_wrapper loss differs from train.py anchored loss. Two dispatcher instances (module singleton unused by router). PostHog installed but commented out.
- Recent fix clusters (git log): Next pin 16.3.8, postgres driver pin, catalog memoise, comma ALLOWED_ORIGINS, cold-start retry, image URL derivation, CI runner pins — deploy/CI is the fragile area.

## Unknowns (not verified)

No load-test results run; no live Render/Neon/CORS probing; no CVE audit (only pinning observed: fastapi>=/sqlalchemy>= unbounded above, passlib/bcrypt exact). Production DB content/row counts unknown from repo alone.
