# Scentrix — Architecture

Last mapped: a579425

This document describes the deployed topology, the 3-state recommendation flow, module boundaries, state/data management, the ML serving-vs-training boundary, and cross-cutting concerns. Verified against code at HEAD a579425; docs/ is cross-checked and disagreements flagged. Code wins over docs.

## 1. System overview

Two-process, anonymous-first app over a static catalog of 4,559 fragrances. Frontend owns presentation + device-local quiz/rating state; backend owns recommendations, catalog serving, quiz sessions, legacy users. No Redis/Neo4j/vector DB/queue at serving time (explicit in backend/app/routers/catalog.py and recommendations.py docstrings; verified by grep — no such clients in backend/app/).

```mermaid
flowchart LR
  B[Browser] --> FE[Next.js 16.3.8 frontend - Cloudflare Workers via OpenNext 1.20.9 - frontend/src/app/ 6 pages]
  FE -->|REST {status,data} envelope; NEXT_PUBLIC_API_URL build-time| BE[FastAPI - Render Free / localhost:8000 - backend/app/main.py]
  BE --> CAT[File scentrix_master_cleaned.json 4559 rows SSOT]
  BE --> EMB[.npy 4559x64 float32 + node_ids_jaccard.json]
  BE --> DB[SQLAlchemy sync - SQLite local / Neon Postgres prod - users, fragrance_ratings, quiz_sessions]
  BE --> DISP[RecommendationDispatcher 3-state]
  DISP --> POP[State 0 PopularityService]
  DISP --> COLD[State 1 GraphSAGEService KNN]
  DISP --> WARM[State 2 FeatureBasedService Jaccard]
```

ASCII: Browser -> FE (Workers) --HTTP--> BE (Render); BE -> app/data files in-memory; BE -> DB (quiz+legacy only); Dispatcher -> Popularity | KNN | Feature -> catalog hydration.

Deployment (verified render.yaml, DEPLOYMENT.md, frontend/wrangler.jsonc, backend/Dockerfile): frontend = Cloudflare Workers, OpenNext adapter (wrangler.jsonc main=.open-next/worker.js, assets binding ASSETS, self-reference service scentrix; no images binding). Backend = single Render Docker web service, build context repo root, python:3.11-slim, binds $PORT default 8000, HEALTHCHECK GET /health, autoDeploy off (exact-SHA deploy via hook after CI). DB = Neon pooled Postgres (-pooler host) prod; sqlite:///./scentrix.db default local. Frontend versions pinned on purpose: next 16.3.8 + @opennextjs/cloudflare 1.20.9 (Next 16.4 breaks OpenNext loadManifest — see DEPLOYMENT.md).

## 2. Recommendation flow (3-state warmth machine)

Entry: frontend Zustand store `frontend/src/stores/app-store.ts` (`quizResponses`) -> `useRecommendations()` in `frontend/src/lib/hooks.ts` -> `POST /recommendations/guest` (`frontend/src/lib/api.ts`, base `NEXT_PUBLIC_API_URL` build-time, default `http://localhost:8000`) -> `backend/app/routers/recommendations.py` -> `RecommendationDispatcher.dispatch()` in `backend/app/services/dispatcher.py`. State derived fresh per request by `determine_state(rating_count, quiz_submitted)` (`WARM_THRESHOLD = 3`):

### 2.1 State 0 — Anonymous (0 ratings, no quiz)
`PopularityService` (`backend/app/services/popularity.py`): catalog sorted by `rating_count` desc, fixed score 50.0/100. Never returns empty when catalog non-empty.

### 2.2 State 1 — Cold (quiz submitted any ratings, OR 1–2 ratings)
Quiz precedence: a submitted quiz always routes here even at 3+ ratings. `GraphSAGEService` (`backend/app/services/embeddings.py`): signed weight `(rating-5)/5` per rating accumulated into 64-dim user vector, cosine KNN over precomputed embeddings (top_k=200 into dispatcher), seeds excluded, grounded explanations built in dispatcher `_hydrate_knn` (shares accords/notes with highest-rated seed). All-neutral/unknown ids -> popularity fallback.

### 2.3 State 2 — Warm (3+ ratings, no quiz)
See 2.4. Safety net: any state raising -> popularity fallback (dispatcher docstring). Every state falls back to popularity, never empty.

### 2.4 Warm (`backend/app/services/feature_based.py`)
Profile: signed weights accumulate note/accord scores (request + catalog sets); positive seeds set families and occasions day/night. Pool capped 1000 by rating_count, backfill top-100 if <20. Score = 0.35 note-Jaccard + 0.25 accord + 0.15 family + 0.15 occasion + 0.10 popularity minus min(neg penalty,0.15). Greedy diversity over top-100. Reason ladder by score.

### 2.5 Adaptive quiz (`backend/app/routers/quiz.py`, store `backend/app/services/quiz_sessions.py`)
1. POST /start {seed_count,candidate_pool_size,filters} — StandardQuiz.tsx sends 8 and 250; seeds span olfactory kingdoms.
2. POST /{id}/answer rating 1-10 (RatingControls Dislike=3 Neutral=5 Love=9).
3. POST /{id}/evaluate confidence bands high>=0.72, medium>=0.58, else low; cap 16, medium +3, low +5.
4. GET /{id}/next-questions extension ranked by uncertainty/diversity.
5. guest-finalize (optional auth) writes no ratings; finalize (auth) persists FragranceRating + quiz_completed_at.

## 3. Key abstractions / modules
| Module | Responsibility |
|---|---|
| `backend/app/main.py` | FastAPI factory: lifespan (schema + gs init), CORS, mounts 4 routers, GET / and /health |
| `backend/app/routers/catalog.py` prefix /fragrances | GET /catalog (q/brand/family/accord/sort popular-name-newest-rating-match, limit/offset+page/page_size) and GET /{id} 404; primary-accord->family map (18 slugs) |
| `backend/app/routers/quiz.py` prefix /fragrances/quiz/session | start/answer/evaluate/next-questions/finalize/guest-finalize; confidence bands 0.72/0.58 |
| `backend/app/routers/recommendations.py` prefix /recommendations | POST /guest (anon), GET /personalized (auth, DB ratings), POST /rate, POST /batch-rate (auth upserts) |
| `backend/app/routers/users.py` prefix /users LEGACY | GET /profile, POST /preferences only; wishlist_count hardcoded 0, opt_in_training False |
| `backend/app/services/dispatcher.py` | determine_state + RecommendationDispatcher + module singleton `dispatcher` (router uses own instance) |
| `backend/app/services/catalog.py` | SSOT loader, _normalize_id frag_ canonicalisation, _hydrate sets, in-proc cache + version counter, lock |
| `backend/app/services/embeddings.py` | GraphSAGEService singleton gs_service: load/validate .npy, user vector, KNN. No torch. |
| `backend/app/services/popularity.py` | get_top sorted rating_count, fixed 50.0 score |
| `backend/app/services/feature_based.py` | warm Jaccard scoring (above) |
| `backend/app/services/quiz_sessions.py` | DB quiz store, QUIZ_TTL 30min from creation (not refreshed), purge on create/read |
| `backend/app/models/models.py` | User, FragranceRating (uq user+fragrance_neo4j_id, check 1-10), QuizSession (JSON payload, expires_at) |
| `backend/app/schemas/schemas.py` | single Pydantic module: auth (legacy), profile, fragrance, recommendation, quiz, StandardResponse envelope |
| `backend/app/auth/*` LEGACY | JWT HS256 via python-jose/passlib; secret lazily from JWT_SECRET_KEY env, None -> tokens invalid 401, app boots without it. get_current_user_id / get_optional_user_id |
| `frontend/src/lib/api.ts` `hooks.ts` `stores/app-store.ts` | axios client + ReactQuery hooks + Zustand persist store |

## 4. State / data management
- Anonymous-first: product flow needs no account. Ratings live in browser Zustand (persist to localStorage, scope in app-store.ts partialize). Server stores ratings ONLY via legacy auth endpoints POST /recommendations/rate, /batch-rate (upsert FragranceRating quiz_rating 1-10) and quiz finalize. Verified: frontend api.ts never calls /rate, /batch-rate, /personalized, or any /users/* — only /guest, catalog, quiz session. Auth retired from product, code retained.
- DB: backend/app/database.py sync SQLAlchemy engine, pool_pre_ping, pool_recycle=300, connect_timeout=10 (PG). Tables users/fragrance_ratings/quiz_sessions via Base.metadata.create_all in ensure_schema() (retry cooldown 10s); NO Alembic migrations at runtime (backend/alembic.ini exists but unused). App boots if DB down: catalog+recommender file-backed still work; quiz endpoints fail themselves. Config backend/app/config.py rewrites postgresql:// -> postgresql+psycopg2:// (bare URL pinned).
- Precomputed artifacts backend/app/data/: scentrix_master_cleaned.json (4559, SSOT, sha256 in metadata), node_embeddings_jaccard.npy [4559,64] float32 L2-normalised rows, node_ids_jaccard.json (4559 frag_ ids catalog order, verified first id frag_hermes_tutti-twilly-d-hermes_2023), metadata.json (method anchored InfoNCE 100 epochs lr0.01 tau0.5 k10 thr0.2 seed42, text model all-MiniLM-L6-v2, validation gates). Loaded once into memory singletons (catalog cache + gs_service); validated shape/dtype/NaN/Inf/count/dupes at startup; mismatch -> gs unavailable -> popularity fallback, app still starts.
- ID canonicalisation: _normalize_id (duplicated in services/catalog.py and models/models.py) prefixes frag_ if missing; applied on writes/reads.
- Quiz sessions: whole state JSON payload in quiz_sessions; TTL 30 min from created_at, NOT refreshed on write; expired deleted on read, purged on create. user_id nullable; guest uses sentinel owner 0 in guest-finalize ownership check.

## 5. ML pipeline touchpoints (training vs serving)
Serving (runtime, requirements.txt only): numpy>=1.26.4,<2, NO torch/sentence-transformers. embeddings.py does KNN only, no forward pass. Dockerfile installs requirements.txt only, copies backend/app (incl data artifacts) — ~small image.
Training (offline): backend/train.py regenerates artifacts inline (recovered from pre-cleanup commit 8d1c501; original checkpoint gitignored/lost per metadata description). Feeds catalog -> sentence-transformers all-MiniLM-L6-v2 384d text (L2-normalised) + scaled primary-accord one-hot 0.2 -> 64d features -> undirected Jaccard graph k=10 thr=0.2 -> 2-layer GraphSAGE, anchored InfoNCE (per-edge positive, 64 global negatives, uniformity Gram reg 1.0, tau0.5, dropout/edge-dropout 0.1, Adam lr0.01 100 epochs seed42 CPU) -> L2-normalise -> atomic export .npy/.json/metadata.json with semantic gates (dup rows, within/cross separation, isolated fraction bound 0.25, order invariance). Deps are pyproject optional ml extra: torch>=2.0, sentence-transformers>=3.0, pandas, ranx, huggingface-hub. Hatch scripts train/eval.
Eval (offline, not serving): backend/ml/eval/ — run_cold_start_eval.py (stdlib+numpy only, content-oracle Jaccard>0.2 same primary accord, k in 1,2,3,5, 300 trials, P@5/P@10/R@10/NDCG@10 + bootstrap, models s-centrix/popularity/random/content-itemknn; honest note: NO real user history, intrinsic proxy only), pipeline.py/config.py/metrics.py/aggregator.py/reporting.py/significance.py/quiz_simulator.py/split.py, models/graph_builder.py + graphsage_wrapper.py (eval copy, differs from train.py inline anchored loss — eval wrapper loss is simpler contrastive/reconstruction toy) + popularity/random baselines, many experiment scripts (bottleneck, oracle gap, seed selection...), runs/ published JSON/MD (ablations full/graph-only/text-only/current, retrained, smoke, real-data). data/baseline|current|full|graph-only|text-only artifact sets for ablations.
Boundary rule: to change recommendations serving behaviour edit dispatcher/services; to change embeddings rerun train.py and commit new artifacts; eval results do not affect serving until artifacts regenerated.

## 6. Cross-cutting
- CORS: CORSMiddleware allow_origins=settings.allowed_origins, allow_credentials True, allow_methods/headers *. Config default localhost:3000/127.0.0.1:3000/:8000; prod Render env ALLOWED_ORIGINS comma-separated incl https://scentrix.iamsujoy004.workers.dev (parser accepts comma string or JSON array, NoDecode). Missing origin = browser blocked.
- Errors: envelope {status:success,data} vs FastAPI HTTPException {detail} (404 fragrance/user/session, 401 auth, 403 quiz ownership, 500 rating save). No global exception handler/Sentry/rate-limit/correlation middleware (main.py docstring: intentionally minimal). Frontend: api.ts swallows catalog errors -> empty items; recos query surfaces error screen; cold-start retry once.
- Caching: backend catalog in-proc list+map cache (thread lock, version counter) + catalog router lru_cache(maxsize=32) keyed q/brand/family/accord/sort/version; embeddings in-RAM array; NO HTTP Cache-Control/ETag or Redis anywhere in backend/app (grep verified). Frontend ReactQuery stale 5min/gc 10min/no refetchOnFocus/retry1; images static /fragrances/<id>.webp from frontend/public (4583 files).
- Health/ops: GET /health returns db dialect, database_ready (ensure_schema), gs_embeddings.initialized; GET / root info. Lifespan logs schema+GS readiness, non-fatal. Keep-warm: .github/workflows/keep-warm.yml pings prod (Render 15-min sleep).

## 7. Docs cross-check (disagreements/gaps)
- docs/architecture.md largely ACCURATE vs code (states, quiz bands, TTL, artifacts, endpoints) — verified line by line sections above.
- Gaps found: (1) backend/alembic.ini present but no migrations used — create_all is truth. (2) schemas.py defines many unused legacy schemas (FragranceDetail neighbors, interaction events, auth) never wired to routers. (3) frontend PostHog disabled (commented in layout.tsx/Providers.tsx) despite package.json posthog-js dep + .env.example keys. (4) service comments reference deleted hybrid_search.py — historical. (5) eval graphsage_wrapper loss differs from train.py anchored InfoNCE — do not conflate. (6) services/catalog.py docstring says search/filter/sort lives there; actual filter/sort in routers/catalog.py. (7) Two dispatcher instances: module singleton in services/dispatcher.py unused by router (router instantiates own _dispatcher).

