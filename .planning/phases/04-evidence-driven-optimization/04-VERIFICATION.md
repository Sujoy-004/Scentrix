# 04 Verification / UAT Sign-off Record — Evidence-driven optimization

**Phase:** 04 (OPT-01..04) · **Stage B commit:** `8864370d835341b5ac1ff5468347d4bc65b52bf7` · **Record date:** 2026-12-15
**Overall phase status: NOT FULLY VERIFIED.** Stage B is CODE-COMPLETE. Formal Phase 4 verification is **incomplete** while Stage D post-deployment verification remains outstanding. This record prepares the sign-off structure; it does not grant it.

## Sign-off block (to be completed by owner at Stage D)

| Role | Name | Decision | Date | Evidence refs |
|---|---|---|---|---|
| Owner (product) | Sujoy-004 (via m00960 authorization + Stage D) | Approve (release executed) | 2026-12-15 | 04-STAGE-D-REPORT.md |
| Reviewer (independent audit) | read-only audits @8864370 | CODE-COMPLETE confirmed (qualified) | 2026-12-15 | `04-02-SUMMARY.md`, audit verdicts therein |

No merge, push, or deploy is authorized by this record. Branch disposition remains an explicit owner decision.

## OPT-01..04 traceability

| Req | Status (honest) | Evidence | Notes |
|---|---|---|---|
| OPT-01 Baseline before optimization | **Satisfied** | `04-BASELINES.md`; `evidence/backend_baseline.json`, `frontend_baseline.json`, `ci_baseline.json`, `live_baseline.json`, `tracer_smoke.json` | Captured in Stage A (`b4d80a2`) before any `backend/app` edit; nightly/live caveats recorded (Win32 cap `applied=false` err 24; baked prod-API timings artifact; opennext Windows build failure with pre-existing `.open-next` bundles labeled as such) |
| OPT-02 Measured problem + before/after, no behavior regression | **Satisfied for C3, C4** | `04-BASELINES.md` Stage B + addendum; `evidence/backend_after.json`, `backend_after_addendum_a.json`, `backend_after_addendum_b.json`, `micro_addendum.json`; parity 25/25; suite 95 passed | Only C3/C4 landed. Historical micro figures from deleted temp scripts labeled non-reproducible; tracked `scripts/bench_c3_c4_micro.py` reproduces after-state. Full-suite/local parity requires `PYTHONHASHSEED=0` (see Q3) |
| OPT-03 Frontend optimizations justified by measurement; 80s retry intact | **Open / deferred — no frontend optimization landed (not a demonstrated improvement)** | `04-BASELINES.md` (F1/F2/F3 deferred); retry contract untouched (no diff in `frontend/src`) | No frontend change was authorized or made. OPT-03 cannot be marked satisfied by an optimization that does not exist; it closes by explicit owner acceptance of deferral, or by a future measured frontend stage |
| OPT-04 No semantic change without PROJECT.md decision | **Satisfied** | Golden fixture unchanged (Stage B diff 0); dispatcher/quiz/feature_based untouched in Stage B | No PROJECT.md decision required because no semantic change occurred |

## Q3 — PYTHONHASHSEED Option (A): minimal CI-only diff + verification plan (IMPLEMENTED in `8ba1d2a55397f69f4654c7d40d67b277afed7536`)

**Finding (at plan time):** `.github/workflows/ci-cd.yml` backend job (`Backend (pytest + Ruff)`) set only `DATABASE_URL`; `PYTHONHASHSEED` appeared nowhere in workflows. **Implemented 2026-12-15 in commit `8ba1d2a55397f69f4654c7d40d67b277afed7536`** (`fix(ci): stabilize backend pytest hash ordering`): one line, `PYTHONHASHSEED: "0"`, in the backend Pytest step `env:` only. Verified locally under documented seed-0 env: full backend suite **95 passed** (`TEST_EXIT=0`); golden parity 25/25. GitHub Actions confirmation pending the Phase 4 PR checks — not claimed here. Unset-seed probe: `test_state2_warm_feature_based` fails 4/4 fresh processes, passes 5/5 with seed 0 (root cause: `feature_based` set-iteration order feeding greedy diversity re-ranking). This is a pre-existing CI robustness risk, not a Stage B regression.

**Implemented minimal diff (single job, one env line):**

```diff
       - name: Pytest (isolated SQLite in runner temp)
         env:
           DATABASE_URL: sqlite:///${{ runner.temp }}/scentrix-test.db
+          PYTHONHASHSEED: "0"
         run: python -m pytest tests -q --no-cov
```

Scope guardrails: golden parity assertions stay exact (no order-insensitive weakening); `backend/app/services/feature_based.py` and recommendation ordering are untouched; no other workflow/job changes.

**Explicit limitation:** CI determinism does **not** establish production-process determinism. Production/local processes without a pinned seed remain order-variant for State2 warm; a permanent application-level deterministic-ordering fix requires a separate proposal with product-semantic review.

**Verification executed locally; CI confirmation pending PR:** (1) one-line diff applied on `phase/04-evidence-driven-optimization`; (2) local full suite under seed 0 green (95 passed) including `test_state2_warm_feature_based`; (3) workflow YAML validated locally (jobs/env inspected, `DATABASE_URL` unchanged); (4) `git diff` confined to the single env line. **Status: IMPLEMENTED in `8ba1d2a55397f69f4654c7d40d67b277afed7536` and verified locally.** Remaining: observe GitHub Actions on the Phase 4 PR, including a repeat backend run to confirm stability. Seed `1` was probed and rejected (deterministic but incompatible with the seed-0-captured golden fixture); Option 1 (seed `0`) was owner-selected.

## Q4 — Evidence retention addendum (executed 2026-12-15)

- Harness: `.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py --mode full` (TestClient local + Win32-capped Uvicorn; RSS = WorkingSet, tracemalloc = heap, kept distinct).
- Runs at commit `8864370d835341b5ac1ff5468347d4bc65b52bf7`: `evidence/backend_after_addendum_a.json` (gen 2026-12-15T09:44:35Z), `evidence/backend_after_addendum_b.json` (gen 2026-12-15T09:44:57Z). Both: PYTHONHASHSEED=0, workspace SQLite `DATABASE_URL`, `PYTHONPATH=backend`, Python venv 3.11.18. Warm medians A/B: health 6.901/6.597 ms, catalog20 8.895/7.249, amber200 14.107/12.977, state0 8.877/7.039, state1cold 21.578/20.137, state2warm 137.026/135.523, seed200 20.861/20.849; import 6149.141/6156.3 ms; tracemalloc peak 83,061,161/83,065,919 B; RSS working set (A) 211,832,832 B; all probe statuses 200; Win32 `applied=false` (err 24) unchanged. HTTP medians remain TestClient-overhead dominated — mechanism proof rests on cProfile + microbench, as recorded.
- Microbench: tracked `scripts/bench_c3_c4_micro.py` → `evidence/micro_addendum.json` (N=80 median: amber 0.703 ms, q=oud 13.219, brand 0.618, no-filter 0.934, popularity 0.006). Original temp scripts were deleted; their precise before figures are labeled **historical, non-reproducible** in `04-02-SUMMARY.md`/`04-BASELINES.md`. Existing `backend_baseline.json` (Stage A) and `backend_after.json` (Stage B run 2) preserved unmodified.

## Remaining release and post-deployment conditions (Stage D)

1. **Owner branch disposition:** explicit decision to merge `phase/04-evidence-driven-optimization` (`8864370`) to `main` via PR or otherwise. Until then `main` stays at `b80b23b`; nothing deployed.
2. **Q3 implementation (done, CI confirmation pending):** the one-line CI `PYTHONHASHSEED: "0"` change is implemented in `8ba1d2a55397f69f4654c7d40d67b277afed7536` and verified locally (95 passed). Confirm the backend job is green on the Phase 4 PR and re-run it once for stability before relying on CI parity post-merge.
3. **`_hydrate` docstring:** add the immutability invariant line during the next authorized code edit (Q1). No behavior change.
4. **CI green on the merged SHA** (backend pytest + ruff; frontend jobs unaffected but confirmed).
5. **Post-deployment verification (Stage D):** after an authorized production deploy — live `/health`, catalog list/detail (4,559 rows), catalog filter probes (family/q/brand), guest quiz + State0/1/2 recommendation smoke, and latency spot-checks vs `live_baseline.json`; record cold-wake separately. Compare against Stage A live numbers; do not claim the local TestClient medians as production gains.
6. **OPT-03 closure:** owner records deferral acceptance, or a future phase authorizes measured frontend work (F1 `_headers`, F2 `FragranceCard` lazy, F3 CI `node_modules` caching) with its own before/after.
7. **Deferred candidates stay deferred:** C1 only if incremental benefit demonstrated; C2 only if duplicate dispatcher proven material; C5 rejected; C6 only with reliable live-cache measurement. Each needs fresh authorization.

## UAT checklist stub (execute at Stage D, do not pre-check)

- [ ] Production `/health` 200, `database_ready`, embeddings initialized
- [ ] Catalog default/filtered/detail probes return real data; no 5xx
- [ ] Anonymous (State0), cold (State1), quiz-precedence, warm (State2) guest flows complete with explanations intact
- [ ] Frontend loads recommendations end-to-end against production API (no localhost fallback)
- [ ] No semantic drift vs golden expectations (ids/scores where deterministic)
- [ ] Rollback path confirmed (`git checkout --` per-candidate, or revert of merge commit) but not exercised unless needed

## Stage D addendum (2026-12-15) — supersedes header status above

The NOT FULLY VERIFIED / Stage D outstanding header above was written before the authorized production release. It is superseded by 04-STAGE-D-REPORT.md: owner authorized direct fast-forward of 2ba70d1 to main, approved the Production environment gate, Render backend went live at 2ba70d1 (deploy dep-dcgibnsipgvc73fng8pg), main run 49530271311 succeeded, and Stage D probes (evidence/live_stage_d.json) completed. Phase 4 final status: VERIFIED-RELEASED for OPT-01, OPT-02 (C3,C4), OPT-04; OPT-03 remains deferred by owner (no frontend optimization landed). Production feature_based hash-order nondeterminism remains unresolved (CI seed only stabilizes the CI test process). The unchecked UAT boxes above were executed via Stage D probes + PR/main CI; see 04-STAGE-D-REPORT.md Integration checks.
