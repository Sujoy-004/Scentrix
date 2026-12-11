# Architecture

Scentrix is a two-tier app with precomputed ML artifacts. The backend owns all recommendation logic; the frontend is an anonymous-first Next.js UI. No vector database, Redis, Neo4j, or message queue runs at serving time.

```mermaid
flowchart LR
    B[Browser] --> FE["Next.js 16 frontend<br/>Cloudflare Workers / localhost:3000"]
    FE -->|"HTTP + {status,data} envelope"| BE["FastAPI backend<br/>(Render / localhost:8000)"]
    BE --> CAT["Catalog JSON<br/>4,559 fragrances"]
    BE --> EMB["GraphSAGE embeddings<br/>4559×64 .npy (NumPy only)"]
    BE --> DB["SQLite or Postgres<br/>users · ratings · quiz_sessions"]
    BE --> DISP["3-state dispatcher"]
    DISP --> POP["State 0 · Popularity"]
    DISP --> COLD["State 1 · User-vector KNN"]
    DISP --> WARM["State 2 · Feature Jaccard"]
```

![Fragrance families browsing](assets/families.webp)

*Browsing by family: 18 olfactory families in `frontend/src/lib/families.ts`.*

![Fragrance detail with top/middle/base note pyramid](assets/fragrance-detail.webp)

*Fragrance detail: the note pyramid behind every scent.*

## Components

| Component | Location | Responsibility |
|---|---|---|
| Frontend | `frontend/src/app/` | Pages: home/catalog (`page.tsx`), `/quiz`, `/recommendations`, `/families`, `/families/[family]`, `/fragrances/[id]`. Client state in Zustand stores (`frontend/src/stores/`). API base from `NEXT_PUBLIC_API_URL` (`frontend/src/lib/api.ts`). |
| Backend entry | `backend/app/main.py` | Mounts catalog/quiz/recommendations/users routers, CORS, `/health`, lifespan init (schema + embedding cache). |
| Catalog service | `backend/app/services/catalog.py` | Loads the JSON source of truth, search/filter/sort, ID normalisation (`frag_…`). |
| Dispatcher | `backend/app/services/dispatcher.py` | The 3-state warmth machine (below). Popularity is the safety net in every state. |
| Embeddings service | `backend/app/services/embeddings.py` | Loads `[4559×64]` L2-normalized rows; builds the signed user vector and runs NumPy KNN. No torch at serving time. |
| Feature service | `backend/app/services/feature_based.py` | Warm-state weighted overlap on notes/accords/family/occasion + popularity. |
| Popularity service | `backend/app/services/popularity.py` | Anonymous ranking by `rating_count`; fallback for every failure. |
| Quiz store | `backend/app/services/quiz_sessions.py` + `backend/app/routers/quiz.py` | DB-backed adaptive-quiz sessions (JSON payload, 30-min TTL). |
| Database | `backend/app/database.py`, `backend/app/models/models.py` | Sync SQLAlchemy; tables created on startup. |

## The 3-state warmth machine

State is derived fresh per request in `determine_state()` (`backend/app/services/dispatcher.py`); `WARM_THRESHOLD = 3`.

| State | Trigger | Strategy |
|---|---|---|
| **0 — Anonymous** | 0 ratings and no quiz submitted | Popularity (`rating_count` descending) |
| **1 — Cold** | Quiz submitted (any rating count) **or** 1–2 ratings without a quiz | GraphSAGE user-vector + cosine KNN |
| **2 — Warm** | 3+ ratings and no quiz submitted | Feature-based weighted Jaccard overlap |

Precedence matters: a submitted quiz always routes to Cold — the quiz is the strongest cold-start signal — even if the user also has 3+ organic ratings. If any strategy raises, or the embedding cache cannot load, the dispatcher falls back to popularity, so the API never returns an empty list. A rating of exactly 5 is neutral (`w = (rating − 5)/5 = 0`); an all-neutral profile falls back to popularity rather than fabricating a preference.

## Request flow (guest recommendations)

1. Frontend sends the local ratings (+ optional quiz confidence) to `POST /recommendations/guest`.
2. Dispatcher derives the state, routes to popularity / embeddings / feature-based, hydrates results from the catalog, and attaches a grounded explanation (shared accords/notes with the highest-rated seed) for the embedding path.
3. Response envelope: `{status, data, state, state_label, source}`.

## Adaptive quiz flow

1. `POST /fragrances/quiz/session/start` — 8 seed questions spanning olfactory families (frontend sends `seed_count: 8, candidate_pool_size: 250`).
2. `POST …/{id}/answer` per rating (1–10; UI buttons map Dislike=3 / Neutral=5 / Love=9, see `frontend/src/components/RatingControls.tsx`).
3. `POST …/{id}/evaluate` — confidence from stability/margin/consistency/coverage components; bands: **high ≥ 0.72**, **medium ≥ 0.58**, else low. Medium adds up to 3 extension questions, low adds up to 5, capped at 16 total (`backend/app/routers/quiz.py`).
4. `GET …/{id}/next-questions` serves extension questions ranked by uncertainty/diversity; `…/guest-finalize` completes a guest quiz without writing ratings.
5. Sessions persist in the `quiz_sessions` table and expire after 30 minutes, so the flow survives restarts and works across instances.

## Persistence boundaries

- **Catalog + embeddings:** files in `backend/app/data/` (`scentrix_master_cleaned.json`, `node_embeddings_jaccard.npy`, `node_ids_jaccard.json`, `metadata.json`). Loaded in memory at startup — no database needed for catalog/recommendations.
- **Database:** only `users`, `fragrance_ratings`, `quiz_sessions`. The product (anonymous guest) flow stores nothing server-side except quiz sessions; legacy rating endpoints exist but the demo app never calls them.

## Deployment topology

Browser → Cloudflare Workers (frontend) → FastAPI on Render → Neon Postgres. See [Deployment](deployment.md) for limits and the keep-warm workflow.
