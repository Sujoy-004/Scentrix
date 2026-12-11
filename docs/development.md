# Development

## Repo layout

| Path | Contents |
|---|---|
| `frontend/src/app/` | App Router pages (`/`, `/quiz`, `/recommendations`, `/families`, `/families/[family]`, `/fragrances/[id]`) |
| `frontend/src/components/` | UI components (StandardQuiz, RatingControls, FragranceCard, StateIndicator, …) |
| `frontend/src/lib/` | API client (`api.ts`), families data (`families.ts`, 18 entries), hooks |
| `frontend/src/stores/` | Zustand stores (quiz responses, recommendations cache, preferences) |
| `backend/app/` | FastAPI app: `routers/`, `services/` (dispatcher, embeddings, feature_based, popularity, catalog, quiz_sessions), `models/`, `schemas/`, `auth/` (legacy) |
| `backend/app/data/` | Catalog JSON (4,559) + embedding artifacts (`.npy`, id index, `metadata.json`) |
| `backend/ml/` | Training/eval code (`train.py` at `backend/`, eval harness in `ml/eval/`, tests in `ml/tests/`) |
| `backend/tests/` | Backend pytest suite |
| `frontend/tests/` | Playwright E2E + visual regression |
| `video-production/` | Product film (HyperFrames composition, renders, QA) — see its README |
| `docs/` | These guides |

## Backend workflow

```bash
cd backend
python -m venv venv
venv\Scripts\python.exe -m pip install -r requirements.txt   # serving deps only
# or: pip install -e ".[dev]"                                  # + pytest/ruff/mypy
venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

- Package config, ruff (line-length 100, py311), mypy, and pytest settings live in `backend/pyproject.toml`; `backend/ruff.toml` also exists.
- The `ml` extra (`pip install -e ".[ml]"`) adds torch, sentence-transformers, pandas, ranx — only needed for retraining/evaluation, never for serving.

## Frontend workflow

```bash
cd frontend
npm install
npm run dev        # :3000
npm run build      # production build
npm run lint       # eslint . --fix
npm run type-check # tsc --noEmit
```

Scripts are defined in `frontend/package.json`. The app is anonymous-first: do not add auth gates to the product flow without updating [Architecture](architecture.md) and the dispatcher tests.

## Conventions worth preserving

- **Fragrance IDs** are canonical `frag_<brand>_<name>_<year>` strings; `_normalize_id` in the catalog service canonicalises legacy ids on read/write.
- **Ratings are directional:** weight `(rating − 5)/5` clamped to [−1, 1]; 5 = neutral/no signal.
- **Quiz precedence:** a submitted quiz always routes to Cold in the dispatcher.
- **Fallbacks:** every recommendation state falls back to popularity; never return an empty list.
- **No torch at serving time:** embeddings are loaded as NumPy arrays from `backend/app/data/`.

## Retraining embeddings (offline)

```bash
cd backend
pip install -e ".[ml]"
python train.py            # defaults: 100 epochs, all-MiniLM-L6-v2, seed 42 (--skip-text reuses cached text embeddings)
```

`train.py` validates outputs, writes `app/data/metadata.json`, and atomically replaces artifacts. Details and honesty caveats: [ML & evaluation](ml-and-evaluation.md).

## Contributing workflow

1. Branch from `main`; keep changes scoped.
2. Run the relevant suites ([Testing](testing.md)) before pushing.
3. Update the guide that owns the topic you touched (see [docs index](README.md#accuracy-note)) — one authoritative home per topic.
