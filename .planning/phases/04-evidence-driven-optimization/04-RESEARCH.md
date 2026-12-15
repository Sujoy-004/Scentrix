# Phase 4: Evidence-driven backend/frontend optimization - Research

**Researched:** 2026-12-15
**Domain:** Performance profiling, deterministic parity testing, bundle/caching optimization (FastAPI + NumPy + Next.js 16.3.8 / OpenNext Cloudflare Workers + GitHub Actions)
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Store Phase 4 artifacts in `.planning/phases/04-evidence-driven-optimization/`:
  - `04-BASELINES.md` — single source of truth for baseline measurements, methodology, environment, commit SHA, and before/after comparisons.
  - `scripts/` — committed, reproducible benchmark scripts (must not become part of `backend` or `frontend` runtime packages).
  - `evidence/` — raw measurement outputs where useful and reasonably sized.
- **D-02:** Backend baseline measures Python import time, application lifespan startup, first-request latency, and subsequent warm-request latency separately, plus process RSS, peak RSS, and `tracemalloc` allocations (explicitly distinguishing Python-tracked allocations from total process RSS).
- **D-03:** Run a single-worker Uvicorn local benchmark under controlled CPU and memory limits approximating Render's `0.1 CPU / 512 MB` envelope. Document exact limits and Windows/container tooling limitations honestly; do not claim exact Render parity.
- **D-04:** Probe live Render and Cloudflare Worker endpoints conservatively (low-frequency, read-only only). Record observed warm and naturally cold-woken responses separately without restarting, redeploying, load-testing, or sending state-changing requests. Separate local, resource-capped, and production numbers in `04-BASELINES.md` with commands, repetitions, median, and p95 where sample sizes permit.
- **D-05:** Frontend baseline captures both build output (Next.js route chunk sizes, `.open-next/worker.js` bundle size, static asset footprint, total build output) and runtime browser metrics (Navigation Timing, LCP, and API request waterfall timings, status codes, and failures on `/`, `/catalog`, `/quiz`, and `/recommendations`) across cold-cache and warm-cache. Record browser version, viewport, cache state, build commit SHA, repetitions, median, and p95. No frontend code edits or optimizations during `04-01`.
- **D-06:** Collect CI duration baselines read-only via `gh` CLI across the last 5–10 completed runs on `main` without triggering new workflows. Record workflow name, run ID, commit SHA, conclusion, start/completion timestamps, execution duration, and queue duration separately; exclude or clearly label cancelled, failed, and rerun attempts and document sample selection.
- **D-07:** `04-01` must output a ranked optimization candidate list grounded in measured evidence, explicitly evaluating both measured hotspots and identified structural candidates (`catalog_map` rebuild in `backend/app/services/feature_based.py`, duplicate `RecommendationDispatcher` instances in `backend/app/services/dispatcher.py` and `backend/app/routers/recommendations.py`, and embedding lookup / KNN ranking / scoring paths). Each candidate documents: (1) observed bottleneck and baseline, (2) estimated impact on latency/memory/CPU/bundle/per-request overhead, (3) expected improvement and measurement method, (4) implementation complexity, regression risk, and trade-offs, and (5) required tests and exact output-parity checks.
- **D-08:** `04-02` proposes only candidates with demonstrated bottlenecks and credible, measurable improvement hypotheses (prefer ~15% gain where applicable, without making 15% a rigid universal cutoff; eliminating demonstrable per-request overhead also qualifies). **Require explicit owner approval of the `04-02` plan before modifying code.** Preserve clean paths; no speculative refactoring or cosmetic optimization. — **Reversibility:** costly if unapproved changes touch hot paths — gated by explicit `04-02` plan approval before editing.
- **D-09:** Passive dependency and bundle trims are permitted in `04-02` only after proving a package is genuinely unused (including indirect imports, dynamic imports, and build tooling) and showing measurable impact (bundle size, build/install time, cold-start, or memory). Treat `posthog-js` as a candidate to verify in production bundle output, not an assumed bottleneck; never remove legacy auth libraries without proof they are completely unused; never modify auth routes, authorization behavior, CORS policies, security logging, or request-input security controls (`SEC-01..03` remain strictly deferred to v2).
- **D-10:** Permitted optimization levers in `04-02` (only when `04-01` proves a bottleneck and the approved plan justifies the change):
  - **Frontend:** targeted dynamic imports, component code-splitting, asset/query tuning, and React Query/prefetch tuning with correct observable behavior.
  - **HTTP caching:** carefully scoped `Cache-Control` headers for public catalog and fragrance-detail responses only, with freshness/invalidation verified; NEVER add shared caching for personalized, user-specific, quiz, or recommendation responses.
  - **CI/build:** Next.js build and pytest execution speedups (caching, eliminating demonstrably redundant work) while preserving every existing CI check, test, security validation, deploy condition, and approval gate.
- **D-11:** Non-negotiable constraints: keep `next` pinned at `16.3.8` and `@opennextjs/cloudflare` pinned at `1.20.9`; preserve `frontend/src/lib/api.ts` 10s warm / 80s cold-start retry-once contract (`4xx` never retried); preserve recommendation semantics, quiz precedence, API contracts, explanations, and existing visual layout/design. — **Reversibility:** one-way / costly — changing OpenNext/Next pins breaks Cloudflare deployment (`Error 1101`) and altering cold-start/recommendation contracts breaks live UX expectations.
- **D-12:** Capture golden fixtures from the unmodified `04-01` baseline using controlled, deterministic fixture data/inputs and commit permanent parity tests under `backend/tests/` (integrated into `pytest` and CI). Coverage must include:
  - **Recommendations:** anonymous/popularity, cold-start GraphSAGE-Jaccard KNN, warm feature-based Jaccard, quiz precedence and quiz-driven paths, fallback behavior (empty/insufficient/all-neutral inputs), seed exclusion, ordering, explanations, and reason labels.
  - **Catalog:** representative filter combinations, sorting fields/directions, combined filter+sort, pagination, result counts, and response metadata.
  Never update golden fixtures merely to make failing tests pass; intentional semantic changes require an explicit `PROJECT.md` decision.
- **D-13:** Zero-tolerance output parity: require exact ordered recommendation IDs (preserving deterministic tie-breaking) and exact API-serialized score values (`pytest.approx` max `1e-9` permitted only for internal numerical comparisons when technically necessary; zero serialized score drift, ranking drift, explanation/reason drift, fallback drift, or seed-exclusion drift). Document any genuinely nondeterministic excluded fields only when they cannot affect behavior.
- **D-14:** Scope-based verification in `04-02`: frontend or API changes affecting rendered data/behavior require `tsc --noEmit`, `eslint`, `test:e2e:functional`, and `test:e2e:visual` (all 18 existing visual baselines; investigate differences rather than casually regenerating snapshots). Pure backend internal optimizations with demonstrably unaffected frontend still require full backend regression + golden parity tests. Note: `backend/ml/eval/run_cold_start_eval.py` uses an intrinsic proxy simulation rather than real user interaction history and cannot independently prove live recommendation quality.
- **D-15:** Work on dedicated branch `phase/04-evidence-driven-optimization` created from current verified `main` HEAD (`b80b23bfa72e2f9c6464924a0ba25993889bb848`), leaving `main` unchanged throughout Phase 4 implementation and validation. Preserve all pre-existing unrelated untracked files (`cf-probe*.mjs`, `cf-verify.ps1`, `.tmp-front-approve.json`, etc.) untouched — never delete, move, stash, or stage them, and never run `git add .` or `git add -A`. Inspect `git status` and `git diff --cached` before every commit.
- **D-16:** Separate implementation completion from production release and post-deployment verification across four stages:
  - **Stage A (`04-01`):** Capture baselines, commit deterministic golden parity tests, record methodology and ranked candidates.
  - **Stage B (`04-02`):** Implement explicitly approved optimizations, complete all applicable local, resource-capped, CI, backend parity, frontend E2E, and visual regression checks with reproducible before/after evidence -> mark `04-02` `CODE-COMPLETE`.
  - **Stage C (Hold point):** Explicit production release authorization gate (`config.json` `authorization` gate). Never push, merge, deploy, or trigger production release to complete Phase 4; preserve GitHub Production environment protections and approval requirements. Owner direct-push capability does not bypass this gate.
  - **Stage D (Post-deployment verification):** After explicit release authorization and deployment, run conservative read-only live measurements against the `04-01` production baseline (confirming deployed commit, comparing equivalent endpoints/routes/cache states, distinguishing cold-woken vs warm, no load tests or state changes). Phase 4 remains `POST-DEPLOYMENT-VERIFICATION-PENDING` until Stage D passes (or documents a concrete limitation). — **Reversibility:** one-way gate — production release requires explicit owner authorization.

### the agent's Discretion
- Exact script layout under `.planning/phases/04-evidence-driven-optimization/scripts/`, raw evidence file organization under `evidence/`, and selection of focused deterministic fixture payloads covering every D-12 case.

### Deferred Ideas (OUT OF SCOPE)
- `SEC-01..03` (legacy `/users` auth route retirement, rating-list `max_length` input bounds, `DATABASE_URL` startup log removal, CORS tightening, rate limiting) — strictly deferred to v2 milestone.
- `PROD-01` (device-local collections/wishlist or shareable scent profiles) — deferred to future milestone.
- Recommendation algorithm redesign / ML retraining — out of scope for Phase 4.

</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OPT-01 | Baseline measurements captured before any optimization: backend cold/warm latency (health, catalog, guest reco), memory footprint, CI duration — numbers recorded in phase artifacts | Stage A (`04-01`) harness design: Python 3.11.18 `uv` isolated venv, import/lifespan/first/warm timing + RSS + `tracemalloc`, Windows Job Object (`512 MB` / `CpuRate` hard cap) Uvicorn runner, Playwright browser timing + OpenNext `.open-next` build audit, `gh run list`/`view` CI extractor, conservative live probe |
| OPT-02 | Each optimization lands only with a measured problem (profile shows it) and a before/after measurement proving improvement without regressing recommendation behavior (existing backend tests + eval expectations still pass) | Structural candidate audit (`feature_based.py` `catalog_map` rebuild + `.lower()` + `PopularityService` sort + import-time catalog load + duplicate dispatcher + `knn_search` argsort), permanent `backend/tests/test_golden_parity.py` + `run_cold_start_eval.py`, gated `04-02` plan approval |
| OPT-03 | Frontend bundle/loading optimizations (if any) are justified by build output or runtime measurement, not speculation; the 80s cold-start retry behavior stays intact unless measured unnecessary | Audited `frontend/.open-next` (`worker.js` 2,278 B vs `server-functions/default/handler.mjs` 3,711,777 B, top client chunks 229 KB/160 KB/119 KB/112 KB), `posthog-js` unused import in `StandardQuiz.tsx:14` (tree-shaken in `.open-next` but present in `package.json`), static `_headers` only covering `/_next/static/*` (58.36 MB public assets unpinned), preserved `api.ts` 10s/80s retry contract |
| OPT-04 | No optimization changes product semantics (3-state dispatcher, quiz precedence, explanations) without an explicit decision recorded in PROJECT.md | Zero-tolerance golden parity suite (`test_golden_parity.py`) verifying exact ordered IDs, exact serialized `match_score`, `reason`, `explanation`, quiz precedence, seed exclusion, and catalog filter/sort/pagination |

</phase_requirements>

## Summary

Phase 4 has a strict two-stage structure: Stage A (`04-01`) measures unmodified baselines, locks down deterministic golden parity tests, and ranks optimization candidates on evidence; Stage B (`04-02`) implements only owner-approved optimizations backed by before/after proof without altering recommendation semantics, pins, security controls, or release gates.

Code inspection of the repository at branch `phase/04-evidence-driven-optimization` (branched off `main` at `b80b23bfa72e2f9c6464924a0ba25993889bb848`) reveals four immediately actionable findings for planning `04-01` and `04-02`:
1. **CI Path Classifier Blocker for `04-01` Artifacts:** `.github/scripts/classify-changes.sh:67-87` fails closed (`blocked_unknown=true`) on any path not matching `docs/*|*.md|*.mdx`, `backend/*|backend|render.yaml`, `frontend/*|frontend`, or `.github/*`. Committing `.planning/phases/04-evidence-driven-optimization/scripts/*.py` or `evidence/*.json` (per D-01) will fail CI unless `04-01` updates `classify-changes.sh` (and `test-classify-changes.sh`) to classify `.planning/*` as non-deploying planning artifacts.
2. **Concrete Backend Hotspots Identified for `04-01` Profiling:** Importing `app.main` synchronously loads and hydrates the 3.43 MB `scentrix_master_cleaned.json` catalog at module import time because `backend/app/routers/recommendations.py:36` instantiates `_dispatcher = RecommendationDispatcher()` at import time (and `backend/app/services/dispatcher.py:216` creates a second unused `dispatcher` singleton). Inside hot paths, `FeatureBasedService._build_profile` (`backend/app/services/feature_based.py:64`) rebuilds a 4,559-entry `catalog_map` dict on every Warm request despite `get_catalog_map()` already existing in `backend/app/services/catalog.py:98-102`; `feature_based.py` also calls `.lower()` on `description` per item per request; `PopularityService.get_top` (`backend/app/services/popularity.py:49-51`) full-sorts 4,559 rows per Anonymous request; `GraphSAGEService.knn_search` (`backend/app/services/embeddings.py:224`) full-sorts 4,559 cosine scores; and `backend/app/routers/catalog.py` emits no `Cache-Control` headers.
3. **Frontend & Bundle Realities:** `frontend/src/app/` has 6 routes: `/`, `/families`, `/families/[family]`, `/fragrances/[id]`, `/quiz`, and `/recommendations` (there is **no** `/catalog` route — D-05's `/catalog` maps to `/families` + `/families/[family]` calling `GET /fragrances/catalog`). In the existing `frontend/.open-next/` build, `posthog-js` (imported unused in `frontend/src/components/StandardQuiz.tsx:14`) is already tree-shaken out of both `assets/_next/static/chunks/*.js` and `server-functions/default/handler.mjs.meta.json`, though it remains in `frontend/package.json` (`npm ci` install footprint). Meanwhile `handler.mjs` is 3,711,777 B, `frontend/public/` holds 4,583 static files totaling 58,360,213 B (including 1,797,188 B `top_hero.mp4`), and `.open-next/assets/_headers` only sets `Cache-Control` for `/_next/static/*`.
4. **Environment & Visual Baseline Realities:** Neither `docker` nor `wsl` is installed on this Windows 11 host, but `uv 0.13.13` with `cpython-3.11.18` is available (to build an isolated Python `3.11.18` venv in `backend/venv/`), and Windows nested Win32 Job Objects (`CreateJobObjectW` + `AssignProcessToJobObject`) were verified working (`True`, `err=0`) to enforce a `512 MB` memory limit + `CpuRate` cap. On the visual test side, `0` `-chromium-linux.png` snapshots are committed in git (`frontend/tests/visual-regression.spec.ts-snapshots/` currently holds 18 gitignored `*-win32.png` files locally, and `ci-cd.yml` runs `test:e2e:functional` on PRs without a `visual-regression` job).

**Primary recommendation:** Plan `04-01` in three sequential/clean tracks: (1) unblock `.planning/*` in `classify-changes.sh` and create an isolated Python `3.11.18` `backend/venv`, (2) commit permanent golden parity tests (`backend/tests/test_golden_parity.py`) captured from unmodified code, and (3) run local, Job-Object-capped, Playwright, OpenNext, `gh` CI, and conservative read-only production baselines into `04-BASELINES.md` + ranked `04-02` candidates; gate all `04-02` code edits behind explicit plan approval.

## Project Constraints (from GEMINI.md)

No `GEMINI.md`, `.agents/GEMINI.md`, or `.claude/CLAUDE.md` file exists in the working directory [VERIFIED: workspace root check]. Project constraints come from `.planning/PROJECT.md`, `.planning/REQUIREMENTS.md`, `.planning/config.json`, and `.planning/phases/04-evidence-driven-optimization/04-CONTEXT.md`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Recommendation 3-state routing & scoring (`Popularity`, `GraphSAGE KNN`, `FeatureBased`) | API / Backend (`backend/app/services/`) | Browser / Client (`app-store.ts` local ratings) | Scoring matrices (`node_embeddings_jaccard.npy`), catalog SSOT (`scentrix_master_cleaned.json`), and deterministic tie-breaking live in FastAPI in-process singletons [VERIFIED: `backend/app/services/dispatcher.py:124-216`]. |
| Catalog filtering, sorting, detail projection, public HTTP caching | API / Backend (`backend/app/routers/catalog.py`) | CDN / Edge (`Cache-Control` headers) | `catalog.py` owns `_query_catalog` (`lru_cache`) and `GET /fragrances/{id}`; `D-10` permits scoped `Cache-Control` only for public catalog/detail responses [VERIFIED: `backend/app/routers/catalog.py:244-335`]. |
| Personalized/Quiz state & DB sessions | Database / Storage (`Neon` prod / `SQLite` local) | API / Backend (`quiz_sessions.py`) | Multi-request quiz sessions persist in SQLAlchemy `quiz_sessions`; personalized/quiz responses must never receive shared `Cache-Control` [VERIFIED: `backend/app/services/quiz_sessions.py:1-16`]. |
| UI rendering, adaptive quiz UX, cold-start retry (`10s`/`80s`), client React Query cache | Browser / Client (`frontend/src/`) | Frontend Server (OpenNext Worker `handler.mjs`) | Next.js 16.3.8 App Router runs on Cloudflare Workers (`worker.js` -> `handler.mjs`) while client components (`'use client'`) call FastAPI directly via `axios` [VERIFIED: `frontend/src/lib/api.ts:12-60`]. |
| Static fragrance photos & media (`4,583` files, `58.36 MB`) | CDN / Static (`ASSETS` binding `.open-next/assets`) | — | Served directly by Cloudflare Workers Assets (`_headers`) without Worker compute or `next/image` [VERIFIED: `frontend/wrangler.jsonc:7-20`]. |

## Standard Stack

Phase 4 adds **no new external runtime packages**; all benchmarking and optimization work uses the repository's pinned dependencies and standard library/OS primitives.

### Core (Existing Pinned Stack — Read-Only Reference)
| Library / Runtime | Version / Pin | Purpose | Why Standard / Pin Constraint |
|-------------------|---------------|---------|-------------------------------|
| Python | `3.11.18` (pin in `render.yaml` & CI) | Backend runtime | Must match Render `PYTHON_VERSION: "3.11.18"` and `.github/workflows/ci-cd.yml` [VERIFIED: `render.yaml:43-44`, `.github/workflows/ci-cd.yml:120`] |
| FastAPI / Uvicorn | `>=0.104.1` / `>=0.24.0` | API server & ASGI runner | Production entrypoint `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT` [VERIFIED: `render.yaml:22`, `backend/requirements.txt:4-5`] |
| NumPy | `>=1.26.4,<2` | Embedding vector math (`[4559, 64] float32`) | Only ML serving dependency in production [VERIFIED: `backend/requirements.txt:14`] |
| Next.js / React | `16.3.8` / `19.3.1` | Frontend framework | **Pinned exact** (`16.4+` breaks OpenNext `loadManifest` / `Error 1101`) [VERIFIED: `frontend/package.json:30-33`, `04-CONTEXT.md` D-11] |
| `@opennextjs/cloudflare` / `wrangler` | `^1.20.9` / `^4.151.3` | Workers adapter & deploy CLI | **Pinned** (`1.20.10+` regression constraint per `STACK.md`) [VERIFIED: `frontend/package.json:37,49`, `04-CONTEXT.md` D-11] |
| `@tanstack/react-query` / `axios` / `zustand` | `^5.35.0` / `^1.15.0` / `^4.4.0` | Client fetching, retry interceptor, local persistence | `api.ts` implements `10_000` ms warm / `80_000` ms cold-start retry-once [VERIFIED: `frontend/src/lib/api.ts:12-60`] |

### Benchmark & Verification Tooling (Zero New Dependencies)
| Tool | Source | Purpose in `04-01` / `04-02` |
|------|--------|-------------------------------|
| `uv 0.13.13` + `cpython-3.11.18` | Already installed on host | Create isolated `backend/venv` (already gitignored in `.gitignore:14`) with `pip install -r requirements.txt` and `pip install -e ".[dev]"` |
| Python stdlib `time.perf_counter`, `tracemalloc`, `cProfile`, `ctypes` | Python 3.11.18 stdlib | Measure import time, lifespan startup, request latency, Python heap allocations, and Win32 Job Object CPU/RAM caps + process RSS (`GetProcessMemoryInfo`) without adding `psutil` to `requirements.txt` |
| `@playwright/test` (`1.58.2`) | `frontend/node_modules` | Browser Navigation Timing, LCP (`PerformanceObserver`), API waterfall timing (`page.on('response')`), functional & visual regression |
| `gh 2.106.1` | Host PATH (authenticated) | Read-only CI run/job duration extraction (`gh run list` / `gh run view --json`) |

**Installation (Stage A environment setup only — no `requirements.txt` or `package.json` edits):**
```powershell
uv venv --python 3.11.18 backend/venv
backend/venv/Scripts/python.exe -m pip install -r backend/requirements.txt
backend/venv/Scripts/python.exe -m pip install -e "backend[dev]"
```

## Package Legitimacy Audit

> **Not applicable (no new packages installed):** Phase 4 installs zero new external packages. All recommended tools use stdlib (`tracemalloc`, `ctypes`, `cProfile`), host CLIs (`uv`, `gh`), or already-pinned repo dependencies. Legacy auth packages (`python-jose[cryptography]`, `passlib==1.7.4`, `bcrypt==4.0.1`) remain actively imported by `backend/app/auth/auth.py` and `backend/app/auth/dependencies.py` and are protected from removal by D-09 (`SEC-01` is deferred to v2).

## Architecture Patterns

### System Architecture & Measurement Boundaries

```mermaid
flowchart LR
  subgraph Client["Browser (Playwright / Prod)"]
    R["Routes: /, /families, /families/amber, /quiz, /recommendations, /fragrances/id"]
    API["api.ts (10s warm / 80s cold retry-once; 4xx never)"]
  end

  subgraph Edge["Cloudflare Workers (OpenNext 1.20.9)"]
    W["worker.js -> handler.mjs (3.71 MB)"]
    AST["ASSETS binding (4,583 static files / 58.36 MB)"]
  end

  subgraph Backend["FastAPI on Render Free (0.1 CPU / 512 MB) or Local Win32 Job Cap"]
    IMP["Module import: routers + _dispatcher + catalog JSON (3.43 MB)"]
    LIFE["Lifespan: ensure_schema() + gs_service.initialize() (.npy 1.17 MB)"]
    CAT["/fragrances/catalog (lru_cache=32) & /{id} (get_catalog_map)"]
    REC["/recommendations/guest -> RecommendationDispatcher (0=Pop, 1=KNN, 2=Warm)"]
    QUIZ["/fragrances/quiz/session/* -> SQLAlchemy"]
  end

  R --> Edge
  R --> API --> Backend
  IMP --> LIFE --> CAT
  LIFE --> REC
  LIFE --> QUIZ
```

### Critical Stage A (`04-01`) Findings & Concrete Implementation Mechanics

#### 1. CI Path Classifier Blocker (`classify-changes.sh`)
- **Finding:** `.github/scripts/classify-changes.sh:67-87` only permits `docs/*|*.md|*.mdx`, `backend/*|backend|render.yaml`, `frontend/*|frontend`, `.github/workflows/*|.github/scripts/*|.gitignore` (plus retired Dockerfile paths). Any file not matching those globs hits `*) blocked_unknown=true` [VERIFIED: `.github/scripts/classify-changes.sh:81-87`].
- **Impact:** D-01 requires committing `.planning/phases/04-evidence-driven-optimization/scripts/` and `evidence/` artifacts. Non-Markdown files under `.planning/` will cause CI `changes` (`Guard against unknown paths`) to fail closed!
- **Action for `04-01` Plan:** First task in `04-01` must add `.planning/*` to the docs/planning no-op branch in `.github/scripts/classify-changes.sh` (setting neither `backend_*` nor `frontend_*` nor `blocked_unknown`) and add corresponding regression cases to `.github/scripts/test-classify-changes.sh` (running `bash .github/scripts/test-classify-changes.sh` to verify). Note that modifying `.github/scripts/*` triggers `backend_validate=true` and `frontend_validate=true` with `deploy=false` [VERIFIED: `.github/scripts/classify-changes.sh:77-80`].

#### 2. Backend Baseline Harness Mechanics (D-02, D-03)
- **Python 3.11.18 Parity:** Host default `python` is `3.13.18` and `py -3.11` (`3.11.9`) lacks project packages, while `uv` has `cpython-3.11.18-windows-x86_64-none` installed [VERIFIED: local command checks]. Creating `backend/venv` with `uv venv --python 3.11.18` isolates Phase 4 benchmarks on the exact Python patch version (`3.11.18`) pinned in `render.yaml:44` and `.github/workflows/ci-cd.yml:120`.
- **Import vs Lifespan Separation (D-02):** Because `backend/app/routers/recommendations.py:36` executes `_dispatcher = RecommendationDispatcher()` at module top level and `RecommendationDispatcher.__init__` calls `get_catalog()` (`backend/app/services/dispatcher.py:146`), measuring `import app.main` separately from `async with app.router.lifespan_context(app):` (or `TestClient(app)` entry) is essential to prove how much startup cost happens during import (`scentrix_master_cleaned.json` load + hydration) vs lifespan (`ensure_schema()` + `gs_service.initialize()`).
- **RSS vs `tracemalloc` Separation (D-02):** Measure Python heap allocations with `tracemalloc.start()` / `tracemalloc.get_traced_memory()` (`current`, `peak`) inside the Python process, and measure OS process `WorkingSet64` (RSS) and `PeakWorkingSet64` (peak RSS) via Win32 `GetProcessMemoryInfo` (`psapi.dll`) or external `Get-Process` polling, explicitly labeling both in `04-BASELINES.md` (total RSS includes Python interpreter, C extensions, NumPy BLAS/shared libs, SQLite, and `float32` mmap/array buffers that `tracemalloc` may under-report or count differently).
- **Windows Resource-Capped Uvicorn Envelope (D-03):** Neither `docker` nor `wsl` is installed on this host [VERIFIED: local shell checks]. However, nested Win32 Job Objects (`kernel32.CreateJobObjectW` + `AssignProcessToJobObject`) succeed in this shell (`job: True`, `assign: True`, `err: 0`) on Windows 11 (`10.0.22621`, 12th Gen Intel i7-1255U, 10 cores / 12 logical CPUs, ~16 GB RAM). The `04-01` capped runner can:
  - Set `JOBOBJECT_EXTENDED_LIMIT_INFORMATION` with `JOB_OBJECT_LIMIT_JOB_MEMORY` = `512 * 1024 * 1024` bytes (512 MB).
  - Set `JOBOBJECT_CPU_RATE_CONTROL_INFORMATION` with `JOB_OBJECT_CPU_RATE_CONTROL_ENABLE | JOB_OBJECT_CPU_RATE_CONTROL_HARD_CAP` and `CpuRate = 100` (1.00% of system-wide 12 logical CPUs ≈ `0.12` logical CPU, the closest integer percentage to `0.1` vCPU — or `CpuRate = 83` ≈ `0.10` logical CPU if accepted without rounding down to 0, verified at runtime!) plus `SetProcessAffinityMask(..., 0x1)` to restrict to 1 logical processor.
  - Document clearly in `04-BASELINES.md`: Windows Job Object CPU hard-cap on an i7-1255U with local SQLite (`E2E_DATABASE_URL` / temp SQLite) approximates Render's `0.1 vCPU / 512 MB` Linux cgroup + Neon Frankfurt network RTT, and is **not** exact Render parity.

#### 3. Structural Backend Optimization Candidates to Evaluate in `04-01` (D-07)
From direct source reading of every target backend file:

| Candidate | Exact File & Lines | Observed Mechanism | Hypothesis & Parity Risk |
|-----------|--------------------|--------------------|--------------------------|
| **C1: Warm `catalog_map` rebuild** | `backend/app/services/feature_based.py:64` | `catalog_map = {str(item["id"]): item for item in catalog}` rebuilds a 4,559-entry dict on **every** Warm (`state == 2`) recommendation request, even though `backend/app/services/catalog.py:98-102` already maintains `_catalog_map_cache` via `get_catalog_map()`. | Pass/use `get_catalog_map()` when `catalog is get_catalog()` (or accept optional `catalog_map` from `RecommendationDispatcher.dispatch()`, which already resolves `catalog_map` at `dispatcher.py:156-158`!). Zero semantic drift if `catalog` identity/version matches. |
| **C2: Duplicate `RecommendationDispatcher` + import-time catalog load** | `backend/app/services/dispatcher.py:146,216` & `backend/app/routers/recommendations.py:36` | Both modules instantiate `RecommendationDispatcher()` at import time; `__init__` calls `get_catalog()`, forcing synchronous JSON parsing of `scentrix_master_cleaned.json` (3,430,326 B) during `import app.main` rather than in lifespan/lazy init. Module-level `dispatcher` in `dispatcher.py:216` is unused by `recommendations.py`. | Eliminates duplicate `FeatureBasedService`/`PopularityService` instances and defers/consolidates catalog load into lifespan (`gs_service.initialize()` + `get_catalog()`), improving import-time determinism and isolating startup profiling. Check whether any external test imports `dispatcher` from `app.services.dispatcher` (keep alias or lazy property if needed). |
| **C3: Repeated `.lower()` & `_as_list()` scans in `FeatureBasedService` and `catalog.py`** | `backend/app/services/feature_based.py:114,180,232` & `backend/app/routers/catalog.py:192-195,213-217` | `feature_based.py` calls `item.get("description", "").lower()` up to 5,559 times per Warm request (`_build_profile`, `_get_candidates`, `_score_and_select`). On `@lru_cache(maxsize=32)` misses, `catalog.py:_filter_rows` calls `_as_list()` 4x per row (18,236 calls) and `.lower()` across all 4,559 rows. | Precompute `_description_lower` (and normalized list fields) once in `catalog.py:_hydrate()`. Must preserve exact edge-case behavior when `description` is `None` or non-string, and when tests pass synthetic unhydrated `catalog` dicts directly to `FeatureBasedService.score()` or `_filter_rows()`. |
| **C4: `PopularityService.get_top` full 4,559-item sort** | `backend/app/services/popularity.py:49-51` & `backend/app/services/feature_based.py:371-373` | Every Anonymous (`state == 0`) or fallback request runs `sorted(catalog, key=lambda x: x.get("rating_count", 0), reverse=True)[:count]` over all 4,559 items. | When serving the cached default catalog (`get_catalog_version()`), pre-sorted catalog order (or cached top-N list) makes Anonymous recommendations O(1). Must preserve exact Python Timsort stability for equal `rating_count` ties! |
| **C5: `GraphSAGEService.knn_search` full `np.argsort`** | `backend/app/services/embeddings.py:222-235` | `np.dot(self._embeddings, centroid)` + full `np.argsort(similarities)[::-1]` sorts all 4,559 floats to take `top_k=200`. Also `_hydrate_knn` (`dispatcher.py:87-105`) builds `set(cat.get("accords", []))` / `set(cat.get("top_notes", []))` in a loop. | Evaluate in `04-01` whether `np.dot` + `argsort` is a meaningful fraction of cold-start latency vs `_hydrate_knn` + FastAPI serialization. If `argpartition` is evaluated, tie-breaking on identical float32 dot products MUST match `np.argsort(similarities)[::-1]` exactly! |
| **C6: Public Catalog HTTP `Cache-Control` headers** | `backend/app/routers/catalog.py:277-335` | Currently `GET /fragrances/catalog` and `GET /fragrances/{fragrance_id}` emit no `Cache-Control` header (`ARCHITECTURE.md` §6 verified). | Per D-10, scoped `Cache-Control` (e.g., `public, max-age=...`) on public catalog and detail responses only can reduce repeat browser/edge fetches; NEVER apply to `/recommendations/*` or `/fragrances/quiz/*`. |

#### 4. Frontend Baseline & Candidate Surfaces (D-05, D-09, D-10)
- **Route Mapping Clarification (Critical for `04-01`):** `frontend/src/app/` contains 6 routes: `/`, `/families`, `/families/[family]`, `/fragrances/[id]`, `/quiz`, and `/recommendations` [VERIFIED: directory listing of `frontend/src/app`]. There is **no** `/catalog` route; catalog browsing lives at `/families` and `/families/[family]` (e.g., `/families/amber`, which calls `GET /fragrances/catalog?limit=200&offset=0&family=amber`). Measure both `/families` and `/families/amber` under the D-05 catalog slot.
- **Existing `.open-next` Build Snapshot (Verify Clean in `04-01`):**
  - `.open-next/worker.js` is `2,278 B` (entry wrapper), while `.open-next/server-functions/default/handler.mjs` is **`3,711,777 B` (~3.54 MB)** with `handler.mjs.meta.json` (`338,235 B` esbuild metafile — directly inspectable to rank server-bundle contributors).
  - Top client JS/CSS chunks in `.open-next/assets/_next/static/chunks/`: `229,156 B` (contains Framer Motion), `160,161 B`, `119,486 B` (contains Framer Motion), `112,594 B`, `100,473 B` (CSS), `60,821 B` (contains `axios`).
  - `posthog-js`: `frontend/src/components/StandardQuiz.tsx:14` has an unused `import posthog from 'posthog-js';`; `PostHogPageView.tsx` is unimported (`layout.tsx:11,53-55` commented out); `Providers.tsx:5-8` has `posthog-js` commented out. Searching the existing `.open-next` client chunks and `handler.mjs.meta.json` found **0** `posthog` matches (Turbopack/esbuild already tree-shook it), though `posthog-js` (`^1.372.1`) still adds `npm ci` install time and `node_modules` weight. `04-01` must confirm this on a clean `npm run build && npx opennextjs-cloudflare build` and measure `npm ci` impact before deciding under D-09.
  - Static assets (`frontend/public/`): `4,583` files totaling **`58,360,213 B` (~55.7 MB)**, including `/assets/top_hero.mp4` (`1,797,188 B`) rendered eagerly on `/` via `VideoScrubber` (`frontend/src/app/page.tsx:13-16`) and 4,559 fragrance `.webp` files. `.open-next/assets/_headers` currently sets `Cache-Control: public,max-age=31536000,immutable` **only** on `/_next/static/*`.
  - Image loading: `FragranceCard.tsx:79-83` omits `loading="lazy"` on `<img>` (unlike `FragranceFamilies.tsx:78` and `families/page.tsx:83`), and `/families/[family]/page.tsx:29` requests `limit=200` on initial load — check whether LCP / network waterfall in `04-01` proves an actual bottleneck before tuning.
- **Playwright Browser Baseline Script (D-05):** Use Playwright Chromium (`1.58.2`) against `opennextjs-cloudflare preview` / `next start` (or local `next start` + local Python `3.11.18` Uvicorn on `:8000` / `:8001` — keep `next start` vs `wrangler` preview clearly labeled in `04-BASELINES.md`) to record `performance.getEntriesByType('navigation')[0]`, LCP via `PerformanceObserver({ type: 'largest-contentful-paint', buffered: true })`, and `page.on('response')` API timings across cold-cache (fresh browser context) and warm-cache (repeat load in same context) across desktop (`1280x720`) and mobile (`375x812`).

#### 5. CI Duration Baseline Mechanics (D-06)
- `gh` CLI (`2.106.1`) is authenticated (`Sujoy-004`).
- Inspecting the latest runs on `main` shows a mix of run types: docs-only runs (`49452284149`, `49447989791`, `49367072493`, `49349361781`, ~21s–2m19s where `changes` skips `backend`/`frontend`), validate-only code runs (`49451791200`, ~2m04s where `backend`=39s and `frontend`=89s, deploys skipped), full deploy runs (`49231938711`, ~29m07s including Render deploy), plus cancelled/failed runs (`49361926739`, `49254048299`, `49150536054`, `49136548148`, `49131823935`).
- In `04-01`, collect the last 10 `main` runs via `gh run list` + `gh run view --json`, explicitly recording `createdAt`, `startedAt` (if present) / first-job `startedAt` (for queue vs execution split), `updatedAt`, per-job durations, and grouping/filtering by run class (docs-only vs validate-only vs full-deploy; excluding/labeling cancelled/failed). Also document recent PR validation runs (e.g., `49258173331`, where `e2e` ran `77s` Playwright Chromium install + `109s` test execution) separately as supplemental context since `e2e` runs only on `pull_request` [VERIFIED: `.github/workflows/ci-cd.yml:194`].

#### 6. Live Production Probe Discipline (D-04)
- Live endpoints (`https://scentrix-api.onrender.com` and `https://scentrix.iamsujoy004.workers.dev`) are monitored by `.github/workflows/keep-warm.yml` (`*/16 * * * *` vs Render's 15-min idle sleep).
- `04-01` probes MUST be **low-frequency, read-only only** (e.g., `GET /health`, `GET /fragrances/catalog?limit=20&offset=0`, `GET /fragrances/<known_id>`, and single-session Playwright/HTTP reads on public routes — wait: do NOT call `/fragrances/quiz/session/start` if it writes `QuizSession` rows to Neon DB unless strictly needed/cleaned up, or document that `POST /recommendations/guest` is stateless read-only while `POST /quiz/session/start` writes DB state! Wait: D-04 explicitly forbids "sending state-changing requests" — so live production probes in `04-01` MUST stick to `GET /health`, `GET /fragrances/catalog`, `GET /fragrances/{id}`, `POST /recommendations/guest` (stateless, no DB write), and frontend `GET` page loads `/`, `/families`, `/families/amber`, `/recommendations`, `/fragrances/{id}`! Do NOT hit `/quiz/session/start` or `/answer` in production probes because `quiz_sessions.py` writes rows to Neon Postgres!).
- Classify cold-woken vs warm responses by inspecting response latency (`>5s` / first probe after sleep window vs subsequent `<1s` warm probes) and Render/CF response headers without restarting or redeploying.

### Anti-Patterns to Avoid
- **Editing source code during `04-01`:** Zero edits to `backend/app/`, `frontend/src/`, or `backend/requirements.txt` / `frontend/package.json` during Stage A.
- **Hitting state-changing endpoints on live prod:** `POST /fragrances/quiz/session/start` writes a row to Neon Postgres (`quiz_sessions.py:54-65`); omit quiz session creation from live prod probes per D-04.
- **Blindly changing `np.argsort` or `sorted` tie-breaking:** Python `list.sort()`/`sorted()` is stable (Timsort), whereas `np.argpartition` is unstable and `np.argsort` default `quicksort` is not stable — any optimization must prove exact ordered ID parity (`D-13`).
- **Touching `SEC-01..03` or `api.ts` retry contract:** Legacy `/users` routes, `JWT` deps, CORS, `DATABASE_URL` logging, and `api.ts` `10s / 80s` retry-once (`4xx` never) are out of scope / locked (`D-09`, `D-11`).
- **Staging unrelated untracked root files:** Never run `git add .` or `git add -A` (`D-15`); leave `cf-probe*.mjs`, `cf-verify.ps1`, `.tmp-front-approve.json`, etc. untouched.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Python allocation profiling | Custom `sys.settrace` or `gc.get_objects` size walker | Stdlib `tracemalloc` + Win32 `GetProcessMemoryInfo` | Accurate peak Python heap vs OS Working Set RSS separation (`D-02`) |
| CPU/RAM capping without Docker | Busy-loop throttling or unverified wall-clock heuristics | Win32 Job Object (`CreateJobObjectW`, `JOB_OBJECT_LIMIT_JOB_MEMORY`, `JOB_OBJECT_CPU_RATE_CONTROL_HARD_CAP`) via Python `ctypes` | Enforced by Windows kernel scheduler on child `uvicorn` process and verified functional in this host environment |
| Browser LCP & waterfall timing | `curl`-only timing or synthetic `setTimeout` checks | Playwright `PerformanceObserver` (`largest-contentful-paint`) + `performance.getEntriesByType('navigation')` + `page.on('response')` | Captures real hydration, chunk execution, image/video fetches, and API waterfalls (`D-05`) |
| CI duration scraping | Manual dashboard copy-paste | `gh run list` + `gh run view --json jobs` | Reproducible JSON timestamps for queue vs execution duration (`D-06`) |

## Common Pitfalls

### Pitfall 1: `.planning/` Scripts/Evidence Blocked by CI Classifier
**What goes wrong:** Committing `04-01` scripts or raw JSON evidence under `.planning/phases/04-evidence-driven-optimization/{scripts,evidence}/` fails the `changes` job in `.github/workflows/ci-cd.yml` with `blocked_unknown=true`.
**Why it happens:** `.github/scripts/classify-changes.sh:67-87` classifies `*.md`/`*.mdx` as docs-only, but any `.py`, `.mjs`, `.ps1`, or `.json` file under `.planning/` falls through to `*) blocked_unknown=true`.
**How to avoid:** Update `.github/scripts/classify-changes.sh` and `.github/scripts/test-classify-changes.sh` as the first step of `04-01` so `.planning/*` is classified cleanly with `blocked_unknown=false`.

### Pitfall 2: Testing on Host Python 3.13 Instead of Pinned 3.11.18
**What goes wrong:** Running benchmarks or pytest on the host's default `python` (`3.13.18`) produces import timings, bytecode, and memory numbers that don't match Render (`3.11.18`) or CI (`3.11.18`).
**Why it happens:** `PATH` resolves `python` to `3.13.18`, while `py -3.11` (`3.11.9`) has no packages installed.
**How to avoid:** Create `backend/venv` using `uv venv --python 3.11.18 backend/venv` and run all `04-01` and `04-02` backend benchmarks and `pytest` inside `backend/venv`.

### Pitfall 3: `pytest` Default `addopts` Coverage Overhead Skewing CI Comparison
**What goes wrong:** Running bare `pytest` uses `backend/pyproject.toml:103` (`addopts = "--cov=app --cov-report=html --cov-report=term-missing"`), adding coverage instrumentation time and mutating `.coverage`/`htmlcov/`, whereas CI runs `python -m pytest tests -q --no-cov`.
**Why it happens:** `pyproject.toml` sets `--cov` in `addopts`.
**How to avoid:** Pass `--no-cov` during fast benchmark/parity runs (matching CI), and pass explicit `DATABASE_URL=sqlite:///...` pointing to a temp DB so `backend/scentrix.db` is untouched.

### Pitfall 4: Visual Regression Linux vs Win32 Snapshot Confusion
**What goes wrong:** Planning `04-02` expects `ci-cd.yml` to run visual regression or tries to commit `*-win32.png` snapshots.
**Why it happens:** `frontend/tests/visual-regression.spec.ts` checks 18 baselines, but `.gitignore:36` ignores `*-win32.png`, `0` `*-linux.png` files are currently tracked in git, and `.github/workflows/ci-cd.yml` has no `visual-regression` job (manual `.github/workflows/visual-snapshots.yml` generates Linux baselines).
**How to avoid:** On Windows in `04-02`, run `npm run test:e2e:visual` against the 18 existing `*-win32.png` snapshots on disk (investigating any diff rather than regenerating), and run `npm run test:e2e:functional` for full functional coverage.

### Pitfall 5: `posthog-js` Assumed Present in Client Bundle Without Checking Clean Build
**What goes wrong:** Planning a major bundle-size win around removing `posthog-js` when Turbopack/esbuild already tree-shook the unused import in `StandardQuiz.tsx:14`.
**Why it happens:** Searching `.open-next/assets/_next/static/chunks/*.js` and `.open-next/server-functions/default/handler.mjs.meta.json` in the current build found 0 `posthog` matches.
**How to avoid:** In `04-01`, verify bundle contents on a clean `npm run build && npx opennextjs-cloudflare build` AND measure `npm ci` / `node_modules` size separately before deciding whether removing `posthog-js` meets the D-09 bar.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python `3.11.18` (`uv` toolchain) | Render/CI-matched backend benchmarks & `pytest` | ✓ (venv needs creation) | `3.11.18` (`uv 0.13.13`) | Host `3.13.18` (not recommended for parity) |
| Host Python (`pytest`, `uvicorn`, `fastapi`, `numpy`, `psutil`) | Reference only | ✓ | `3.13.18` (`pytest 9.2.0`, `uvicorn 0.56.0`) | Use `backend/venv` on `3.11.18` instead |
| Node.js / npm | Frontend build & Playwright | ✓ | `v26.14.0` / `11.21.3` (CI uses Node `22`) | — |
| `@opennextjs/cloudflare` / `wrangler` | Workers build & local preview | ✓ | `1.20.9` / `4.151.3` | — |
| Playwright Chromium | Browser baselines, functional & visual E2E | ✓ | `1.58.2` | — |
| `gh` CLI | Read-only CI duration baselines (`D-06`) | ✓ (authenticated `Sujoy-004`) | `2.106.1` | — |
| Win32 Job Objects (`CreateJobObjectW`) | Resource-capped local backend (`0.1 CPU / 512 MB` approx.) | ✓ (tested `True, err=0`) | Windows 11 (`10.0.22621`) | — |
| Docker / WSL2 | Linux container cgroup parity | ✗ | — | Win32 Job Object cap + documented non-parity (`D-03`) |

**Missing dependencies with fallback:**
- Docker and WSL2 are absent; use Win32 Job Objects (`512 MB` memory limit + `CpuRate` hard cap + single-core affinity) as the documented Windows approximation per D-03.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Backend Framework | `pytest >= 7.4.3` + `pytest-asyncio` + `httpx2` (`TestClient`) [VERIFIED: `backend/pyproject.toml:36-41`] |
| Backend Config file | `backend/pyproject.toml` (`testpaths = ["tests"]`, `addopts = "--cov=app --cov-report=html --cov-report=term-missing"`) [VERIFIED: `backend/pyproject.toml:100-103`] |
| Backend Quick/CI run | `cd backend && venv\Scripts\python.exe -m pytest tests -q --no-cov` (with temp `DATABASE_URL`) |
| Backend Full check | `ruff check app` + `mypy app` (advisory) + `pytest tests -q --no-cov` + `bash ../.github/scripts/check-deps-parity.sh` |
| ML Eval Script (supplemental) | `backend/ml/eval/run_cold_start_eval.py` (intrinsic content-oracle proxy only per `D-14`) |
| Frontend E2E Framework | `@playwright/test` (`1.58.2`) + `msw` (`^2.12.14`) [VERIFIED: `frontend/package.json:38,45`] |
| Frontend Config file | `frontend/playwright.config.ts` (serial `workers: 1`, `retries: 0`, starts Next `:3000` + isolated Uvicorn `:8001`) [VERIFIED: `frontend/playwright.config.ts:24-74`] |
| Frontend Functional / Visual | `npm run type-check`, `npx eslint .`, `npm run test:e2e:functional`, `npm run test:e2e:visual` |
| Classifier Regression | `bash .github/scripts/test-classify-changes.sh` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| OPT-01 | Reproducible local, capped, browser, CI, and live baseline capture | benchmark / script | `.planning/phases/04-evidence-driven-optimization/scripts/` runners | ❌ Wave 0 (`04-01`) |
| OPT-01 | `.planning/` script/evidence files pass Layer 1 CI path classification | shell unit | `bash .github/scripts/test-classify-changes.sh` | ✅ (extend in Wave 0) |
| OPT-02 | Golden parity for recommendations (State 0/1/2, quiz precedence, fallbacks, seed exclusion, exact IDs/scores/explanations) & catalog (filters, sorts, pagination) | deterministic unit/integration | `cd backend && venv\Scripts\python.exe -m pytest tests/test_golden_parity.py -q --no-cov` | ❌ Wave 0 (`04-01`) |
| OPT-02 | Existing backend contract & semantic ML tests remain green | unit/integration | `cd backend && venv\Scripts\python.exe -m pytest tests -q --no-cov` | ✅ (`backend/tests/*.py`) |
| OPT-03 | Frontend typecheck, lint, OpenNext build (`no localhost:8000` check), cold-start retry contract, E2E + 18 visual baselines | build + E2E + visual | `cd frontend && npm run type-check && npx eslint . && npm run build && npx opennextjs-cloudflare build && npm run test:e2e:functional && npm run test:e2e:visual` | ✅ (`frontend/tests/*.spec.ts`) |
| OPT-04 | 3-state dispatcher, quiz precedence, and explanations unregressed without `PROJECT.md` decision | golden parity + semantic tests | `pytest tests/test_golden_parity.py tests/test_semantic_recommendations.py tests/test_dispatcher.py -q --no-cov` | ✅ + Wave 0 `test_golden_parity.py` |

### Sampling Rate
- **Per task commit (`04-01` / `04-02`):** `bash .github/scripts/test-classify-changes.sh` (if `.github/` touched) + `pytest tests/test_golden_parity.py -q --no-cov`
- **Per wave merge (`04-02`):** Full `pytest tests -q --no-cov`, `ruff check app`, `check-deps-parity.sh`, plus `tsc --noEmit`, `npx eslint .`, `opennextjs-cloudflare build`, `test:e2e:functional`, and `test:e2e:visual` whenever frontend/API behavior or rendered payloads are touched (`D-14`).
- **Phase gate:** `04-01` baselines & golden parity suite committed before `04-02` approval; `04-02` marked `CODE-COMPLETE` only after all local/capped before/after proofs pass; Stage C hold gate blocks merge/deploy until explicit owner authorization; Stage D completes live comparison after authorized deploy.

### Wave 0 Gaps (Required in `04-01` Plan)
- [ ] Update `.github/scripts/classify-changes.sh` + `.github/scripts/test-classify-changes.sh` so `.planning/*` scripts and evidence pass CI `changes` (`blocked_unknown=false`).
- [ ] Provision isolated Python `3.11.18` `backend/venv` via `uv` matching Render & CI.
- [ ] Capture unmodified golden fixtures and commit `backend/tests/test_golden_parity.py` covering every D-12/D-13 requirement (anonymous, cold GraphSAGE KNN, warm feature-based Jaccard, quiz precedence at 3+ ratings, empty/all-neutral/unknown-ID fallbacks, seed exclusion, exact ordered IDs, exact serialized `match_score`, `reason`, `explanation`, and catalog filter/sort/combined/pagination/metadata).
- [ ] Build reproducible benchmark scripts under `.planning/phases/04-evidence-driven-optimization/scripts/` and record `04-BASELINES.md` + `evidence/`.

## Security Domain

`security_enforcement` is enabled (`security_asvs_level: 1`). Phase 4 is strictly constrained by `D-09` and `D-10` not to modify auth routes, authorization behavior, CORS policies, security logging, or request-input validation (`SEC-01..03` deferred to v2).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (untouched per `D-09`) | Preserve existing legacy `/users` & JWT boundary untouched (`SEC-01` deferred) |
| V3 Session Management | no (untouched per `D-09`) | Preserve `quiz_sessions.py` 30-min TTL & ownership checks untouched |
| V4 Access Control | yes (caching boundary) | `D-10`: `Cache-Control` ONLY on public catalog/detail GETs; NEVER cache `/recommendations/*` or `/fragrances/quiz/*` |
| V5 Input Validation | no (untouched per `D-09`) | Preserve existing Pydantic/Query validators (`SEC-02` deferred) |
| V6 Cryptography | no | N/A |

### Known Threat Patterns for Caching / Optimization Scope

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-user cache poisoning / leak via shared CDN `Cache-Control` | Information Disclosure | Apply `Cache-Control` strictly to public `GET /fragrances/catalog` and `GET /fragrances/{id}` (`D-10`); never set `public` caching on `POST /recommendations/guest`, `GET /recommendations/personalized`, or `/fragrances/quiz/*`. |
| Unbounded in-memory cache growth from query parameters | Denial of Service | Keep `@lru_cache(maxsize=32)` bounded on `_query_catalog` (`catalog.py:244`); never replace with an unbounded dict cache. |
| Secret exposure in committed baseline artifacts | Information Disclosure | Benchmark scripts and `04-BASELINES.md` must never record `DATABASE_URL` credentials, Render/Cloudflare API tokens, or raw `.env` contents (`D-15`). |

## Sources

### Primary (HIGH confidence — Direct Repository & Environment Verification)
- `backend/app/main.py`, `backend/app/routers/{catalog,recommendations,quiz,users}.py`, `backend/app/services/{catalog,dispatcher,embeddings,feature_based,popularity,quiz_sessions}.py`, `backend/app/{config,database}.py`, `backend/app/schemas/schemas.py` — direct code inspection.
- `backend/tests/*.py`, `backend/pyproject.toml`, `backend/requirements.txt`, `backend/app/data/metadata.json` — direct test/manifest inspection.
- `frontend/package.json`, `frontend/next.config.ts`, `frontend/open-next.config.ts`, `frontend/wrangler.jsonc`, `frontend/playwright.config.ts`, `frontend/src/{lib/api.ts,lib/hooks.ts,stores/app-store.ts}`, `frontend/src/app/**`, `frontend/src/components/**`, `frontend/tests/**` — direct code and `.open-next`/`.next` artifact inspection.
- `.github/workflows/{ci-cd.yml,keep-warm.yml,visual-snapshots.yml}`, `.github/scripts/{classify-changes.sh,check-deps-parity.sh,test-classify-changes.sh}`, `render.yaml`, `.gitignore` — direct CI/CD & deploy config inspection.
- Host environment probes: `uv 0.13.13`, `cpython-3.11.18`, `node v26.14.0`, `npm 11.21.3`, `Playwright 1.58.2`, `wrangler 4.151.3`, `gh 2.106.1`, Win32 Job Object (`CreateJobObjectW` + `AssignProcessToJobObject`), Windows 11 (`10.0.22621`).

## Metadata

**Confidence breakdown:**
- Standard stack & constraints: HIGH — directly verified against manifests, `render.yaml`, and `04-CONTEXT.md`.
- Architecture & bottleneck candidates: HIGH — directly read every target file and inspected `.open-next` build output on disk.
- CI & environment tooling: HIGH — `gh` CLI, `uv`, Playwright, and Win32 Job Objects directly verified in this session.

**Research date:** 2026-12-15
**Valid until:** 2027-01-14 (30 days — pinned stack and branch target `phase/04-evidence-driven-optimization`)
