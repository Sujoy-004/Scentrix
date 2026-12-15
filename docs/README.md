# Scentrix documentation

Start here. This index routes you to the right guide by what you are trying to do.

## Pick your path

| I want to… | Go to |
|---|---|
| Run Scentrix locally in a few minutes | [Getting started](getting-started.md) |
| Understand how the recommendation engine works | [Architecture](architecture.md) |
| Use the app (quiz, ratings, recommendations) | [User guide](user-guide.md) |
| Call the API | [API reference](api.md) |
| Configure environment variables | [Configuration](configuration.md) |
| Work on the code | [Development](development.md) |
| Run or write tests | [Testing](testing.md) |
| Understand the ML model and its evaluation | [ML & evaluation](ml-and-evaluation.md) |
| Deploy the $0 free-tier stack | [Deployment](deployment.md) (also [../DEPLOYMENT.md](../DEPLOYMENT.md)) |
| Fix a problem | [Troubleshooting](troubleshooting.md) |
| Release history | [CHANGELOG.md](../CHANGELOG.md) |
| Contribute | [CONTRIBUTING.md](../CONTRIBUTING.md) |
| Report a vulnerability | [SECURITY.md](../SECURITY.md) |
| Watch the product film | [../video-production/README.md](../video-production/README.md) |

## By audience

- **Visitors / end users** — [User guide](user-guide.md), then the live app at <https://scentrix.iamsujoy004.workers.dev>.
- **Developers** — [Getting started](getting-started.md) → [Development](development.md) → [Architecture](architecture.md).
- **API consumers** — [API reference](api.md) (or the live OpenAPI explorer at <https://scentrix-api.onrender.com/docs>).
- **ML researchers** — [ML & evaluation](ml-and-evaluation.md), then `backend/ml/eval/README-COLD-START.md` and `backend/ml/eval/ABLATIONS.md`.
- **Maintainers** — [Deployment](deployment.md), [Troubleshooting](troubleshooting.md), [Testing](testing.md).

## Repository map

| Path | What lives there |
|---|---|
| `frontend/` | Next.js 16 (App Router) anonymous-first UI |
| `backend/app/` | FastAPI serving API (catalog, quiz, recommendations, legacy users) |
| `backend/app/data/` | Catalog JSON (4,559 fragrances) + precomputed GraphSAGE embeddings |
| `backend/ml/` | Offline training/evaluation code and recorded eval runs |
| `backend/tests/`, `backend/ml/tests/` | Pytest suites |
| `frontend/tests/` | Playwright E2E + visual-regression specs |
| `video-production/` | The 60-second product film: composition source, renders, QA |
| `docs/` | These guides |

## Accuracy note

Every claim in these guides was checked against the source at the time of writing: the catalog count (4,559) is the length of `backend/app/data/scentrix_master_cleaned.json`, the 18 families are the entries in `frontend/src/lib/families.ts`, and the recommendation states match `backend/app/services/dispatcher.py`. Where the product UI still shows older marketing copy, that is called out explicitly in [Troubleshooting → Known limitations](troubleshooting.md#known-limitations) — the documentation does not repeat unverified numbers.
