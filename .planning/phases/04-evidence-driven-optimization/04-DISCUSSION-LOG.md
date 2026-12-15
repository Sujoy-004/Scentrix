# Phase 4: Evidence-driven backend/frontend optimization - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-15
**Phase:** 4-Evidence-driven backend/frontend optimization
**Areas discussed:** Baseline environment & scope, Optimization bar & target scope, Regression & output-parity bar, Delivery & verification boundary

---

## Gray Area Selection

| Option | Description | Selected |
|--------|-------------|----------|
| Baseline environment & scope | Local Python/Next benchmarks only, or also read-only live Render/Worker probes and recent GH Actions timings? | ✓ |
| Optimization bar & target scope | Fix only clear measured bottlenecks above a threshold, or also include obvious structural wins like `catalog_map` rebuilds and duplicate `RecommendationDispatcher` instances? | ✓ |
| Regression & output-parity bar | Existing `pytest` + `run_cold_start_eval.py` parity sufficient, or also require exact top-N ID/score identity? | ✓ |
| Delivery & verification boundary | Stop at validated PR/branch awaiting sign-off, or plan post-deploy live before/after check after release authorization? | ✓ |

**User's choice:** Selected all 4 areas with initial constraints: comprehensive baseline (local + read-only Render/Worker + GH Actions, cold vs warm, local hardware vs Render 0.1 CPU / 512 MB, no prod load testing/mutations); include both measured bottlenecks and structural candidates (`catalog_map` in `feature_based.py`, duplicate `RecommendationDispatcher`, embedding/KNN/scoring) but measure impact first; strict output parity (exact ordered top-N IDs, API-visible scores, explanations, reasons, fallbacks, seed exclusions; noting `run_cold_start_eval.py` is intrinsic simulation); local+CI validation first with post-deploy comparison only after explicit release authorization (PRs optional, owner direct-push available).

---

## Baseline environment & scope

### Question 1: Backend cold-start & memory footprint measurement
| Option | Description | Selected |
|--------|-------------|----------|
| Local cold startup + RSS + read-only prod probes | Time local import/lifespan/first-request + RSS/tracemalloc, record live Render/Worker timings as observed | |
| Also simulate Render's 512 MB / 0.1 CPU envelope locally | Add single-worker Uvicorn resource-capped benchmark alongside normal local + prod probes | ✓ |
| Local cold startup + RSS only; skip live prod latency probes | Check prod `/health` once and rely on local benchmarks | |

**User's choice:** Option 2.
**Notes:** Must measure Python import time, lifespan startup, first-request latency, and warm-request latency separately; record process RSS, peak RSS, and `tracemalloc` allocations separately; run single-worker Uvicorn under controlled CPU/memory limits documenting Windows/container limitations; probe live Render/Cloudflare conservatively (warm and naturally cold-woken) without restarting, redeploying, load-testing, or state changes; report median and p95 where sample sizes permit.

### Question 2: Frontend baseline metrics
| Option | Description | Selected |
|--------|-------------|----------|
| Build output + runtime page/API timings | Next.js + OpenNext bundle/worker/asset sizes AND browser Navigation/LCP/API waterfalls on `/`, `/catalog`, `/quiz`, `/recommendations` | ✓ |
| Build output sizes only | Route chunks, `.open-next/worker.js`, static assets without runtime browser timings | |
| Full Lighthouse/Core Web Vitals audit | Full Lighthouse + bundle analyzer across desktop + mobile | |

**User's choice:** Option 1.
**Notes:** Capture Next.js chunks, `.open-next/worker.js`, static asset footprint, total build output; browser Navigation Timing, LCP, and API waterfall timings/status/failures across cold-cache and warm-cache on `/`, `/catalog`, `/quiz`, `/recommendations`; record browser version, viewport, cache state, build commit SHA, environment, median/p95; no frontend code edits or optimizations during `04-01`.

### Question 3: Baseline artifact layout & CI duration collection
| Option | Description | Selected |
|--------|-------------|----------|
| Commit reproducible scripts + record in `04-BASELINES.md` | Pull last 5-10 `main` CI runs via `gh` | |
| Keep scripts ephemeral in phase `scripts/` | Record only numbers in `04-BASELINES.md` | |
| You decide | Choose layout cleanly supporting before/after re-runs | ✓ (with explicit spec) |

**User's choice:** Option 3 with explicit layout: `.planning/phases/04-evidence-driven-optimization/` holding `04-BASELINES.md`, `scripts/`, and `evidence/`.
**Notes:** Committed reproducible scripts excluded from backend/frontend runtime packages; read-only `gh` CLI inspection of last 5–10 completed `main` runs without triggering new workflows; record workflow name, run ID, SHA, conclusion, start/end timestamps, execution duration, and queue duration; exclude or clearly label cancelled, failed, and rerun attempts.

---

## Optimization bar & target scope

### Question 1: Decision rule for landing optimizations in `04-02`
| Option | Description | Selected |
|--------|-------------|----------|
| Require measurable improvement bar per hotspot | Land only with real hotspot + meaningful before/after gain (e.g. >=15% or O(N) removal) | |
| Set strict numeric thresholds upfront | Hard cutoffs (>50ms, >200MB, >250KB) | |
| You decide based on `04-01` profile | `04-01` ranks candidates; require explicit plan approval before coding | ✓ |

**User's choice:** Option 3 with mandatory measurable-improvement criterion.
**Notes:** `04-01` produces a ranked candidate list (bottleneck + baseline, estimated impact, expected improvement + measurement method, complexity/risk/trade-offs, required tests + parity checks). `04-02` proposes only demonstrated bottlenecks with credible hypotheses (prefer ~15% gain or eliminating demonstrable per-request overhead). Explicit approval of `04-02` plan required before modifying code; preserve clean paths.

### Question 2: Handling v2-deferred `SEC-01..03` and unused dependencies (`posthog-js`)
| Option | Description | Selected |
|--------|-------------|----------|
| Strictly separate: keep `SEC-01..03` deferred to v2 | Touch unused deps only if materially hurting cold-start/memory/bundle | |
| Allow passive dependency/bundle trims in `04-02` | Permit removing genuinely unused deps if measured, while keeping `SEC-01..03` out | ✓ |
| Include input bounds (`max_length`) as performance guards | Bound rating lists in `recommendations.py` alongside perf work | |

**User's choice:** Option 2.
**Notes:** Only remove dependencies after proving completely unused (including indirect/dynamic imports and build tooling) AND showing measurable impact. Treat `posthog-js` as a candidate to verify in build output; do not remove legacy auth libs without proof they are entirely unused; never modify auth routes, authorization, CORS, security logging, or request-input security controls (`SEC-01..03` stay v2).

### Question 3: Permitted optimization levers in `04-02`
| Option | Description | Selected |
|--------|-------------|----------|
| Targeted code-splitting, asset/query tuning, and read-only HTTP cache headers | Public catalog/detail caching, dynamic imports, React Query tuning | (incorporated) |
| Code/bundle optimization only | JS bundle / lazy-loading only, no cache headers or query tuning | |
| Include CI/build optimization if build time is a bottleneck | Also speed up Next.js/pytest CI steps without weakening checks/gates | ✓ |

**User's choice:** Option 3 incorporating Option 1's frontend and HTTP caching levers.
**Notes:** Permit dynamic imports/code-splitting, asset/query/React Query tuning, carefully scoped `Cache-Control` on public catalog/detail responses only (never personalized/quiz/reco), and CI build/test speedups preserving all checks/gates. Non-negotiable: keep `next 16.3.8` + `@opennextjs/cloudflare 1.20.9` pins, `api.ts` 80s retry-once (`4xx` never), recommendation semantics, API contracts, explanations, and visual layout unchanged.

---

## Regression & output-parity bar

### Question 1: Golden parity test placement & fixture scope
| Option | Description | Selected |
|--------|-------------|----------|
| Capture pre-edit golden snapshots + commit parity tests in `backend/tests/` | Integrated into `pytest` and CI for permanent protection | ✓ |
| Keep parity harness inside Phase 4 `scripts/` only | Local pre/post comparison during `04-02` only | |
| You decide | Align cleanly with existing `backend/tests/` contracts | |

**User's choice:** Option 1.
**Notes:** Cover anonymous/popularity, cold GraphSAGE-Jaccard KNN, warm Jaccard, quiz precedence & quiz-driven paths, fallbacks, seed exclusions, ordering, explanations, reasons, plus catalog filters, sorts, combined filter+sort, pagination, counts, and response metadata. Controlled deterministic fixtures captured from unmodified `04-01` baseline; never update golden fixtures merely to pass failing tests.

### Question 2: Tie-breaking, float precision, and frontend E2E/visual verification
| Option | Description | Selected |
|--------|-------------|----------|
| Zero-tolerance tie-order + exact API serialized scores, plus E2E + visual regression | `pytest.approx` max `1e-9` only internally where necessary; `tsc`, `eslint`, `test:e2e:functional`, `test:e2e:visual` (18 baselines) when frontend/API behavior touched | ✓ |
| Allow tiny float tolerance (`1e-4`) on raw scores if rank order preserved | Minimal float drift allowed | |
| Backend parity + functional E2E only | Skip visual regression unless CSS/layout touched | |

**User's choice:** Option 1.
**Notes:** Scope-based frontend execution: frontend or API changes affecting rendered data require `tsc`, `eslint`, `test:e2e:functional`, and `test:e2e:visual` (18 baselines; investigate diffs rather than casually regenerating snapshots). Pure backend internal changes require full backend regression + golden parity tests.

---

## Delivery & verification boundary

### Question 1: Sequencing post-deploy live verification & release authorization
| Option | Description | Selected |
|--------|-------------|----------|
| Two-phase gate in `04-02`: local/CI proof -> release gate -> live before/after | Pause inside `04-02` for release auth | |
| Close Phase 4 at verified PR/branch state | Run live check as a separate post-phase step | |
| You decide | Cleanly separate implementation completion from prod release | ✓ (with explicit 4-stage model) |

**User's choice:** Option 3 with explicit 4-stage status boundaries: Stage A (`04-01` baseline), Stage B (`04-02` `CODE-COMPLETE` after local/capped/CI/parity/E2E/visual validation), Stage C (explicit release authorization hold point; `main` untouched, GitHub Production protections preserved), Stage D (conservative read-only post-deployment comparison -> Phase 4 remains `POST-DEPLOYMENT-VERIFICATION-PENDING` until live comparison passes or limitation documented).

### Question 2: Working branch & unrelated untracked files
| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated branch off `main` (`phase/04-evidence-driven-optimization`) and stage only Phase 4 files | Leave `main` clean and preserve `cf-probe*.mjs`, `cf-verify.ps1`, `.tmp-front-approve.json`, etc. | ✓ |
| Stay on `main` locally | Commit Phase 4 files locally without pushing | |
| You decide | Standard GSD branch/staging hygiene | |

**User's choice:** Option 1: create branch `phase/04-evidence-driven-optimization` from verified `main` HEAD (`b80b23bfa72e2f9c6464924a0ba25993889bb848`), never touch or stage unrelated untracked files, never use `git add .` / `git add -A`, verify `git status` and `git diff --cached` before every commit.

---

## the agent's Discretion

- Internal script structure under `.planning/phases/04-evidence-driven-optimization/scripts/`, raw evidence file naming under `evidence/`, and exact deterministic fixture payloads covering every D-12 case.

## Deferred Ideas

- `SEC-01..03` (legacy `/users` auth retirement, rating-list `max_length` bounds, `DATABASE_URL` startup log removal, CORS tightening, rate limiting) — v2 milestone.
- `PROD-01` (device-local collections/profiles) — future milestone.
- Recommendation algorithm redesign / ML retraining — out of scope for Phase 4.
