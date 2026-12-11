# API reference

Base URL: `http://localhost:8000` locally, `https://scentrix-api.onrender.com` live. Interactive OpenAPI explorer: `/docs` on either. All responses use a `{status, data}` envelope; recommendation responses also carry `state`, `state_label`, and `source`. The product flow is anonymous — endpoints marked *legacy* exist for compatibility and are not called by the demo app.

## Catalog

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/fragrances/catalog` | — | Paginated catalog. Query: `limit`, `offset`, `q` (search), `brand`, `family`, `accord`, `sort`. |
| GET | `/fragrances/{fragrance_id}` | — | Single fragrance detail (ids are `frag_…` canonical, see Architecture). |

## Adaptive quiz (`/fragrances/quiz/session`)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/start` | optional | Start a session. Body: `{seed_count, candidate_pool_size, filters}` (frontend sends 8 / 250). Seeds span olfactory families. |
| POST | `/{session_id}/answer` | optional | Record one answer: `{fragrance_id, rating_1_to_10, source}`. Stored in the DB session (30-min TTL). |
| POST | `/{session_id}/evaluate` | optional | Compute confidence (bands: high ≥ 0.72, medium ≥ 0.58) and decide whether extension questions are needed. |
| GET | `/{session_id}/next-questions` | optional | Next extension questions, ranked by uncertainty/diversity. Query: `count`. |
| POST | `/{session_id}/finalize` | legacy | Persist quiz ratings for a user; marks the quiz complete. |
| POST | `/{session_id}/guest-finalize` | optional | Finalize a guest quiz (no rating write) — the product flow. |

## Recommendations

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/recommendations/guest` | — | The product endpoint. Body: `{ratings: [{fragrance_id, rating, ...}], quiz_submitted?, quiz_confidence?}`. Routed through the 3-state dispatcher; response includes `state`, `state_label`, `source` (`popularity` / `embeddings` / `feature_based`). |
| POST | `/recommendations/rate` | legacy | Save a single 1–10 rating. |
| POST | `/recommendations/batch-rate` | legacy | Save many ratings at once. |
| GET | `/recommendations/personalized` | legacy | Recommendations from a user's stored ratings. |

## Legacy users

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/users/profile` | legacy (Bearer) | Profile + rating count. |
| POST | `/users/preferences` | legacy (Bearer) | Merge stored preferences. |

## System

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | — | `{status:"success", data:{status:"ok", database, database_ready, gs_embeddings:{initialized}}}`. |
| GET | `/` | — | API name/version/status. |

## Errors & behavior

- CORS: only origins in `ALLOWED_ORIGINS` may call from a browser (see [Configuration](configuration.md)).
- If the embedding cache fails to load, the dispatcher falls back to popularity — `/health` reports `gs_embeddings.initialized`.
- If the database is down, catalog/recommendations still work; quiz endpoints fail until it recovers (`database_ready` in `/health`).

Source of truth: `backend/app/routers/` (`catalog.py`, `quiz.py`, `recommendations.py`, `users.py`) and `backend/app/main.py`; schemas in `backend/app/schemas/schemas.py`.
