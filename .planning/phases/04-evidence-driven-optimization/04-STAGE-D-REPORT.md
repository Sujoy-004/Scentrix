# Phase 4 Stage D — Production Release Verification Report

**Released commit:** `2ba70d115e506094031368602b4792576bc9721a`
**main before:** `b80b23bfa72e2f9c6464924a0ba25993889bb848` → **main after:** `2ba70d1...` (fast-forward, 10 commits, no force-push)
**Owner authorization:** explicit final authorization (direct push to main, Production gate approval, deployment, Stage D verification). This report is `.planning/` documentation only; the live production code is exactly `2ba70d1`.

## Deployment chain (actual)

| Item | Result |
|---|---|
| PR #7 | OPEN → auto-MERGED by the main push (mergeCommit `2ba70d1`, 2026-12-15T11:32:26Z). It served its review/CI purpose; no second PR created. |
| Main Actions run | [49530271311](https://github.com/Sujoy-004/Scentrix/actions/runs/49530271311) `push` @ `2ba70d1` — **completed / success** |
| Jobs | Classify ✅, Backend (pytest+Ruff) ✅, Frontend (lint/type-check/OpenNext build) ✅; Frontend e2e skipped (push event, by design) |
| Production gate | `environment: Production` (id 16377221717, reviewer Sujoy-004) — **approved by owner-authorized API call** for deployment 8565838235 @ `2ba70d1` / `main`; freshness check passed (SHA still main HEAD). Protection rules unchanged (not disabled/weakened). |
| Deploy backend | ✅ Render deploy hook 200, deploy ID `dep-dcgibnsipgvc73fng8pg`, service `srv-dbc4149srm7s739jc660`, polls `build_in_progress → update_in_progress → live`, **live commit `2ba70d1`** |
| Post-deploy verification | ✅ backend health attempt 1 OK (`postgresql`, `database_ready:true`, `gs_embeddings.initialized:true`), frontend reachable, CORS preflight OK for `https://scentrix.iamsujoy004.workers.dev` |
| Deploy frontend | **Skipped by design** — `frontend/` diff `b80b23b..2ba70d1` is empty, so `frontend_deploy=false` in `ci-cd.yml`. No new Cloudflare Worker deploy occurred or was forced; the existing Worker already serves the identical frontend source. Frontend verified live below instead. |

## Stage D production probes (read-only, low-frequency)

Method: tracked `scripts/probe_live.py`, N=3, pacing 1.25s, sequential urllib, no quiz-session start, no load. Evidence: `evidence/live_stage_d.json` (generated 2026-12-15T11:39:56Z) vs baseline `evidence/live_baseline.json` (2026-12-15T07:47:58Z, pre-release `b80b23b` backend). Note the baseline api_health median included one 32.9s cold-wake sample; Stage D had **no cold-wake sample** (all warm), so health comparisons are warm-to-warm in effect for samples 2–3.

| Target | Before median (ms) | After median (ms) | After p95 | Status | Reading |
|---|---|---|---|---|---|
| api_health | 491.8 (cold-wake inflated) | 324.8 | 450.6 | 200 | Warm; no cold sample this run |
| api_catalog20 | 429.3 | 389.4 | 624.7 | 200 | Within run noise (±~30%) |
| api_detail_probe | 392.2 | 360.6 | 774.3 | 200 | Within noise |
| api_reco_state0 | 387.1 | 395.6 | 762.5 | 200 | Within noise |
| api_reco_state1 | 603.5 | 531.9 | 546.4 | 200 | Within noise |
| api_reco_state2 | 486.8 | 450.3 | 451.2 | 200 | Within noise; **no production improvement claimed** |
| front_home | 1621.8 | 1363.3 | 2881.3 | 200 | Frontend code unchanged; worker/edge variance |
| front_families | 1104.3 | 778.8 | 3968.6 | 200 | High variance both runs |
| front_family_amber | 1325.8 | 5859.4 | 6271.9 | 200 | Slow samples; single recheck 3898.8ms / 200 |
| front_recommendations | 1085.4 | 1319.0 | 3427.5 | 200 | Within wide variance |
| front_detail_probe | 769.1 | timeout sample (n=2 valid) | — | 200 on recheck (1829.6ms) | One urllib read timeout in probe set; recheck OK |
| front_quiz_page (extra GET) | — | 1123.8 | — | 200 | Page loads; no session started |

**Honest conclusion:** production API medians are statistically indistinguishable from the pre-release baseline at N=3 (all within expected Render/edge run noise). Per `04-BASELINES.md`, HTTP-level C3/C4 gains were **not established** locally (TestClient-dominated) and are **not claimed** in production. The established gains remain the isolated profiling/microbenchmark results (catalog filter ~20.1→0.8ms, `get_top` ~0.85→0.006ms). Frontend latency variance (family/detail pages, private/no-cache SSR) is pre-existing and unchanged by this release because no frontend code changed.

## Integration checks

- Frontend pages served by the existing Cloudflare Worker returned 200 for home, families, family/amber, recommendations, detail and quiz (GET-only probes above).
- Backend health/catalog/detail/reco (State0/1/2 stateless POSTs) all 200 with expected payload shapes; embeddings initialized.
- CORS preflight from the workflow post-deploy check passed for the production frontend origin.
- The 10s warm / 80s cold retry-once contract lives in unchanged frontend code and was not modified by this release (no `frontend/src` diff). No browser-console sweep was performed in this pass; the earlier local browser timings + CI e2e (24/24 functional locally, PR-run e2e job ✅) are the console/network evidence on record.

## Preserved limitations (not concealed)

1. **Production State2 hash-order nondeterminism remains unresolved** (`feature_based.py` set iteration; only the CI test process is seed-stabilized).
2. **Win32 local cap never applied** (err 24 on build 22621); no Render-equivalent capped validation exists.
3. **No HTTP-level C3/C4 improvement established** — production medians within noise (above).
4. **OPT-03 frontend optimization open/deferred** — no frontend optimization landed.
5. **C3 memory increase documented**: tracemalloc peak +7.89 MiB, RSS ~+16.6 MiB locally.
6. **Frontend deploy job skipped** because frontend source is unchanged; "deployed frontend" = pre-existing Worker serving the same bytes. A forced redeploy was deliberately not performed.

## Final Phase 1–4 status

- **Phases 1–3:** previously completed and verified in their own rounds (unchanged by this release).
- **Phase 4:** Stage A ✅ baselines; Stage B C3/C4 ✅ CODE-COMPLETE + audited; CI seed ✅; **Stage D release executed** — main = `2ba70d1`, Render backend live at `2ba70d1`, frontend (unchanged source) verified 200s, Stage D probes documented here.
- **Open going forward:** OPT-03 (frontend), production `feature_based` determinism, and any future frontend redeploy (requires a `frontend/` change to trigger `deploy-frontend`).

**Completion criterion met:** updated application live on the public website, backend operational at the authorized commit, integration checks pass, Stage D documented. This Stage D report is committed as `.planning/` documentation on the release branch; pushing it to `main` would be a separate docs-only sync (the live code remains `2ba70d1` either way).
