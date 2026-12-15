# 04-02 Summary — Stage B C3/C4 optimization (CODE-COMPLETE)

**Plan:** 04-02 (Stage B, owner-approved `approve-ranked-backend-only — C3,C4`) · **Phase:** 04 Evidence-driven backend/frontend optimization
**Branch:** `phase/04-evidence-driven-optimization` · **Stage B commit:** `8864370` (`8864370d835341b5ac1ff5468347d4bc65b52bf7`), parent `b4d80a2` (Stage A)
**Requirements:** OPT-01 (Stage A baselines), OPT-02 (C3+C4 each measured + before/after + parity), OPT-03 (discharged by non-action — see traceability), OPT-04 (no semantic change)
**Phase status:** Stage B **CODE-COMPLETE**. Phase 4 is **NOT fully verified** — Stage D post-deployment verification remains outstanding (see `04-VERIFICATION.md`).

## Owner authorization (chronology)

1. Stage A STOP at the 04-02 owner gate (commit `b4d80a2`).
2. Owner approved `approve-ranked-backend-only — C3,C4`: C3 = optimize the measured catalog `_filter_rows` bottleneck; C4 = optimize the measured full-sort path in `PopularityService`. Explicitly **not** approved: C1 (only if incremental benefit demonstrated), C2 (only if duplicate dispatcher proven material), C5 (rejected), C6/F1/F2/F3 (frontend/caching not authorized without reliable measurements). No semantic changes, no frontend edits, no merge/deploy.
3. Focused 04-02 plan submitted and explicitly approved before implementation.
4. Implementation commit `8864370`, then an independent read-only audit, then a read-only verification follow-up. Owner dispositions Q1–Q4 recorded 2026-12-15 (below). No code change resulted from the audits.

## What changed (commit 8864370, 3 app files + 1 new test file)

- **C4 — `backend/app/services/popularity.py`:** caches the `rating_count`-descending order **only** for the canonical `get_catalog()` list, keyed by retained strong reference + `is` identity + `id()` + `get_catalog_version()` + `len`. Stable sort preserved; synthetic/custom catalogs always fresh-sort; `get_top` still builds fresh output dicts per call (callers may mutate results safely).
- **C3 — `backend/app/services/catalog.py` + `backend/app/routers/catalog.py`:** `_hydrate` precomputes `_name_lower/_brand_lower/_description_lower/_top_notes_lower/_middle_notes_lower/_base_notes_lower/_accords_lower/_primary_accord_lower/_primary_families` using the identical `_as_list` coercion and `.lower()` derivation previously repeated per row per request. `_as_list`, `_CANONICAL_FAMILIES`, `PRIMARY_ACCORD_TO_FAMILY` moved verbatim to `services/catalog.py` as single source; router re-imports and keeps the `_primary_families` alias. `_filter_rows` consumes precomputed values with exact on-the-fly fallback for synthetic rows. Internal keys never leak (explicit 18-key `_row_to_item` projection, tested).

## Verification evidence

| Check | Result |
|---|---|
| Golden parity `test_golden_parity.py` | **25/25 passed**, fixture `backend/tests/fixtures/golden_parity.json` unchanged (Stage B diff 0 lines) |
| Full backend suite | **95 passed** (84 pre-existing + 11 new in `backend/tests/test_stage_b_c3_c4.py`) under `PYTHONHASHSEED=0` + workspace SQLite |
| Ruff `backend/app` + Stage B tests | clean |
| C3 oracle tests | all 4,559 rows vs verbatim original-algorithm reference (8 cases), synthetic fallback, mixed rows, precomputed identity, zero leakage |
| C4 tests | byte-identical order/ties vs reference sort, fresh-dict isolation, synthetic bypass, version/length invalidation, empty catalog |
| Independent audit @8864370 | Git PASS, C4 PASS, C3 PASS (latent mutation warning), Scope PASS; no fix applied |
| Unset-seed probe (pre-existing) | `test_state2_warm_feature_based` fails 4/4 fresh processes without `PYTHONHASHSEED=0`, passes 5/5 with it — root cause in `feature_based` set iteration, untouched by Stage B (see Q3) |

Parity-run environment note: local runs use a workspace-local SQLite `DATABASE_URL` + `PYTHONHASHSEED=0` + `PYTHONPATH=backend` because temp-dir SQLite fails under this venv/agentenv host; CI on Linux runners uses temp dirs unaffected.

## Measured effect

In-process microbenchmarks (N=80 median; before measured via git-stash bridge):

| Path | Before | After | Effect |
|---|---|---|---|
| `_filter_rows family=amber` | 20.12 ms | 0.78 ms | ~26x |
| `_filter_rows q=oud` | 39.54 ms | 13.20 ms | ~3.0x |
| `_filter_rows brand=byredo q=vanilla` | 15.84 ms | 0.60 ms | ~26x |
| `_filter_rows` no filters | 16.17 ms | 0.87 ms | ~19x |
| `PopularityService.get_top(12)` | 0.85 ms | 0.006 ms | ~140x |

> Retention note (Q4): the original temp microbench scripts were not retained. The precise figures above are therefore **historical, non-reproducible measurements** unless re-derived with the now-tracked `.planning/phases/04-evidence-driven-optimization/scripts/bench_c3_c4_micro.py` (see addendum in `04-BASELINES.md`). The cProfile evidence (preserved in `evidence/backend_baseline.json` / `backend_after.json`) independently substantiates the mechanism: catalog filter 10x cumtime 1.800s → 0.042s (`_as_list` 182,360 calls eliminated); popularity `get_top` 30x 0.168s → 0.001s.

Full-harness HTTP medians are TestClient/FastAPI-overhead dominated and are **not** claimed as C3/C4 gains (see `04-BASELINES.md` honest limitation). Memory: tracemalloc peak 74,802,916 B → 83,076,365 B (**+7.89 MiB**, inside the 10 MiB stop/revert budget); RSS ~194 MB → ~212 MB is the explicit precompute cost. Import one-time cost rose 4.7s → 6.2s. Win32 capped run still `applied=false` (ERROR_BAD_LENGTH 24 on this build) — unchanged, not Render-equivalent.

## Owner dispositions Q1–Q4 (2026-12-15)

### Q1 — C3 catalog immutability: ACCEPT
Hydrated catalog rows are treated as immutable after hydration. All production mutations occur inside `_hydrate` itself; no external/internal mutation path exists (`force_reload` has no production callers; reload re-hydrates fresh dicts and bumps the version, invalidating C4 + router cache). The invariant will be documented in the `_hydrate` docstring **during the next authorized edit** — no defensive implementation change is required, and none was made by this record.

### Q2 — C4 canonical-load side effect: ACCEPT
Current implementation retained. Production callers are only `dispatcher.py:167` (ANONYMOUS) and `:191` (fallback), both passing `self._catalog`, which in production wiring **is** the canonical `get_catalog()` list. Custom/synthetic catalogs occur only in tests. The `get_catalog()` identity check forces the one-time catalog load on a hypothetical synthetic-first call — recorded as an acceptable limitation and a possible future micro-optimization (memoize the canonical reference). No code change.

### Q3 — PYTHONHASHSEED: OPTION (A) SELECTED AND IMPLEMENTED (`8ba1d2a55397f69f4654c7d40d67b277afed7536`)
Owner selected: set `PYTHONHASHSEED: "0"` in the backend CI job. Golden parity assertions stay exact; tests are **not** made order-insensitive; `feature_based.py` and recommendation ordering are **not** modified. CI determinism does **not** establish production-process determinism — production processes run with randomized hash seeds, so State2 warm output order can vary between restarts; this is accepted current behavior, and any application-level deterministic-ordering fix is a separate proposal requiring product-semantic review. The minimal CI-only diff and verification plan are recorded in `04-VERIFICATION.md` §Q3. **Implemented** in commit `8ba1d2a55397f69f4654c7d40d67b277afed7536` (`fix(ci): stabilize backend pytest hash ordering`, 1 file/1 insertion) after separate owner authorization, and **verified locally**: full backend suite 95 passed under `PYTHONHASHSEED=0` (golden parity 25/25), workflow YAML/env inspected, diff confined to the single line with `DATABASE_URL` unchanged. Seed `1` was probed and rejected — deterministic but incompatible with the seed-0-captured golden fixture (5/5 fresh-process failures); owner selected Option 1 (seed `0`). **GitHub Actions confirmation on the Phase 4 PR is still pending and is not claimed here.**

### Q4 — Evidence retention: ACCEPT WITH ADDENDUM (executed)
The committed harness was re-run twice at `8864370` and both complete outputs retained under distinct names (`evidence/backend_after_addendum_a.json`, `backend_after_addendum_b.json`), with an env/method header recorded in `04-BASELINES.md` §Stage B addendum. Existing cProfile evidence preserved; historical baselines never overwritten. A reproducible microbenchmark is now tracked at `scripts/bench_c3_c4_micro.py` (`evidence/micro_addendum.json`, N=80 median at `8864370`: amber 0.703 ms, q=oud 13.219 ms, brand 0.618 ms, no-filter 0.934 ms, popularity 0.006 ms — consistent with the historical after figures). Historical precise before/after micro figures remain labeled non-reproducible measurements from deleted temp scripts.

## OPT traceability (summary; full table in 04-VERIFICATION.md)

- **OPT-01 — Satisfied (Stage A):** baselines captured before any optimization (`04-BASELINES.md` + `evidence/*.json`): backend cold/warm latency, memory (RSS vs tracemalloc distinguished), CI duration, frontend bundles, live probe.
- **OPT-02 — Satisfied for C3 and C4:** each had a measured profile problem and before/after proof with parity + full suite green. No other candidate was landed, so no other OPT-02 claim is made.
- **OPT-03 — Discharged by non-action, pending Stage D:** frontend optimizations were not authorized (F1/F2/F3 deferred for lack of reliable measurements); the 80s cold-start retry contract is unchanged. A frontend optimization claim remains open until/unless a future authorized stage lands one with measurement.
- **OPT-04 — Satisfied:** no product-semantics change (3-state dispatcher, quiz precedence, explanations untouched); golden parity fixture unchanged; no PROJECT.md decision needed because no semantic change was made.

## Rollback

```
git checkout -- backend/app/services/popularity.py                                    # reverts C4 alone
git checkout -- backend/app/services/catalog.py backend/app/routers/catalog.py        # reverts C3 alone
```

The golden fixture was never edited and needs no restore.

## Constraints honored

No frontend edits, no merge, no push, no deploy in Stage B. `main` remains at `b80b23b`. Pre-existing untracked files untouched. Deferred: C1 (only if incremental benefit demonstrated), C2 (only if duplicate dispatcher proven material), C5 rejected (measured ~0.4–1.2 ms/call), C6 + F1/F2/F3 not authorized.
