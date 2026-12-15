# Phase 4: Evidence-driven backend/frontend optimization - Context

**Gathered:** 2026-12-15
**Status:** Ready for planning (Stage A `04-01` baseline discovery first; `04-02` code edits gated by explicit plan approval)
**Branch target:** `phase/04-evidence-driven-optimization` from verified `main` HEAD `b80b23bfa72e2f9c6464924a0ba25993889bb848`

<domain>
## Phase Boundary

Measure real backend, frontend, and CI baselines first (`04-01`), then apply only evidence-justified backend, frontend, caching, dependency, or CI/build optimizations (`04-02`) backed by reproducible before/after benchmarks and strict deterministic output parity. No speculative rewrites, no security/hardening scope creep (`SEC-01..03` stays deferred to v2), no recommendation-semantic changes, and no merge to `main` or production deployment without explicit user authorization.

</domain>

<decisions>
## Implementation Decisions

### Baseline Environment & Scope (`04-01`)
- **D-01:** Store Phase 4 artifacts in `.planning/phases/04-evidence-driven-optimization/`:
  - `04-BASELINES.md` — single source of truth for baseline measurements, methodology, environment, commit SHA, and before/after comparisons.
  - `scripts/` — committed, reproducible benchmark scripts (must not become part of `backend` or `frontend` runtime packages).
  - `evidence/` — raw measurement outputs where useful and reasonably sized.
- **D-02:** Backend baseline measures Python import time, application lifespan startup, first-request latency, and subsequent warm-request latency separately, plus process RSS, peak RSS, and `tracemalloc` allocations (explicitly distinguishing Python-tracked allocations from total process RSS).
- **D-03:** Run a single-worker Uvicorn local benchmark under controlled CPU and memory limits approximating Render's `0.1 CPU / 512 MB` envelope. Document exact limits and Windows/container tooling limitations honestly; do not claim exact Render parity.
- **D-04:** Probe live Render and Cloudflare Worker endpoints conservatively (low-frequency, read-only only). Record observed warm and naturally cold-woken responses separately without restarting, redeploying, load-testing, or sending state-changing requests. Separate local, resource-capped, and production numbers in `04-BASELINES.md` with commands, repetitions, median, and p95 where sample sizes permit.
- **D-05:** Frontend baseline captures both build output (Next.js route chunk sizes, `.open-next/worker.js` bundle size, static asset footprint, total build output) and runtime browser metrics (Navigation Timing, LCP, and API request waterfall timings, status codes, and failures on `/`, `/catalog`, `/quiz`, and `/recommendations`) across cold-cache and warm-cache. Record browser version, viewport, cache state, build commit SHA, repetitions, median, and p95. No frontend code edits or optimizations during `04-01`.
- **D-06:** Collect CI duration baselines read-only via `gh` CLI across the last 5–10 completed runs on `main` without triggering new workflows. Record workflow name, run ID, commit SHA, conclusion, start/completion timestamps, execution duration, and queue duration separately; exclude or clearly label cancelled, failed, and rerun attempts and document sample selection.

### Optimization Bar & Target Scope (`04-02`)
- **D-07:** `04-01` must output a ranked optimization candidate list grounded in measured evidence, explicitly evaluating both measured hotspots and identified structural candidates (`catalog_map` rebuild in `backend/app/services/feature_based.py`, duplicate `RecommendationDispatcher` instances in `backend/app/services/dispatcher.py` and `backend/app/routers/recommendations.py`, and embedding lookup / KNN ranking / scoring paths). Each candidate documents: (1) observed bottleneck and baseline, (2) estimated impact on latency/memory/CPU/bundle/per-request overhead, (3) expected improvement and measurement method, (4) implementation complexity, regression risk, and trade-offs, and (5) required tests and exact output-parity checks.
- **D-08:** `04-02` proposes only candidates with demonstrated bottlenecks and credible, measurable improvement hypotheses (prefer ~15% gain where applicable, without making 15% a rigid universal cutoff; eliminating demonstrable per-request overhead also qualifies). **Require explicit owner approval of the `04-02` plan before modifying code.** Preserve clean paths; no speculative refactoring or cosmetic optimization. — **Reversibility:** costly if unapproved changes touch hot paths — gated by explicit `04-02` plan approval before editing.
- **D-09:** Passive dependency and bundle trims are permitted in `04-02` only after proving a package is genuinely unused (including indirect imports, dynamic imports, and build tooling) and showing measurable impact (bundle size, build/install time, cold-start, or memory). Treat `posthog-js` as a candidate to verify in production bundle output, not an assumed bottleneck; never remove legacy auth libraries without proof they are completely unused; never modify auth routes, authorization behavior, CORS policies, security logging, or request-input security controls (`SEC-01..03` remain strictly deferred to v2).
- **D-10:** Permitted optimization levers in `04-02` (only when `04-01` proves a bottleneck and the approved plan justifies the change):
  - **Frontend:** targeted dynamic imports, component code-splitting, asset/query tuning, and React Query/prefetch tuning with correct observable behavior.
  - **HTTP caching:** carefully scoped `Cache-Control` headers for public catalog and fragrance-detail responses only, with freshness/invalidation verified; NEVER add shared caching for personalized, user-specific, quiz, or recommendation responses.
  - **CI/build:** Next.js build and pytest execution speedups (caching, eliminating demonstrably redundant work) while preserving every existing CI check, test, security validation, deploy condition, and approval gate.
- **D-11:** Non-negotiable constraints: keep `next` pinned at `16.3.8` and `@opennextjs/cloudflare` pinned at `1.20.9`; preserve `frontend/src/lib/api.ts` 10s warm / 80s cold-start retry-once contract (`4xx` never retried); preserve recommendation semantics, quiz precedence, API contracts, explanations, and existing visual layout/design. — **Reversibility:** one-way / costly — changing OpenNext/Next pins breaks Cloudflare deployment (`Error 1101`) and altering cold-start/recommendation contracts breaks live UX expectations.

### Regression & Output-Parity Bar
- **D-12:** Capture golden fixtures from the unmodified `04-01` baseline using controlled, deterministic fixture data/inputs and commit permanent parity tests under `backend/tests/` (integrated into `pytest` and CI). Coverage must include:
  - **Recommendations:** anonymous/popularity, cold-start GraphSAGE-Jaccard KNN, warm feature-based Jaccard, quiz precedence and quiz-driven paths, fallback behavior (empty/insufficient/all-neutral inputs), seed exclusion, ordering, explanations, and reason labels.
  - **Catalog:** representative filter combinations, sorting fields/directions, combined filter+sort, pagination, result counts, and response metadata.
  Never update golden fixtures merely to make failing tests pass; intentional semantic changes require an explicit `PROJECT.md` decision.
- **D-13:** Zero-tolerance output parity: require exact ordered recommendation IDs (preserving deterministic tie-breaking) and exact API-serialized score values (`pytest.approx` max `1e-9` permitted only for internal numerical comparisons when technically necessary; zero serialized score drift, ranking drift, explanation/reason drift, fallback drift, or seed-exclusion drift). Document any genuinely nondeterministic excluded fields only when they cannot affect behavior.
- **D-14:** Scope-based verification in `04-02`: frontend or API changes affecting rendered data/behavior require `tsc --noEmit`, `eslint`, `test:e2e:functional`, and `test:e2e:visual` (all 18 existing visual baselines; investigate differences rather than casually regenerating snapshots). Pure backend internal optimizations with demonstrably unaffected frontend still require full backend regression + golden parity tests. Note: `backend/ml/eval/run_cold_start_eval.py` uses an intrinsic proxy simulation rather than real user interaction history and cannot independently prove live recommendation quality.

### Delivery, Git Hygiene & Release Boundary
- **D-15:** Work on dedicated branch `phase/04-evidence-driven-optimization` created from current verified `main` HEAD (`b80b23bfa72e2f9c6464924a0ba25993889bb848`), leaving `main` unchanged throughout Phase 4 implementation and validation. Preserve all pre-existing unrelated untracked files (`cf-probe*.mjs`, `cf-verify.ps1`, `.tmp-front-approve.json`, etc.) untouched — never delete, move, stash, or stage them, and never run `git add .` or `git add -A`. Inspect `git status` and `git diff --cached` before every commit.
- **D-16:** Separate implementation completion from production release and post-deployment verification across four stages:
  - **Stage A (`04-01`):** Capture baselines, commit deterministic golden parity tests, record methodology and ranked candidates.
  - **Stage B (`04-02`):** Implement explicitly approved optimizations, complete all applicable local, resource-capped, CI, backend parity, frontend E2E, and visual regression checks with reproducible before/after evidence -> mark `04-02` `CODE-COMPLETE`.
  - **Stage C (Hold point):** Explicit production release authorization gate (`config.json` `authorization` gate). Never push, merge, deploy, or trigger production release to complete Phase 4; preserve GitHub Production environment protections and approval requirements. Owner direct-push capability does not bypass this gate.
  - **Stage D (Post-deployment verification):** After explicit release authorization and deployment, run conservative read-only live measurements against the `04-01` production baseline (confirming deployed commit, comparing equivalent endpoints/routes/cache states, distinguishing cold-woken vs warm, no load tests or state changes). Phase 4 remains `POST-DEPLOYMENT-VERIFICATION-PENDING` until Stage D passes (or documents a concrete limitation). — **Reversibility:** one-way gate — production release requires explicit owner authorization.

### the agent's Discretion
- Exact script layout under `.planning/phases/04-evidence-driven-optimization/scripts/`, raw evidence file organization under `evidence/`, and selection of focused deterministic fixture payloads covering every D-12 case.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase definition and project constraints
- `.planning/ROADMAP.md` §Phase 4 — OPT-01..04, success criteria, draft plans `04-01` and `04-02`
- `.planning/REQUIREMENTS.md` §Evidence-Driven Optimization (Phase 4) — OPT-01..04 verbatim; v2 deferred `SEC-01..03` and Out of Scope table
- `.planning/PROJECT.md` — authorization gate, $0 budget (`0.1 CPU / 512 MB`), core value, key decisions
- `.planning/STATE.md` — Phase 3 complete (`b80b23b` / `74c2a86`), Phase 4 ready
- `.planning/config.json` — `authorization.merge_to_main: false`, `authorization.production_deploy: false`

### Codebase maps & known concerns
- `.planning/codebase/CONCERNS.md` — per-request KNN/catalog scans, free-tier fragility, `SEC-01..03` boundary
- `.planning/codebase/STACK.md` — pinned `next 16.3.8`, `@opennextjs/cloudflare 1.20.9`, Python `3.11.18`, `numpy <2`
- `.planning/codebase/ARCHITECTURE.md` — 3-state dispatcher, caching inventory, catalog/quiz/reco boundaries

### Target backend & frontend surfaces (read-only audit targets for `04-01`)
- `backend/app/main.py` — lifespan (`ensure_schema`, `gs_service.initialize`), CORS, `/health`
- `backend/app/routers/catalog.py` — `GET /fragrances/catalog` (`lru_cache` + filter/sort), `GET /fragrances/{id}`
- `backend/app/routers/recommendations.py` — `_dispatcher = RecommendationDispatcher()`, `POST /recommendations/guest`
- `backend/app/services/dispatcher.py` — `determine_state`, `_hydrate_knn`, fallback logic, unused module `dispatcher` singleton
- `backend/app/services/embeddings.py` — `GraphSAGEService` (`np.load`, `np.dot`, `argsort`, KNN)
- `backend/app/services/feature_based.py` — `_build_profile` (`catalog_map` construction), `score`
- `backend/app/services/catalog.py` — `get_catalog`, `get_catalog_map`, cache version/lock
- `backend/ml/eval/run_cold_start_eval.py` — intrinsic proxy evaluation script (supplement, not live quality proof)
- `frontend/src/lib/api.ts` — `10_000` ms warm / `80_000` ms cold-start retry-once contract (`4xx` never retried)
- `frontend/src/lib/hooks.ts` — React Query hooks (`useRecommendations`, `useFragranceCatalog`, `useAdaptiveQuizSession`)
- `frontend/package.json` — pinned dependencies (`posthog-js`, `next 16.3.8`, `@opennextjs/cloudflare 1.20.9`, E2E scripts)
- `.github/workflows/ci-cd.yml` — CI wall-clock baseline source and preserved validation/deploy gates

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `backend/app/services/catalog.py` (`get_catalog_map()`): already maintains an in-process catalog map with version/lock; `feature_based.py` currently rebuilds `catalog_map` from `catalog` inside `_build_profile()`.
- `backend/tests/`: existing `pytest` suite (`test_health.py`, `test_database.py`, etc.) provides contract fixtures to extend with permanent golden parity tests.
- `frontend/tests/visual-regression.spec.ts` & `frontend/package.json` (`test:e2e:functional`, `test:e2e:visual`): existing 18-baseline visual + functional Playwright suite for Stage B regression checks.

### Established Patterns
- 3-state recommendation dispatcher (`ANONYMOUS=0`, `COLD=1`, `WARM=2`) with quiz precedence (`quiz_submitted` -> `COLD` even at 3+ ratings) and non-empty popularity fallback.
- Separate runtime (`backend/requirements.txt`) vs dev (`pyproject.toml` `.[dev]`) Python install paths guarded by `check-deps-parity.sh`.
- Gated exact-SHA CI/CD (`ci-cd.yml`): PR validate-only, exact-SHA Render Deploy Hook + `commit.id` poll, backend-before-frontend, never-cancel production group.

### Integration Points
- `backend/app/routers/recommendations.py` instantiates `_dispatcher = RecommendationDispatcher()` separately from `backend/app/services/dispatcher.py` module singleton.
- `frontend/src/lib/api.ts` `BASE_URL` and cold-start interceptor wrap all frontend API calls across `/`, `/catalog`, `/quiz`, and `/recommendations`.
- `.github/workflows/keep-warm.yml` pings production `/health` every 16 min (relevant context when classifying warm vs cold-woken live Render observations).

</code_context>

<specifics>
## Specific Ideas

- Directory path `.planning/phases/04-evidence-driven-optimization/` (`04-BASELINES.md`, `scripts/`, `evidence/`) explicitly requested by owner for Phase 4 artifacts.
- Branch `phase/04-evidence-driven-optimization` off `main` (`b80b23bfa72e2f9c6464924a0ba25993889bb848`) explicitly requested by owner, preserving all pre-existing untracked files (`cf-probe*.mjs`, `cf-verify.ps1`, `.tmp-front-approve.json`, etc.).
- Two-stage gating: `04-01` baseline + candidate ranking -> explicit approval of `04-02` plan -> `04-02` `CODE-COMPLETE` -> explicit release authorization -> Stage D live comparison (`POST-DEPLOYMENT-VERIFICATION-PENDING` until complete).

</specifics>

<deferred>
## Deferred Ideas

- `SEC-01..03` (legacy `/users` auth route retirement, rating-list `max_length` input bounds, `DATABASE_URL` startup log removal, CORS tightening, rate limiting) — strictly deferred to v2 milestone.
- `PROD-01` (device-local collections/wishlist or shareable scent profiles) — deferred to future milestone.
- Recommendation algorithm redesign / ML retraining — out of scope for Phase 4.

</deferred>

---

*Phase: 04-evidence-driven-backend-frontend-optimization*
*Context gathered: 2026-12-15*
