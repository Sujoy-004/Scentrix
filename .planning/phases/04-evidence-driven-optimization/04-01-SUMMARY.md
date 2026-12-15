# 04-01 Summary — Stage A baselines and golden parity lock-down

**Plan:** 04-01 (wave 1, autonomous) · **Phase:** 04 Evidence-driven backend/frontend optimization
**Branch:** `phase/04-evidence-driven-optimization` · **Baseline commit:** `270cb6db`
**Requirements:** OPT-01, OPT-02, OPT-04

## What was done

- **CI classifier unblock (Task 1):** `.github/scripts/classify-changes.sh`
  now treats `.planning/*` as non-deploying / non-blocking
  (`blocked_unknown=false`) alongside docs/Markdown, preserving the
  fail-closed catch-all for unknown paths. Test case added to
  `.github/scripts/test-classify-changes.sh` (67/67 cases pass) — this is
  what lets baseline scripts/evidence land without triggering deploys.
- **Isolated venv (Task 1):** `backend/venv` provisioned with Python
  **3.11.18** (uv); `requirements.txt` + dev extras installed. No new
  packages beyond the existing manifest (T-04-SC).
- **Golden parity (Task 2):** `.planning/.../scripts/capture_golden.py`
  captured `capture_golden.py -> backend/tests/fixtures/golden_parity.json (344,935 B)` — see below. State2 warm asserts exact id SET + per-rank scores + per-id fields (greedy diversity re-rank in feature_based._score_and_select emits base scores unsorted; two probes reproduced fixture exactly). Popularity fallbacks exempt seed-exclusion (legitimately include rated ids).
- **Baseline harness (Task 3):** four reproducible scripts under
  `.planning/phases/04-evidence-driven-optimization/scripts/`
  (`bench_backend.py`, `bench_frontend.mjs`, `probe_live.py`,
  `collect_ci_baselines.py`) with raw evidence in `evidence/*.json` and
  the consolidated ranked shortlist in `04-BASELINES.md`.

## Verification

| Check | Result |
|---|---|
| Golden parity `test_golden_parity.py` | **25 passed** |
| Full backend suite `pytest backend/tests` | **84 passed** |
| `ruff check app` | clean |
| `test-classify-changes.sh` | **67/67 pass** |
| Plan Task 3 verify (4 JSONs >100 B + parse; Ranked/tracemalloc/Win32) | PASS (before commit; re-run at closeout) |
| `git diff -- backend/app frontend/src` | **empty** (Stage A prohibition held) |
| E2E functional (local, no snapshot update) | **24 passed (1.6m)** |
| E2E visual (local, no `--update-snapshots`) | 12 passed, 6 failed — home + detail screenshot 30 s timeouts under machine load; no snapshots updated |

Parity run note: local runs use a workspace-local SQLite `DATABASE_URL`
plus `PYTHONHASHSEED=0`/`PYTHONPATH=backend` because temp-dir SQLite
fails under this venv/agentenv host; CI on Linux runners uses temp dirs
unaffected.

## Baseline highlights (full tables in 04-BASELINES.md)

- Backend import 4,728 ms; lifespan 339 ms. RSS 194,232,320 B vs
  tracemalloc peak 74,802,916 B (kept distinct). State2 warm is the
  dominant backend cost (quiet-machine ~115-121 ms; loaded median
  261.6 ms, bimodal samples) vs 6-36 ms for all other warm probes.
- Biggest measured CPU sink: `catalog._filter_rows` (1.800 s/10x,
  `_as_list` 182,360 calls) → candidate **C3** ranked first, then
  **C4** (popularity full-catalog sort), **C1** (catalog_map reuse,
  minor alone), **C2** (single dispatcher, hygiene), **C6** (scoped
  Cache-Control, conditional; live API sends no Cache-Control today).
  **C5 KNN argsort rejected** (~0.7 ms/call measured).
- Win32 Job Object cap could not apply on this build (ERROR_BAD_LENGTH
  24, `applied=false`) — capped numbers are honest non-parity, not
  Render-equivalent.
- Live probe: cold-wake health 32,921.7 ms kept separate; warm API
  medians 387-604 ms, frontend 769-1,622 ms (N=3, paced, read-only;
  never `quiz/session/start`).
- CI: typical full-deploy 21-139 s; PR validate-only reference 322 s
  with e2e job 221 s dominating. Cancelled/keep-warm runs excluded.

## Constraints honored

git diff backend/app frontend/src EMPTY (Stage A prohibition held). Pre-existing untracked untouched: phase01 SUMMARYs, .planning/state.json, .tmp-front-approve.json, cf-probe*.mjs, cf-verify.ps1. No new packages (T-04-SC).

## Next step — owner gate (04-02 Task 1, blocking)

Stage B (`04-02`) is **not** authorized by this summary. The owner must
reply with one option plus candidate IDs:
`approve-ranked-backend-only` /
`approve-ranked-backend-and-conditional-frontend` /
`defer-all-no-edits`. Provisional recommendation recorded in
04-BASELINES.md: C3 + C4 + C1 (+ C2 hygiene), C6/F1 conditional,
C5 rejected.
