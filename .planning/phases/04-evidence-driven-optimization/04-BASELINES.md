# Phase 4 Baselines — Evidence-Driven Optimization (Stage A / 04-01)

Generated from repeatable harnesses committed alongside this file. No production
code in `backend/app/` or `frontend/src/` was changed during Stage A (verified:
`git diff -- backend/app frontend/src` is empty). All numbers below are
**baselines to optimize against**, not claims of production parity.

## Methodology and environment

| Item | Value |
|---|---|
| Commit measured | `270cb6db` docs(04): plan evidence-driven optimization (branch `phase/04-evidence-driven-optimization`) |
| Date (UTC) | 2026-12-15 |
| Python | 3.11.18 (venv `backend/venv`, uv-provisioned) |
| OS / host | Windows 11 build 22621 (22H2), Intel i7-1255U, 12 logical CPUs |
| Node | v26.14.0, npm 11.21.3 |
| Backend DB (local) | isolated workspace SQLite (not Neon) |
| Prod API | https://scentrix-api.onrender.com (Render, 0.1 vCPU / 512 MB + Neon Frankfurt) |
| Prod frontend | https://scentrix.iamsujoy004.workers.dev (Cloudflare Workers) |

Harnesses (in `scripts/` of this phase dir):

- `bench_backend.py` (tracer/full): separate subprocess for import + lifespan;
  TestClient cold-first + warm (N=20) medians/p95; RSS via
  `GetProcessMemoryInfo` WorkingSet64/PeakWorkingSet64 **and** `tracemalloc`
  current/peak reported separately; cProfile for feature-based scoring,
  popularity sort, and catalog filtering; Win32 Job Object capped Uvicorn run.
- `bench_frontend.mjs`: build/inspect (bundle, chunk, `public/`, `_headers`,
  posthog presence, node_modules footprint) and Playwright timings
  (desktop 1280x720, mobile 375x812; cold vs warm cache; 3 reps; NavigationTiming
  + LCP observer + request waterfall/failures).
- `probe_live.py`: low-frequency read-only live probe (N=3, >=1.25 s pacing,
  no load test, no restart, never `POST /fragrances/quiz/session/start`).
- `collect_ci_baselines.py`: read-only `gh` collection of last 10 completed
  main runs + most recent PR run; queue vs execution separated; cancelled and
  keep-warm runs labeled excluded and never averaged.

Evidence JSONs (all parse, >100 bytes): `evidence/backend_baseline.json`,
`evidence/frontend_baseline.json`, `evidence/ci_baseline.json`,
`evidence/live_baseline.json`.

## Backend baseline (local, TestClient in-process)

Import (fresh subprocess): **4728 ms**. Lifespan startup: **339 ms**.

Memory (distinguished, not conflated):

- RSS WorkingSet64 = PeakWorkingSet64 = **194,232,320 B (~185.2 MiB)**
- tracemalloc current **74,467,283 B**, peak **74,802,916 B (~71.3 MiB)** heap

Cold first-request (ms, single shot): health 54.2, catalog20 77.6,
catalog family=amber limit200 85.5, detail 9.1, reco State0 11.6,
State1 cold 16.8, State1 quiz-precedence 18.5, State2 warm 120.7,
cold seed200 17.1. All returned 200 in harness probes.

Warm (N=20) median / p95 (ms):

| Probe | Median | p95 | Min | Max |
|---|---:|---:|---:|---:|
| health | 5.0 | 7.5 | 4.7 | 7.8 |
| catalog default limit20 | 6.4 | 8.0 | 6.0 | 8.6 |
| catalog family=amber limit200 | 10.2 | 16.5 | 9.8 | 16.6 |
| catalog detail (probe id) | 5.3 | 5.6 | 5.1 | 6.3 |
| reco State0 | 6.8 | 7.5 | 6.7 | 8.7 |
| reco State1 cold | 15.9 | 19.8 | 15.7 | 31.9 |
| reco State1 quiz-precedence | 16.6 | 26.2 | 16.2 | 66.9 |
| reco State2 warm (feature-based) | 261.6* | 303.1 | 115.7 | 304.2 |
| reco cold seed200 (embeddings) | 36.0 | 37.5 | 26.5 | 39.8 |

\* State2 warm caveat: samples are bimodal (~116-127 ms for the first six,
then ~251-304 ms) under concurrent machine load. A clean-machine tracer
reproduced State2 at **~115-121 ms** single-shot. Treat ~115 ms as the
quiet-machine floor and ~262 ms as the loaded-machine median; either way
State2 warm is **7-20x the cold recommendation paths** and is the dominant
backend bottleneck. Stage B must re-measure with the same harness, ideally
on a quiet machine, and compare medians of quiet runs.

### cProfile (10x feature score = 0.808 s under load; 30x popularity; 10x filter)

- `feature_based.score` cum 0.808 s (loaded run; 0.264 s quiet run):
  `_score_and_select` cum 0.454, `_get_candidates` cum 0.327,
  `set.intersection` 129,590 calls / 0.096 s, `any` 35,940 calls,
  `_jaccard` 10,000 calls. The `catalog_map` dict-comp rebuild itself is
  minor in isolation (~0.008 s/10 calls in the quiet run), so candidate
  scoring (set intersections + repeated `.lower()`/`_as_list` scans) — not
  the map rebuild alone — dominates State2.
- `popularity.get_top` 30x cum 0.168 s loaded (0.051 s quiet):
  `sorted` over the full ~4,559-row catalog every call (~1.7 ms/call quiet,
  ~5.5 ms/call loaded; key lambda 136,770 calls).
- `catalog._filter_rows` family=amber 10x cum 1.800 s:
  `_as_list` 182,360 calls cum 1.236 s, listcomp/strip 1,375,550 calls.
  This is the single largest measured CPU sink per call.
- `embeddings.knn_search` 20x zero-centroid cum 0.014 s total
  (~0.7 ms/call; argsort ~0.1 ms/call): **not a bottleneck** (see C5).

Duplicate instantiation check: the dispatcher module singleton
(`services/dispatcher.py:216`) is **not** the router singleton
(`routers/recommendations.py:36`) — two `RecommendationDispatcher()`
objects exist, each capturing `get_catalog()` at construction (list object
itself shared). Cost is construction/stale-reference risk, not a copy.

## Win32 capped run (honest non-parity)

Single-worker Uvicorn on :8002 under a Win32 Job Object was attempted with
the documented layouts (BASIC_LIMIT_INFORMATION 88 B class 2, EXTENDED_LIMIT
class 9 with 512 MB JobMemoryLimit, affinity class 13, CpuRate class 15).
Result on this machine (Windows 11 build 22621): classes 2/9/13 returned
ERROR_BAD_LENGTH (24) even with correct sizes; `applied=false`. The capped
measurements therefore ran **without effective memory/CPU caps**:

- health warm10 median 2.1 ms, catalog20 median 1.9 ms, reco State0 median
  13.8 ms (real TCP localhost; faster than TestClient overhead).

These numbers are **not** an equivalent of Render 0.1 vCPU / 512 MB + Neon
Frankfurt RTT and must not be quoted as production parity. The harness
records `applied`, per-class ok/error fields, and `cpu_rate_ok` separately
so Stage B can retry on a build where the limits apply. Local SQLite also
removes Neon network RTT, so production latency will be higher.

## Live production probe (read-only, N=3)

Method: sequential urllib GET / stateless POST, pacing >=1.25 s. Cold-wake
is reported separately; medians below exclude the first cold-wake health
sample (32,921.7 ms — Render free-tier wake).

| Target | Median (ms) | p95 (ms) | Samples |
|---|---:|---:|---|
| api_health | 491.8 | 29,678.7* | 32921.7 (cold-wake), 380.5, 491.8 |
| api_catalog20 | 429.3 | 575.3 | 591.5, 429.3, 386.8 |
| api_detail_probe | 392.2 | 442.7 | 448.3, 389.2, 392.2 |
| api_reco_state0 | 387.1 | 388.0 | 383.9, 388.1, 387.1 |
| api_reco_state1 | 603.5 | 1,054.9 | 489.6, 1105.1, 603.5 |
| api_reco_state2 | 486.8 | 850.5 | 890.9, 388.6, 486.8 |
| front_home | 1,621.8 | 1,661.9 | 1621.8, 1307.3, 1666.4 |
| front_families | 1,104.3 | 1,426.3 | 1462.1, 1104.3, 782.3 |
| front_family_amber | 1,325.8 | 1,767.8 | 1325.8, 1816.9, 620.4 |
| front_recommendations | 1,085.4 | 1,189.8 | 1085.4, 1201.4, 952.5 |
| front_detail_probe | 769.1 | 887.9 | 644.2, 901.1, 769.1 |

All API responses carried **no Cache-Control header** (evidence for C6);
frontend pages returned `s-maxage=31536000` on home/families/recommendations
and `private, no-cache` on family/detail. Keep-warm workflow runs every
16 minutes (context for cold-wake frequency; not a Phase 4 change).

Production-vs-local gap is expected: Render CPU cap + Neon Frankfurt RTT
dominate the ~390-600 ms API medians, while local warm medians are 5-36 ms
(State2 warm excepted). Do not compare them as like-for-like.

## Frontend baseline

Build: `npm run build` (next build) completed locally. The subsequent
`opennextjs-cloudflare build` failed on this Windows host writing the
OpenNext temp config (`%TEMP%\\open-next-*\\open-next.config.mjs` Access
denied — a known Windows/OpenNext limitation, unrelated to app code). Bundle
figures below therefore describe the **pre-existing** `.open-next` output
on disk, labeled as such; CI (Linux) is the authoritative OpenNext build.

Bundles (pre-existing `.open-next`):

- `worker.js` 2,278 B; `handler.mjs` 3,711,777 B
- Client JS: 17 chunks, 949,394 B total; top: 229,156 B, 160,161 B,
  119,486 B, 112,594 B, 60,821 B
- Client CSS chunks found: **0 B** (no CSS files under the checked chunks path)
- `.open-next` assets total: 59,697,496 B / 4,622 files
- `public/` static: 58,360,213 B / 4,583 files; top `top_hero.mp4`
  1,797,188 B, `step_card_bg.png` 861,809 B, family WebPs 273-426 KB each
- `_headers`: only `/_next/static/* Cache-Control: public,max-age=31536000,immutable`
  (no HTML or API rules)
- posthog: **not found** in pre-existing client chunks or handler meta.
  Source graph does import `posthog-js` (`PostHogPageView.tsx`,
  `StandardQuiz.tsx`, init stubbed/guarded in `Providers.tsx`), so this
  absence reflects the pre-existing/stale OpenNext output, not proof that
  posthog is absent from a fresh Linux build. Re-verify on CI artifacts.
- `node_modules` footprint: 781,070,571 B (~745 MiB) — CI caching candidate.

Playwright timings (local next start + uvicorn :8001; desktop 1280x720,
mobile 375x812; cold vs warm cache; 3 reps; browser 159.0.8154.6).
Load-event medians are tiny (server-rendered shell) while LCP carries the
real content cost; quote both, never load alone:

| Viewport / cache | / load/LCP | /families | /families/amber | detail | /quiz | /recommendations |
|---|---|---|---|---|---|---|
| desktop cold | 101 / 916 | 54 / 140 | 354 / 892 | 147 / 720 | 99 / 1868 | 75 / 488 |
| desktop warm | 106 / 932 | 62 / 176 | 78 / 620 | 88 / 608 | 72 / 1024 | 63 / 1004 |
| mobile cold | 97 / 104 | 56 / 108 | 100 / 564 | 64 / 472 | 70 / 1108 | 60 / 388 |
| mobile warm | 96 / 116 | 62 / 112 | 104 / 1184 | 55 / 512 | 78 / 1120 | 56 / 556 |

Request failures caveat: amber/detail/quiz/recommendations recorded 3-4
failed requests each, **all to https://scentrix-api.onrender.com** — the
existing `.next` build was baked with `NEXT_PUBLIC_API_URL` pointing at
production, so in-browser calls hit Render, not local :8001. The API
waterfall samples are therefore empty (server-side/inlined data path) and
these failures are a baked-build artifact, **not** local backend failures.
Load/LCP medians remain usable as local shell timings.

E2E (no `--update-snapshots`): functional suite **24 passed (1.6m)** with
workspace-local SQLite override (the config temp-dir SQLite fails under this
venv/agentenv host; CI on Linux runners is unaffected). Visual suite:
**12 passed, 6 failed** — home and fragrance-detail screenshots at
desktop/tablet/mobile exceeded the 30 s `toHaveScreenshot` timeout under
local load (received/diff artifacts under `frontend/test-results/`); no
snapshots were updated and win32 snapshots are local-only artifacts (no
win32 snapshots are tracked in git; CI compares against its linux set).
Stage B must not treat these visual timeouts as regressions without a
quiet-machine rerun.

## CI baseline (last 10 completed main runs)

Queue = createdAt to first job start; execution = first job start to
updatedAt. Cancelled and keep-warm rows are excluded from any averaging.

| Run | SHA | Conclusion | Class | Queue (s) | Exec (s) | Total (s) |
|---|---|---|---|---:|---:|---:|
| 49452284149 | b80b23b | success | full-deploy | 3 | 20 | 23 |
| 49451791200 | 74c2a86 | success | full-deploy | 9 | 115 | 124 |
| 49447989791 | 84a6667 | success | full-deploy | 4 | 17 | 21 |
| 49367072493 | d109c41 | success | full-deploy | 3 | 136 | 139 |
| 49361926739 | cc05b4d | cancelled | excluded-cancelled | 3 | 1402 | 1405 |
| 49349361781 | 8a25a2b | success | full-deploy | 4 | 118 | 122 |
| 49266293894 | c688dcf | success | excluded-keep-warm | 3 | 3 | 6 |
| 49254048299 | c688dcf | cancelled | excluded-cancelled | 3 | 22470 | 22473 |
| 49231938711 | e4201c7 | success | full-deploy | 3 | 1744 | 1747 |
| 49175274772 | c44ee51 | success | excluded-keep-warm | 3 | 53 | 56 |

Reading: typical full-deploy totals cluster at **21-139 s**; run
49231938711 (1,747 s) is an outlier and must not be averaged blindly.
Run 49452284149 (23 s) is classify-only in effect (deploy jobs skipped)
despite its full-deploy label. Most recent PR run reference
49258173331 (validate-only, 322 s): classify 16 s, backend 34 s,
frontend lint/type/OpenNext 74 s, **frontend e2e 221 s** — e2e dominates
PR latency and is the CI optimization target (caching/parallelism), not
queue time (3-9 s throughout).

## Ranked candidates for Stage B (04-02) — measurement-backed

Ranked by measured local cost and parity risk. 'Complexity/risk' and
'required tests' name the golden-parity surface each change must pass;
frozen surfaces (auth, CORS, DATABASE_URL handling, input bounds,
`next@16.3.8`, `@opennextjs/cloudflare@1.20.9`) are off-limits.

### C3 — Precompute lowercased catalog fields (STRONGEST backend candidate)

- **Bottleneck:** `catalog._filter_rows` 10x cum 1.800 s; `_as_list`
  182,360 calls cum 1.236 s; repeated `strip`/`.lower()` scans in
  `routers/catalog.py` and `feature_based.py` (`_get_candidates` set
  intersections 129,590 calls). Warm amber-limit200 median 10.2 ms is
  filter-bound; State2 candidate scoring shares the same pattern.
- **Impact:** high — helps both catalog filtering and State2 candidate
  selection without changing ranking math if precomputed values are
  identical to on-the-fly values.
- **Complexity/risk:** medium. Must preserve exact tie-breaking/filter
  semantics; precompute at catalog hydration (`catalog.py` load path),
  not per request.
- **Required tests:** golden parity catalog cases (14) + State2
  set/scores/fields; full backend suite (84). Explicitly re-pin State2
  expectations only if selection output changes (it must not).

### C4 — Cache popularity ordering by catalog version

- **Bottleneck:** `popularity.get_top` full ~4,559-row sort every
  anonymous/fallback call (~1.7 ms/call quiet, ~5.5 ms/call loaded;
  30x cum 0.051-0.168 s). Live State0/State1-fallback medians ~387-604 ms
  are network/CPU-cap dominated, but the sort is pure local waste.
- **Impact:** medium — removes repeated sorts on the hottest anonymous path.
- **Complexity/risk:** low-medium. Key the cache on
  `get_catalog_version()`; invalidate on version change; preserve exact
  ordering including tie-breaks.
- **Required tests:** parity State0/fallback cases; suite 84.

### C1 — Reuse `get_catalog_map()` in feature-based profile build

- **Bottleneck:** `feature_based._build_profile` rebuilds `catalog_map`
  per warm request. Measured dict-comp cost is minor (~0.008 s/10 calls
  quiet), so expected gain is small alone; value is removing per-request
  allocation and enabling C3 precomputation on the shared map.
- **Impact:** low-medium alone; pairs with C3.
- **Complexity/risk:** low. Reuse the cached map; do not mutate it.
- **Required tests:** parity State2 set/scores/fields; suite 84.

### C2 — Single dispatcher instance

- **Bottleneck:** two `RecommendationDispatcher()` objects
  (`dispatcher.py:216` vs `routers/recommendations.py:36`), each capturing
  `get_catalog()` at construction. Measured cost is construction only
  (catalog list shared) — this is hygiene/stale-reference risk, not a
  hot-path CPU sink.
- **Impact:** low (correctness/maintainability), not latency.
- **Complexity/risk:** low. One shared instance; verify no import cycle.
- **Required tests:** parity reco cases; suite 84.

### C6 — Scoped Cache-Control on public catalog/detail (conditional)

- **Bottleneck:** live API responses carry **no Cache-Control**; catalog
  payloads are effectively static per deploy (4,559 rows) and re-fetched
  per navigation. Frontend `_headers` caches only `/_next/static/*`.
- **Impact:** medium for repeat visits (edge/browser cache cuts Render
  hits); zero effect on first cold visits.
- **Complexity/risk:** low-medium. Scope strictly to public GET
  catalog/detail; never cache personalized reco/quiz responses. Requires
  owner approval as a conditional candidate (may affect CDN/Render load
  profile).
- **Required tests:** header assertions on catalog/detail + assert reco
  and quiz POSTs remain uncached; suite 84.

### C5 — KNN argsort trim (REJECTED / deprioritize)

- **Evidence:** `knn_search` 20x cum 0.014 s (~0.7 ms/call quiet);
  `np.argsort` ~0.1 ms/call. Not a bottleneck at current catalog size.
- **Disposition:** do not implement unless a future baseline at larger
  catalog size proves otherwise. Touching tie-break-sensitive selection
  for ~0.5 ms/call is negative expected value.

### Frontend / CI candidates (conditional approval)

- **F1 — `_headers` HTML/static rules:** only `/_next/static/*` is
  cached today. Add reviewed HTML shell rules after confirming no
  personalized HTML is affected. Complexity low; verify with live curl
  headers before/after.
- **F2 — `FragranceCard` media lazy-loading:** family/detail imagery is
  heavy (`public/` 58.4 MB; hero mp4 1.8 MB). Defer/lazy-load below-fold
  card media. Complexity medium; visual e2e must pass on a quiet machine.
- **F3 — CI caching for `node_modules` (745 MiB) + e2e runtime:** PR e2e
  job is 221 s of the 322 s validate-only run. Cache `node_modules`/
  Playwright browsers and parallelize where safe. Complexity medium;
  measure PR-run e2e job duration before/after. (CI config change, not
  app code.)

## Provisional recommendation to the owner (04-02 gate)

Start Stage B with **C3 + C4 + C1** (proven local CPU sinks, parity-guarded),
plus **C2** as zero-risk hygiene in the same pass. Hold **C6/F1** as
conditional items needing explicit approval, **F2/F3** as follow-ups, and
**C5 rejected**. No Stage B edit is authorized by this document — 04-02
Task 1 is a blocking checkpoint: the owner must reply with an option
(`approve-ranked-backend-only` /
`approve-ranked-backend-and-conditional-frontend` / `defer-all-no-edits`)
and candidate IDs before any `backend/app/` change.

## Stage B results - 04-02 (C3, C4 only)

Implemented under owner approval approve-ranked-backend-only C3,C4 then explicit plan approval: C4 first (validated), then C3. C1/C2 deferred, C5 rejected, C6/F1-F3 not authorized. No changes outside the three approved files plus one new test file.

### What changed
- C4 popularity sorted-row cache (services/popularity.py): caches rating_count-descending order only for canonical get_catalog() list, keyed by retained strong reference + is identity + id() + get_catalog_version() + length. Stable sort preserved; synthetic catalogs always fresh-sort; get_top still builds fresh output dicts per call.
- C3 catalog filter precomputation (services/catalog.py _hydrate + routers/catalog.py _filter_rows): _hydrate precomputes _name_lower/_brand_lower/_description_lower/_top_notes_lower/_middle_notes_lower/_base_notes_lower/_accords_lower/_primary_accord_lower/_primary_families using identical _as_list coercion and .lower() derivation previously per row per request. _as_list and canonical family tables moved to services/catalog.py as single source; router re-imports and keeps _primary_families alias. _filter_rows consumes precomputed values with exact on-the-fly fallback for synthetic rows. Internal keys never leak (explicit projections, tested).

### Correctness
- Golden parity: 25/25 passed, fixture unchanged (git diff on golden_parity.json empty).
- Full backend suite: 95 passed (84 pre-existing + 11 new Stage B tests).
- Ruff on backend/app + Stage B tests: clean.
- C3 tests verify all 4559 rows vs verbatim original-algorithm oracle (8 cases), synthetic fallback equivalence, mixed rows, precomputed identity, zero leakage.
- C4 tests verify byte-identical order/ties vs reference sort, fresh dicts, synthetic bypass, version/length invalidation, empty catalog.
### Measured effect (in-process microbenchmarks, N=80 median; before via git-stash bridge)
| Path | Before | After | Effect |
|---|---|---|---|
| _filter_rows family=amber (no q) | 20.12 ms | 0.78 ms | ~26x |
| _filter_rows q=oud | 39.54 ms | 13.20 ms | ~3.0x |
| _filter_rows brand=byredo q=vanilla | 15.84 ms | 0.60 ms | ~26x |
| _filter_rows no filters | 16.17 ms | 0.87 ms | ~19x |
| PopularityService.get_top(12) | 0.85 ms | 0.006 ms | ~140x |

### Measured effect (full harness, two complete after runs; evidence/backend_after.json)
| Scenario warm median | Before | After1 | After2 |
|---|---|---|---|
| catalog_family_amber200 | 10.18 ms | 14.11 ms | 13.47 ms |
| catalog_default20 | 6.36 ms | 8.71 ms | 7.50 ms |
| reco_state2_warm | 261.60 ms | 135.49 ms | 134.33 ms |
| reco_cold_seed200 | 35.98 ms | 21.13 ms | 20.74 ms |
- cProfile proves mechanism: catalog filter 10x cumtime 1.800s to 0.043s (2366482 to 93662 calls; _as_list 182360 calls eliminated); popularity get_top 30x 0.168s to 0.001s (sorted eliminated after first call).
- Honest limitation: end-to-end HTTP medians dominated by TestClient/FastAPI overhead (~5-8ms floor; health also rose 5.00 to 6.66ms between sessions), so harness medians do not show in-process filter gain and are not a regression - filter isolated by microbench + cProfile. State2/seed200 harness gains are machine-load variance, not claimed C3/C4 effects.
- Memory within budget: tracemalloc peak 74802916 to 83076365 B (+7.89 MiB, under 10 MiB stop/revert budget, stable both runs); RSS ~194MB to ~212MB is explicit precompute cost.
- Import time rose (4.7s to 6.2s) consistent with one-time hydration precompute. Win32 capped limits still could not apply on this build (err 24), unchanged from Stage A.

### Rollback
git checkout -- backend/app/services/popularity.py reverts C4 alone; git checkout -- backend/app/services/catalog.py backend/app/routers/catalog.py reverts C3 alone. Fixture never edited.

### Stage B evidence addendum (Q4, 2026-12-15)

Historical microbenchmark figures above came from temp scripts that were deleted before retention; they are labeled historical, non-reproducible measurements. Two reproducible replacements now exist:

- Tracked microbench: scripts/bench_c3_c4_micro.py -> evidence/micro_addendum.json (N=80 median at commit 8864370d835341b5ac1ff5468347d4bc65b52bf7, PYTHONHASHSEED=0, workspace SQLite): filter_family_amber 0.703 ms, filter_q_oud 13.219 ms, filter_brand_byredo_q_vanilla 0.618 ms, filter_no_filters 0.934 ms, popularity_get_top12 0.006 ms (catalog 4559 rows). Consistent with historical after-state figures; before-state re-derivation requires running the same script at 8864370^ in a clean checkout (not performed; no baseline overwritten).
- Full harness re-runs at 8864370: evidence/backend_after_addendum_a.json (2026-12-15T09:44:35Z) and backend_after_addendum_b.json (09:44:57Z), PYTHONHASHSEED=0, PYTHONPATH=backend, venv Python 3.11.18. Warm medians A/B (ms): health 6.901/6.597, catalog_default20 8.895/7.249, catalog_family_amber200 14.107/12.977, reco_state0 8.877/7.039, reco_state1_cold 21.578/20.137, reco_state2_warm 137.026/135.523, reco_cold_seed200 20.861/20.849; import 6149.141/6156.3 ms; tracemalloc peak 83061161/83065919 B; RSS working set A 211832832 B; all statuses 200; Win32 capped applied=false (err 24) unchanged. cProfile evidence preserved in backend_baseline.json / backend_after.json.
