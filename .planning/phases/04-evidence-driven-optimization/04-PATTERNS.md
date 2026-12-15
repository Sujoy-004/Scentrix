# Phase 4: Evidence-driven backend/frontend optimization - Pattern Map

**Mapped:** 2026-12-15
**Files analyzed:** 17
**Analogs found:** 15 / 17 (2 Stage A benchmark scripts have partial/no direct Win32/gh analog and reference `04-RESEARCH.md`)

## File Classification

### Stage A (`04-01`) — Baselines, CI Unblock & Golden Parity

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `.github/scripts/classify-changes.sh` | script / CI classifier | transform | `.github/scripts/classify-changes.sh` | exact (self) |
| `.github/scripts/test-classify-changes.sh` | test (shell unit) | transform | `.github/scripts/test-classify-changes.sh` | exact (self) |
| `backend/tests/test_golden_parity.py` | test (pytest integration/parity) | request-response | `backend/tests/test_catalog_cache.py`, `backend/tests/test_semantic_recommendations.py`, `backend/tests/test_recommendations.py` | exact |
| `.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py` | utility / benchmark | batch / file-I/O | `backend/ml/eval/run_cold_start_eval.py` (CLI + JSON report structure); no Win32 Job Object analog | partial (`04-RESEARCH.md` for Win32 Job Object) |
| `.planning/phases/04-evidence-driven-optimization/scripts/bench_frontend.mjs` | utility / browser benchmark | request-response | `frontend/tests/e2e/anonymous-flow.spec.ts` + `frontend/playwright.config.ts` | role-match |
| `.planning/phases/04-evidence-driven-optimization/scripts/probe_live.py` | utility / live probe | request-response | `backend/tests/load/locustfile.py` (endpoint shapes only — strictly read-only low-frequency per D-04) | partial |
| `.planning/phases/04-evidence-driven-optimization/scripts/collect_ci_baselines.py` | utility / CI scraper | batch / transform | None (`gh` CLI wrapper) | none (`04-RESEARCH.md` §5) |

### Stage B (`04-02`) — Gated Candidate Targets (Modified Only After Explicit `04-02` Plan Approval)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `backend/app/services/feature_based.py` | service | transform | `backend/app/services/feature_based.py`, `backend/app/services/catalog.py` | exact |
| `backend/app/services/dispatcher.py` | service | request-response | `backend/app/services/dispatcher.py`, `backend/app/services/embeddings.py` | exact |
| `backend/app/routers/recommendations.py` | controller / router | request-response | `backend/app/routers/recommendations.py` | exact (self) |
| `backend/app/services/catalog.py` | service | file-I/O / transform | `backend/app/services/catalog.py` | exact (self) |
| `backend/app/services/popularity.py` | service | transform | `backend/app/services/popularity.py`, `backend/app/services/catalog.py` | exact |
| `backend/app/services/embeddings.py` | service | transform | `backend/app/services/embeddings.py` | exact (self) |
| `backend/app/routers/catalog.py` | controller / router | request-response | `backend/app/routers/catalog.py` | exact (self) |
| `frontend/package.json` / `frontend/src/components/StandardQuiz.tsx` | config / component | event-driven | `frontend/package.json`, `frontend/src/components/StandardQuiz.tsx` | exact (self) |
| `frontend/public/_headers` / `frontend/src/components/FragranceCard.tsx` | config / component | request-response | `frontend/public/_headers`, `frontend/src/app/families/page.tsx` | exact |
| `.github/workflows/ci-cd.yml` | config / CI pipeline | batch / event-driven | `.github/workflows/ci-cd.yml` | exact (self) |

---

## Pattern Assignments

### Stage A (`04-01`) Files

#### `.github/scripts/classify-changes.sh` (script / CI classifier, transform)

**Analog:** `.github/scripts/classify-changes.sh`

**Classifier `case` ordering pattern** (lines 56-88):
```bash
classify_path() {
  local path="$1"
  case "$path" in
    backend/Dockerfile)
      # Must precede backend/*: Dockerfile changes/deletions/restorations
      # validate backend only and never trigger a production deploy (D-08).
      backend_validate=true ;;
    .dockerignore)
      # Root .dockerignore is shared build context: validate both, deploy neither (D-08).
      backend_validate=true
      frontend_validate=true ;;
    docs/*|*.md|*.mdx)
      # Docs rule precedes backend/* and frontend/* so Markdown files inside
      # backend/ or frontend/ (e.g. frontend/README.md) remain docs-only.
      : ;; # docs-only: neither validate nor deploy
    backend/*|backend|render.yaml)
      backend_validate=true
      backend_deploy=true ;;
    frontend/*|frontend)
      frontend_validate=true
      frontend_deploy=true ;;
    .github/workflows/*|.github/scripts/*|.gitignore)
      # CI/repo plumbing validates both layers without triggering deploys.
      backend_validate=true
      frontend_validate=true ;;
    *)
      # Unknown or newly-introduced areas fail closed and block deploys.
      backend_validate=true
      frontend_validate=true
      blocked_unknown=true
      offending_paths+=("$path") ;;
  esac
}
```
**Pattern to apply in `04-01`:** Add `.planning/*` alongside `docs/*|*.md|*.mdx` (or its own no-op branch before `*)`) so Phase 4 `.planning/phases/04-evidence-driven-optimization/scripts/*` and `evidence/*` files classify as non-deploying, non-blocking (`bv=false fv=false bd=false fd=false bu=false`) while preserving `*) blocked_unknown=true`.

---

#### `.github/scripts/test-classify-changes.sh` (test, transform)

**Analog:** `.github/scripts/test-classify-changes.sh`

**Unit assertion pattern** (lines 75-87, 138-140, 173-174):
```bash
expect() {
  # expect <name> <event> <list-content> <ebv> <efv> <ebd> <efd> <ebu> [substr...]
  local name="$1" event="$2" content="$3" ebv="$4" efv="$5" ebd="$6" efd="$7" ebu="$8"
  shift 8
  local out rc
  out="$(run_classifier "$event" "$content")"
  rc=$?
  if [ "$rc" -ne 0 ]; then
    fail "$name: classifier exited $rc (output: $out)"
    return
  fi
  assert_five_outputs "$name" "$out" "$ebv" "$efv" "$ebd" "$efd" "$ebu" "$@"
}

expect "docs-only (.md and docs/*)" "pull_request" \
  "M${TAB}docs/testing.md
M${TAB}README.md" "false" "false" "false" "false" "false"

expect "unknown path" "pull_request" \
  "A${TAB}new-area/file.txt" "true" "true" "false" "false" "true" "new-area/file.txt"
```
**Pattern to apply in `04-01`:** Add `expect` assertions for `.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py` and `evidence/*.json` under both `pull_request` and `push`, plus mixed `.planning/` + `backend/` or `frontend/` changes.

---

#### `backend/tests/test_golden_parity.py` (test, request-response)

**Analogs:** `backend/tests/conftest.py`, `backend/tests/test_catalog_cache.py`, `backend/tests/test_semantic_recommendations.py`, `backend/tests/test_recommendations.py`

**TestClient & session bootstrap pattern** (`backend/tests/conftest.py` lines 26-39):
```python
@pytest.fixture(scope="session", autouse=True)
def _app_bootstrap():
    """Create DB tables and warm the embedding cache once per session."""
    init_db()
    gs_service.initialize()
    yield


@pytest.fixture()
def client():
    """TestClient wrapping the real app (runs lifespan: init_db + embeddings)."""
    with TestClient(app) as c:
        yield c
```

**Deterministic parity comparison pattern** (`backend/tests/test_catalog_cache.py` lines 26-40):
```python
def test_cached_result_matches_the_uncached_implementation():
    for q, brand, family, accord, sort in [
        (None, None, None, None, None),
        (None, None, "floral", None, None),
        (None, None, "woody", None, "name"),
        ("oud", None, None, None, None),
        ("oud", None, None, None, "rating"),
        (None, "Chanel", None, None, None),
        (None, None, None, "amber", None),
    ]:
        cached = list(
            _query_catalog(q, brand, family, accord, sort, get_catalog_version())
        )
        expected = _uncached(q, brand, family, accord, sort)
        assert cached == expected, f"cache disagrees for {(q, brand, family, accord, sort)}"
```

**HTTP endpoint payload shape pattern** (`backend/tests/test_recommendations.py` lines 6-34):
```python
def test_guest_empty_ratings_state_zero(client):
    resp = client.post(
        "/recommendations/guest",
        json={"ratings": [], "quiz_submitted": False},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["state"] == 0
    assert body["state_label"] == "anonymous"
    assert body["source"] == "popularity"
    assert body["data"]
```

**Dispatcher + semantic parity pattern** (`backend/tests/test_semantic_recommendations.py` lines 112-133):
```python
def test_quiz_submitted_routes_to_embeddings_even_with_three_ratings():
    catalog = get_catalog()
    ratings = [_rating(str(catalog[i]["id"]), float(7 + i)) for i in range(3)]
    result = RecommendationDispatcher().dispatch(_req(ratings, quiz_submitted=True))

    assert result["state"] == COLD
    assert result["source"] == "embeddings"
    rec_ids = {str(r["id"]) for r in result["recommendations"]}
    assert not (rec_ids & {str(catalog[i]["id"]) for i in range(3)})
```
**Pattern to apply in `04-01`:** Freeze committed golden JSON fixtures (captured from unmodified `main`/branch HEAD before `04-02`) and assert exact equality on `state`, `state_label`, `source`, ordered `[item["id"] for item in data]`, exact serialized `match_score`, `reason`, `explanation`, `top_accords`, `top_notes` across all D-12 recommendation paths (`POST /recommendations/guest`: anonymous, cold 1-2 ratings, cold quiz precedence at 3+ ratings, warm 3+ ratings, empty/neutral/unknown fallback, seed exclusion) and catalog paths (`GET /fragrances/catalog`: family, accord, brand, q, sort, combined filter+sort, offset/limit/page/page_size, `total`, `GET /fragrances/{id}`).

---

#### `.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py` (utility / benchmark, batch / file-I/O)

**Analog:** `backend/ml/eval/run_cold_start_eval.py` (stdlib + `argparse` + `json` output; Win32 Job Object pattern from `04-RESEARCH.md`)

**Imports & repo-root resolution pattern** (`backend/ml/eval/run_cold_start_eval.py` lines 46-57, 71-74):
```python
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[3]
```
**Note:** Scripts under `.planning/phases/04-evidence-driven-optimization/scripts/` are 4 levels below repo root (`parents[4]`), add `str(REPO_ROOT / "backend")` to `sys.path` only in subprocesses as needed, and never modify `backend/requirements.txt` or `pyproject.toml`.

---

#### `.planning/phases/04-evidence-driven-optimization/scripts/bench_frontend.mjs` (utility / browser benchmark, request-response)

**Analogs:** `frontend/tests/e2e/anonymous-flow.spec.ts` and `frontend/playwright.config.ts`

**Playwright isolation & API origin pattern** (`frontend/playwright.config.ts` lines 20-22, 60-71):
```typescript
const e2eApiUrl = process.env.E2E_API_URL || 'http://localhost:8001';
const appApiUrl = process.env.NEXT_PUBLIC_API_URL || e2eApiUrl;
const e2eDatabaseUrl = process.env.E2E_DATABASE_URL || 'sqlite:///' + join(tmpdir(), 'scentrix-e2e.db').split('\\').join('/');
```

**Route iteration & wait pattern** (`frontend/tests/e2e/anonymous-flow.spec.ts` lines 23-30):
```typescript
for (const route of ['/', '/quiz', '/families', '/recommendations']) {
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBeLessThan(400);
  expect(page.url()).not.toContain('/auth/login');
  expect(page.url()).not.toContain('/login');
}
```
**Pattern to apply in `04-01`:** Drive `@playwright/test` (`chromium`) from `frontend/` against local `next start` / `opennextjs-cloudflare preview` + isolated Uvicorn on `:8001` across `/`, `/families`, `/families/amber`, `/quiz`, `/recommendations`, and `/fragrances/{id}` (fresh context for cold-cache, second navigation in same context for warm-cache), recording Navigation Timing, LCP (`PerformanceObserver`), and `page.on('response')` API waterfalls.

---

#### `.planning/phases/04-evidence-driven-optimization/scripts/probe_live.py` (utility / live probe, request-response)

**Analog:** `backend/tests/load/locustfile.py` (endpoint payloads only — MUST NOT run concurrent load or `/quiz/session/start` on prod per D-04)

**Guest recommendation payload pattern** (`backend/tests/load/locustfile.py` lines 95-101):
```python
self.client.post(
    "/recommendations/guest",
    json={"ratings": [], "quiz_confidence": None},
    name="/recommendations/guest [State 0]",
)
```
**Safety constraint (D-04 / `04-RESEARCH.md` §6):** Live production probes MUST be low-frequency, strictly read-only (`GET /health`, `GET /fragrances/catalog?limit=20&offset=0`, `GET /fragrances/{id}`, stateless `POST /recommendations/guest`, and frontend `GET` page loads). NEVER call `/fragrances/quiz/session/start` against live production (it writes `QuizSession` rows to Neon DB).

---

### Stage B (`04-02`) Candidate Targets (Audit & Gated Reference Analogs)

#### `backend/app/services/feature_based.py` (service, transform)

**Analogs:** `backend/app/services/feature_based.py` and `backend/app/services/catalog.py`

**Current hotspot pattern** (`backend/app/services/feature_based.py` lines 61-65, 113-117, 180-182, 232-235):
```python
    def _build_profile(
        self, ratings: list[Any], catalog: list[dict[str, Any]]
    ) -> dict[str, Any]:
        catalog_map = {str(item["id"]): item for item in catalog}
```
```python
            if weight > 0:
                desc = item.get("description", "").lower()
```
**Reusable catalog-map pattern** (`backend/app/services/catalog.py` lines 98-102 and `backend/app/services/dispatcher.py` lines 155-158):
```python
def get_catalog_map() -> dict[str, dict[str, Any]]:
    """Return {str(id): item} for every catalog item."""
    if _catalog_map_cache is None:
        get_catalog()
    return _catalog_map_cache or {}
```
```python
        catalog = self._catalog
        catalog_map = (
            get_catalog_map() if self._uses_default_catalog else {str(i["id"]): i for i in catalog}
        )
```
**Guardrail:** Any reuse of `get_catalog_map()` or precomputed `_description_lower` in `FeatureBasedService` must keep a safe fallback when unit tests pass synthetic `catalog` lists directly to `FeatureBasedService().score(ratings, custom_catalog)`.

---

#### `backend/app/services/dispatcher.py` & `backend/app/routers/recommendations.py` (service + router, request-response)

**Analogs:** `backend/app/services/dispatcher.py` and `backend/app/routers/recommendations.py`

**Current duplicate/import-time instantiation** (`backend/app/routers/recommendations.py` line 36 and `backend/app/services/dispatcher.py` lines 131-147, 215-216):
```python
# backend/app/routers/recommendations.py:36
_dispatcher = RecommendationDispatcher()
```
```python
# backend/app/services/dispatcher.py:145-146, 215-216
        self._uses_default_catalog = catalog is None
        self._catalog = catalog if catalog is not None else get_catalog()
...
# Module-level singleton.
dispatcher = RecommendationDispatcher()
```
**Lazy initialization pattern already used in same router** (`backend/app/routers/recommendations.py` lines 39-46):
```python
def _ensure_embeddings() -> None:
    """Lazily warm the embedding cache; failures fall back to popularity."""
    if not gs_service.initialized:
        try:
            gs_service.initialize()
        except Exception as exc:  # pragma: no cover - defensive
            logger.warning("Embedding cache init failed (%s) — popularity fallback active", exc)
```
**Pattern to preserve:** Keep `from app.services.dispatcher import RecommendationDispatcher, dispatcher` importable if any caller/test expects the symbol, while consolidating the router and module singleton or deferring `get_catalog()` out of module import time into lifespan/first use.

---

#### `backend/app/services/catalog.py` & `backend/app/services/popularity.py` (service, file-I/O / transform)

**Analogs:** `backend/app/services/catalog.py` and `backend/app/services/popularity.py`

**Hydration hook pattern** (`backend/app/services/catalog.py` lines 48-63):
```python
def _hydrate(row: dict[str, Any]) -> dict[str, Any]:
    """Add derived lookups and safe numeric coercion to one catalog row."""
    all_notes = (
        (row.get("top_notes") or [])
        + (row.get("middle_notes") or [])
        + (row.get("base_notes") or [])
    )
    row["_notes_set"] = {str(n).lower() for n in all_notes if n}
    row["_accords_set"] = {str(a).lower() for a in (row.get("accords") or []) if a}

    rating_count = row.get("rating_count")
    row["rating_count"] = int(rating_count) if rating_count is not None else 0
    rating_value = row.get("rating_value")
    row["rating_value"] = float(rating_value) if rating_value is not None else 3.5

    return row
```
**Versioned cache invalidation pattern** (`backend/app/services/catalog.py` lines 25-31):
```python
def get_catalog_version() -> int:
    """Counter that changes whenever the catalog is (re)loaded.

    Callers that cache derived results (filtered/sorted views) include this
    in their cache key so a reload invalidates them automatically.
    """
    return _catalog_version
```
**Timsort tie-breaking in `PopularityService.get_top`** (`backend/app/services/popularity.py` lines 49-51):
```python
            for item in sorted(
                catalog, key=lambda x: x.get("rating_count", 0), reverse=True
            )[:count]
```
Any pre-sorted cache for `PopularityService.get_top` or `FeatureBasedService._popularity_fallback` MUST key on `get_catalog_version()` (and `catalog is get_catalog()`) and preserve exact Python Timsort stability for equal `rating_count` ties.

---

#### `backend/app/routers/catalog.py` (controller / router, request-response)

**Analog:** `backend/app/routers/catalog.py`

**Bounded `lru_cache` + version key pattern** (lines 244-275, 294-303):
```python
@lru_cache(maxsize=32)
def _query_catalog(
    q: str | None,
    brand: str | None,
    family: str | None,
    accord: str | None,
    sort: str | None,
    version: int,
) -> tuple[tuple[dict[str, Any], float], ...]:
```
```python
    matched = list(
        _query_catalog(
            q,
            brand,
            family,
            accord,
            sort,
            get_catalog_version(),
        )
    )
```
**Scoped `Cache-Control` boundary (D-10):** FastAPI `Response` header injection (`response.headers["Cache-Control"] = ...`) may only be added to `GET /fragrances/catalog` and `GET /fragrances/{fragrance_id}` (`catalog.py:277-335`) — NEVER to `/recommendations/*` or `/fragrances/quiz/*`.

---

#### `backend/app/services/embeddings.py` (service, transform)

**Analog:** `backend/app/services/embeddings.py`

**KNN search pattern** (lines 222-236):
```python
        similarities = np.dot(self._embeddings, centroid)  # [N]

        top_indices = np.argsort(similarities)[::-1]

        exclude_set = set(exclude_ids or [])
        results: list[dict[str, float]] = []
        for idx in top_indices:
            fid = self._node_ids[idx]
            if fid in exclude_set:
                continue
            results.append({"id": fid, "score": float(similarities[idx])})
            if len(results) >= top_k:
                break

        return results
```
**Parity warning:** `np.argsort(similarities)[::-1]` reverses quicksort order on ties; any `argpartition` optimization in `04-02` must prove exact ordered ID and float equality against `test_golden_parity.py`.

---

#### `frontend/public/_headers`, `frontend/src/components/FragranceCard.tsx`, `frontend/src/components/StandardQuiz.tsx` (config / component)

**Analogs:** `frontend/public/_headers`, `frontend/src/app/families/page.tsx`, `frontend/src/components/StandardQuiz.tsx`

**Static asset headers pattern** (`frontend/public/_headers` lines 1-4):
```text
# https://developers.cloudflare.com/workers/static-assets/headers
# https://opennext.js.org/cloudflare/caching#static-assets-caching
/_next/static/*
  Cache-Control: public,max-age=31536000,immutable
```

**Lazy image pattern** (`frontend/src/app/families/page.tsx` lines 79-85 vs `frontend/src/components/FragranceCard.tsx` lines 79-83):
```tsx
                    <img
                      src={asset.src!}
                      alt={family.name}
                      loading="lazy"
```

**Unused import candidate** (`frontend/src/components/StandardQuiz.tsx` line 14 & `frontend/package.json` line 31):
```tsx
import posthog from 'posthog-js';
```
Per D-09, `posthog-js` may only be removed in `04-02` after `04-01` proves zero indirect/dynamic usage and measurable install/bundle impact.

---

## Shared Patterns

### 1. FastAPI Router Envelope & Dependency-Free Guest Contract
**Sources:** `backend/app/routers/catalog.py`, `backend/app/routers/recommendations.py`, `backend/app/main.py`
**Apply to:** `test_golden_parity.py` and any Stage B backend route changes
- All catalog and recommendation routes return `{"status": "success", "data": ...}` (with `recommendations.py:82-90` also returning top-level `"state"`, `"state_label"`, `"source"`).
- `SEC-01..03` boundaries (`users.py`, `auth/`, `CORS` in `main.py:55-61`, `DATABASE_URL` startup log in `main.py:30`, Pydantic `GuestRatingInput` bounds) are frozen per D-09.

### 2. Versioned In-Process Catalog Cache & `sys.path` Test Bootstrap
**Sources:** `backend/app/services/catalog.py:21-31,72-102`, `backend/tests/conftest.py:14-31`
**Apply to:** `backend/tests/test_golden_parity.py`, `feature_based.py`, `popularity.py`, `catalog.py`
- In-process catalog mutations/reloads bump `_catalog_version` under `_load_lock`. Any derived cache (such as `@lru_cache(maxsize=32)` in `catalog.py:244` or cached pre-sorted lists in `popularity.py`) MUST include `get_catalog_version()` and validate `catalog is get_catalog()` before bypassing work.

### 3. Frontend 10s Warm / 80s Cold-Start Retry Contract & E2E Isolation
**Sources:** `frontend/src/lib/api.ts:12-60`, `frontend/playwright.config.ts:20-73`
**Apply to:** `bench_frontend.mjs` and any Stage B frontend/hooks optimization
- `WARM_TIMEOUT = 10_000`, `COLD_START_TIMEOUT = 80_000`, retry once on timeout/network/`502`/`503`/`504`, `4xx` never retried.
- Local Playwright runs against `E2E_API_URL=http://localhost:8001` with isolated temp SQLite (`E2E_DATABASE_URL`), `workers: 1`, `retries: 0`.
- `next@16.3.8` and `@opennextjs/cloudflare@^1.20.9` in `frontend/package.json` are strictly pinned per D-11.

### 4. CI/CD Path Classification & Security/Deploy Gates
**Sources:** `.github/scripts/classify-changes.sh`, `.github/workflows/ci-cd.yml`
**Apply to:** `classify-changes.sh`, `test-classify-changes.sh`, `ci-cd.yml`
- Layer 1 classifier runs fail-closed (`blocked_unknown=true` on unrecognized paths).
- PRs validate only; `push` to `main` deploys backend before frontend with `environment: Production` approval gate and exact-SHA checks (`ci-cd.yml:236-265`). Any CI speedup in `04-02` must preserve all checks (`check-deps-parity.sh`, `ruff check app`, `pytest tests -q --no-cov`, `eslint .`, `type-check`, `no localhost:8000` chunk check) and deploy gates.

---

## No Analog Found

Files with no close match in the codebase (planner should use `04-RESEARCH.md` patterns instead):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py` (Win32 Job Object wrapper portion) | utility / runner | batch | No existing Win32 `ctypes` Job Object (`CreateJobObjectW`, `JOBOBJECT_EXTENDED_LIMIT_INFORMATION`, `JOBOBJECT_CPU_RATE_CONTROL_INFORMATION`) or `tracemalloc` / `GetProcessMemoryInfo` profiler exists in repo; follow `04-RESEARCH.md` §2 (`Architecture Patterns` -> `Backend Baseline Harness Mechanics`). |
| `.planning/phases/04-evidence-driven-optimization/scripts/collect_ci_baselines.py` | utility / CI scraper | batch | No existing `gh run list` / `gh run view --json` metrics collector exists in repo; follow `04-RESEARCH.md` §5 (`CI Duration Baseline Mechanics`). |

---

## Metadata

**Analog search scope:** `.github/`, `backend/app/`, `backend/tests/`, `backend/ml/eval/`, `frontend/src/`, `frontend/tests/`, `frontend/public/` (verified git-tracked via `git ls-files`)
**Files scanned:** 30 git-tracked files
**Pattern extraction date:** 2026-12-15
