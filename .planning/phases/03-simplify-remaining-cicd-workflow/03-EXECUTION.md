# Phase 03 Execution Record — Simplify remaining CI/CD workflow

**Base reconciled against:** `origin/main` `c688dcfabe7834925eed01df0fddd72a57e25fc7`  
**Execution branch:** `feat/phase-3-03-01-classifier` (clean branch off `origin/main`; supersedes draft branch `feat/phase-3-cicd-simplification`)  
**Merge / deploy authorization:** `merge_to_main=false`, `production_deploy=false` (`.planning/config.json`) — Plan `03-01` executes and validates locally on branch without merging or deploying; `03-02` remains gated on explicit owner integration authorization.  
**D-20 operational record:** Run `49254048299` (push to `main` `2026-12-14T09:25:46Z`, `head_sha=c688dcfabe7834925eed01df0fddd72a57e25fc7`) verified live via `gh api`: `status=completed`, `conclusion=cancelled` (owner cancellation authorization granted 2026-12-14; closed, no pending action).

---

## Plan 03-01 — D-13 Baseline (Captured Before Edits on Unmodified `origin/main`)

### Fixed Counting Rule (D-13)
- **Lines:** PowerShell `(Get-Content .github/workflows/ci-cd.yml).Count` (counts all lines including blank/trailing lines; excludes `git show | Measure-Object` discrepancies).
- **Jobs:** Top-level keys under `jobs:` in `.github/workflows/ci-cd.yml`.
- **Named steps:** Lines matching `^\s*- name:`.
- **Uses-only steps:** Lines matching `^\s*- uses:` (total steps = named steps + uses-only steps).
- **Duplicated setup blocks:** Count of `actions/setup-python@` occurrences and `pip install` occurrences across `.github/workflows/ci-cd.yml` jobs.

### Baseline Measurements (`origin/main` `c688dcf`)

| Metric | Baseline Value | Details |
|---|---|---|
| `.github/workflows/ci-cd.yml` total lines | **508** | 88 comment-only lines (`^\s*#`), 18 blank lines (`^\s*$`), 402 code lines |
| Jobs (`7`) | **7** | `changes`, `backend`, `frontend`, `e2e`, `deploy-backend`, `deploy-frontend`, `smoke` |
| Named steps (`^\s*- name:`) | **23** | Across the 7 jobs |
| Uses-only steps (`^\s*- uses:`) | **10** | Across the 7 jobs (total steps = **33**) |
| `actions/setup-python@` blocks | **2** | 1 in `backend`, 1 in `e2e` |
| `pip install` occurrences | **3** | 2 in `backend` (`python -m pip install --upgrade pip`, `pip install -e ".[dev]"`), 1 in `e2e` (`pip install -r requirements.txt`) |
| `.github/workflows/visual-snapshots.yml` | **83 lines** | `python-version: "3.11"` at line 62 (drift vs `"3.11.18"` in `ci-cd.yml` and `render.yaml`) |
| Classifier test suite (`test-classify-changes.sh`) | **29 passed, 0 failed** | Two-output (`backend=`/`frontend=`) contract; includes 3 push-forcing assertions |
| Docker files on `main` | Present (untouched in 03-01) | `backend/Dockerfile` (46 lines), root `.dockerignore` (55 lines); `backend/.dockerignore` does not exist |
| Visual regression baselines on `main` | **0 committed** | `git ls-files frontend/tests/visual-regression.spec.ts-snapshots` is empty; only `frontend/tests/visual-regression.spec.ts` exists on `main` |

### Comparable Push Wall-Clock Reference (Evidence Only — D-13)
- **Run ID:** `49231938711` (last green `push` to `main`, `2026-12-14`, verified via `gh api`):
  - `Classify changed paths` (`changes`): `07:02:58Z`–`07:03:14Z` (~16s)
  - `Backend (pytest + Ruff)` (`backend`): `07:03:16Z`–`07:03:45Z` (~29s)
  - `Frontend (lint + type-check + OpenNext build)` (`frontend`): `07:03:17Z`–`07:05:14Z` (~117s)
  - `Frontend e2e (blocking, isolated local backend)` (`e2e`): skipped on push (`07:05:14Z`–`07:05:15Z`)
  - `Deploy backend (Render, exact SHA, completion-gated)` (`deploy-backend`): `07:28:21Z`–`07:29:56Z` (~95s active; ~23m gap before `started_at` due to Production approval wait / Render queue)
  - `Deploy frontend (Cloudflare Workers)` (`deploy-frontend`): `07:30:49Z`–`07:31:53Z` (~64s)
  - `Post-deploy verification` (`smoke`): `07:31:57Z`–`07:32:02Z` (~5s)
  - **Note:** End-to-end wall-clock (~29m from `07:02:58Z` to `07:32:02Z`) is queue/approval-dominated rather than CI compute-dominated.

---

## Plan 03-01 — Task 4b Gating Truth Table (Written Before `ci-cd.yml` Edits)

### Job `needs:` & `if:` Design (Failure-vs-Skip Distinction)
- `changes`: runs on `pull_request` and `push` (`if: github.event_name != 'workflow_dispatch'`). Emits `backend_validate`, `frontend_validate`, `backend_deploy`, `frontend_deploy`, `blocked_unknown`. If `blocked_unknown == 'true'`, the immediate guard step logs offending paths and exits 1 (failing `changes` before any downstream job runs).
- `backend`: `needs: changes`, `if: needs.changes.outputs.backend_validate == 'true'` (no `always()`, so `changes` failure skips it).
- `frontend`: `needs: changes`, `if: needs.changes.outputs.frontend_validate == 'true'` (no `always()`, so `changes` failure skips it).
- `e2e`: `needs: [changes, backend, frontend]`, `if: always() && !cancelled() && github.event_name == 'pull_request' && needs.changes.result == 'success' && (needs.changes.outputs.frontend_validate == 'true' || needs.changes.outputs.backend_validate == 'true') && needs.backend.result != 'failure' && needs.backend.result != 'cancelled' && needs.frontend.result != 'failure' && needs.frontend.result != 'cancelled'`.
- `deploy-backend`: `needs: [changes, backend, frontend]`, `if: always() && !cancelled() && github.event_name == 'push' && github.ref == 'refs/heads/main' && needs.changes.result == 'success' && needs.changes.outputs.blocked_unknown != 'true' && needs.changes.outputs.backend_deploy == 'true' && needs.backend.result == 'success' && needs.frontend.result != 'failure' && needs.frontend.result != 'cancelled'`.
  - Why: On `backend-only`, `frontend` is `skipped` (`!= 'failure'` / `'cancelled'`), so `deploy-backend` still runs once `backend` succeeds. On `both-layers`, a `frontend` validation failure still blocks `deploy-backend`. On `backend-only` validation failure, `needs.backend.result == 'success'` is false -> `deploy-backend` skips and the run FAILS.
- `deploy-frontend`: `needs: [changes, backend, frontend, deploy-backend]`, `if: always() && !cancelled() && github.event_name == 'push' && github.ref == 'refs/heads/main' && needs.changes.result == 'success' && needs.changes.outputs.blocked_unknown != 'true' && needs.changes.outputs.frontend_deploy == 'true' && needs.frontend.result == 'success' && needs.backend.result != 'failure' && needs.backend.result != 'cancelled' && (needs.deploy-backend.result == 'success' || needs.deploy-backend.result == 'skipped')`.
  - Why: On `frontend-only`, `deploy-backend` is `skipped` and `backend` is `skipped`, so `deploy-frontend` runs once `frontend` succeeds. On `both-layers`, `deploy-frontend` runs only after `deploy-backend` succeeds. A `backend` validation failure (`needs.backend.result == 'failure'`) causes `deploy-backend` to skip, and `needs.backend.result != 'failure'` prevents `skipped` from masking the failed backend validation!
- `smoke`: `needs: [changes, backend, frontend, deploy-backend, deploy-frontend]`, `if: always() && !cancelled() && github.event_name == 'push' && github.ref == 'refs/heads/main' && needs.changes.result == 'success' && needs.changes.outputs.blocked_unknown != 'true' && (needs.changes.outputs.backend_deploy == 'true' || needs.changes.outputs.frontend_deploy == 'true') && needs.backend.result != 'failure' && needs.backend.result != 'cancelled' && needs.frontend.result != 'failure' && needs.frontend.result != 'cancelled' && needs.deploy-backend.result != 'failure' && needs.deploy-backend.result != 'cancelled' && needs.deploy-frontend.result != 'failure' && needs.deploy-frontend.result != 'cancelled' && (needs.deploy-backend.result == 'success' || needs.deploy-frontend.result == 'success')`.
  - Why: Runs after `deploy-backend` on backend-only, after `deploy-frontend` on frontend-only, and after both on both-layers; skips whenever neither deploy ran or any validation/deploy failed or was cancelled.

### Full Truth Table (6 Required Push Rows + Supplements + Failure & PR Rows)

| Row (Event + Diff) | `bv` | `fv` | `bd` | `fd` | `bu` | `changes` | `backend` | `frontend` | `e2e` | `deploy-backend` | `deploy-frontend` | `smoke` | Run Outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **1. `push` docs-only** (`docs/**`, `*.md`, `*.mdx`) | `false` | `false` | `false` | `false` | `false` | PASS | SKIP | SKIP | SKIP | SKIP | SKIP | SKIP | **PASS** (no deploy) |
| **2. `push` CI-only** (`.github/workflows/*`, `.github/scripts/*`, `.gitignore`) | `true` | `true` | `false` | `false` | `false` | PASS | RUN | RUN | SKIP | SKIP | SKIP | SKIP | **PASS** if validate OK (no deploy) |
| **3. `push` backend-only** (`backend/**`, `render.yaml`) — validate OK | `true` | `false` | `true` | `false` | `false` | PASS | RUN | SKIP | SKIP | **RUN** | SKIP | **RUN** | **PASS** (backend + smoke only) |
| **3b. `push` backend-only — `backend` validate FAILS** | `true` | `false` | `true` | `false` | `false` | PASS | **FAIL** | SKIP | SKIP | **SKIP** | **SKIP** | **SKIP** | **FAIL** (no deploy; `frontend` skipped does not mask failure) |
| **4. `push` frontend-only** (`frontend/**`) — validate OK | `false` | `true` | `false` | `true` | `false` | PASS | SKIP | RUN | SKIP | SKIP | **RUN** (after skipped `deploy-backend`) | **RUN** | **PASS** (frontend + smoke only) |
| **4b. `push` frontend-only — `frontend` validate FAILS** | `false` | `true` | `false` | `true` | `false` | PASS | SKIP | **FAIL** | SKIP | SKIP | **SKIP** | **SKIP** | **FAIL** (no deploy) |
| **5. `push` both-layers** (`backend/**` + `frontend/**`) — all OK | `true` | `true` | `true` | `true` | `false` | PASS | RUN | RUN | SKIP | **RUN** | **RUN** (strictly after `deploy-backend` success) | **RUN** | **PASS** (backend -> frontend -> smoke) |
| **5b. `push` both-layers — `backend` validate FAILS** | `true` | `true` | `true` | `true` | `false` | PASS | **FAIL** | RUN/OK | SKIP | **SKIP** | **SKIP** (`needs.backend.result != 'failure'` blocks despite skipped `deploy-backend`) | **SKIP** | **FAIL** |
| **5c. `push` both-layers — `deploy-backend` FAILS** | `true` | `true` | `true` | `true` | `false` | PASS | RUN | RUN | SKIP | **FAIL** | **SKIP** | **SKIP** | **FAIL** |
| **6. `push` unknown/malformed path** (`new-area/x`, bad `R` line, unknown status) | `true` | `true` | `false` | `false` | `true` | **FAIL** (guard logs offending paths & exits 1) | SKIP | SKIP | SKIP | **SKIP** | **SKIP** | **SKIP** | **FAIL** (loudly blocked before any deploy) |
| **7. `push` Docker files** (`D`/`M`/`A` `backend/Dockerfile` + `.dockerignore`) | `true` | `true` (`.dockerignore`) / `false` (`Dockerfile` alone) | `false` | `false` | `false` | PASS | RUN | RUN (`.dockerignore`) / SKIP (`Dockerfile` alone) | SKIP | SKIP | SKIP | SKIP | **PASS** (validate-only; rollback-safe) |
| **8. `push` empty diff** | `false` | `false` | `false` | `false` | `false` | PASS | SKIP | SKIP | SKIP | SKIP | SKIP | SKIP | **PASS** (no deploy) |
| **9a. `pull_request` docs-only** | `false` | `false` | `false` | `false` | `false` | PASS | SKIP | SKIP | SKIP | SKIP | SKIP | SKIP | **PASS** (never deploys) |
| **9b. `pull_request` backend-only** | `true` | `false` | `true` | `false` | `false` | PASS | RUN | SKIP | **RUN** | SKIP | SKIP | SKIP | **PASS** (PR validate-only; never deploys) |
| **9c. `pull_request` frontend-only** | `false` | `true` | `false` | `true` | `false` | PASS | SKIP | RUN | **RUN** | SKIP | SKIP | SKIP | **PASS** (PR validate-only; never deploys) |
| **9d. `pull_request` unknown path** | `true` | `true` | `false` | `false` | `true` | **FAIL** | SKIP | SKIP | SKIP | SKIP | SKIP | SKIP | **FAIL** |

*(Legend: `bv`=`backend_validate`, `fv`=`frontend_validate`, `bd`=`backend_deploy`, `fd`=`frontend_deploy`, `bu`=`blocked_unknown`. All `push` deploys on `main` additionally pass through the existing `Production` environment `branch_policy` + `required_reviewers` human approval gate.)*

---

## Plan 03-01 — Task 6 Visual Regression & Pin Alignment Record

- `.github/workflows/visual-snapshots.yml`: updated `python-version: "3.11"` (line 62 on `origin/main`) to `"3.11.18"`, and updated the header comments to remove the false `ci-cd.yml` `` `visual-regression` job `` / `compare-only CI job` references.
- `.github/workflows/ci-cd.yml`: deleted the false 4-line `e2e` comment claiming a `visual-regression` job existed below; kept `e2e` running `npm run test:e2e:functional` (`--grep-invert "Visual regression"`).
- **18-baseline gate (D-01):** `git ls-files frontend/tests/visual-regression.spec.ts-snapshots` returns empty (only gitignored local `*-chromium-win32.png` files exist on disk; zero Linux baselines are committed on `main`). Per D-01, no blocking visual comparison step was added to ordinary CI and `--update-snapshots` never enters `ci-cd.yml`. Enabling blocking visual comparison remains a follow-up owner action: run `visual-snapshots.yml` (`workflow_dispatch`), download and manually inspect all 18 generated `*-chromium-linux.png` baselines, commit them under `frontend/tests/visual-regression.spec.ts-snapshots/`, and only then wire compare-only verification.

---

## Plan 03-01 — Task 7 After-Measurements & D-14 Pass Audit

### Before vs. After Measurements (Same Fixed Counting Rule)

| Metric | Before (`origin/main` `c688dcf`) | After (`03-01` on `feat/phase-3-03-01-classifier`) | Delta |
|---|---:|---:|---:|
| `.github/workflows/ci-cd.yml` total lines | 508 | **485** | **-23** |
| Comment-only lines (`^\s*#`) | 88 | 32 | -56 |
| Blank lines (`^\s*$`) | 18 | 17 | -1 |
| Code lines | 402 | 436 | +34 |
| Jobs (`jobs:` top-level keys) | 7 | **7** | 0 |
| Named steps (`^\s*- name:`) | 23 | **25** | +2 (`Guard against unknown paths`, `Dependency & Python-pin parity check`) |
| Uses-only steps (`^\s*- uses:`) | 10 | **10** | 0 |
| Total steps | 33 | **35** | +2 |
| `actions/setup-python@` blocks | 2 | **2** | 0 |
| `pip install` occurrences | 3 | **3** | 0 |
| `.github/workflows/visual-snapshots.yml` pin | `"3.11"` | **`"3.11.18"`** | Aligned |
| Classifier tests (`test-classify-changes.sh`) | 29 passed, 0 failed | **52 passed, 0 failed** | +23 cases |
| Parity + pin tests (`test-deps-parity.sh`) | N/A | **14 passed, 0 failed** | New |
| Live repo parity check (`check-deps-parity.sh`) | Fails on `3.11` drift | **PASS** (12 runtime deps + 3 workflow pins = `3.11.18`) | Green |

### D-14 Pass Bar Verdict (Line-by-Line)
- **(a) Strictly fewer than 508 lines:** **PASS** (`485 < 508`, achieved solely via truthful comment/whitespace trimming and dropping obsolete `EVENT_NAME` env wiring — zero steps, jobs, or checks removed).
- **(b) All 7 jobs present with same blocking semantics:** **PASS** (`changes`, `backend`, `frontend`, `e2e`, `deploy-backend`, `deploy-frontend`, `smoke` all preserved; `e2e`, `backend`, `frontend`, `deploy-backend`, `deploy-frontend`, `smoke` retain blocking semantics plus explicit failure-vs-skip guards).
- **(c) Duplicated setup blocks NOT increased vs baseline:** **PASS** (`actions/setup-python@` = 2 -> 2; `pip install` = 3 -> 3; separate `pip install -e ".[dev]"` and `pip install -r requirements.txt` paths preserved per D-09).
- **(d) Preserved coverage/blocking behavior demonstrated:** **PASS** (local YAML parse OK on both workflows; classifier 52/52; parity/pin 14/14 + live check PASS; invariant greps verified; live GitHub Actions workflow execution on the new branch is `NOT-RUN` until owner authorizes integration).

### Invariant Audit (`ci-cd.yml` after edits)
- PR validate-only (`e2e` `github.event_name == 'pull_request'`, deploy/smoke `github.event_name == 'push' && github.ref == 'refs/heads/main'`): **Preserved**
- Exact-SHA Render hook (`ref=${TARGET_SHA}` where `TARGET_SHA="${{ github.sha }}"`) and `commit.id` poll equality (`commit_id != TARGET_SHA`): **Preserved**
- Main freshness check (`head_sha != "${{ github.sha }}"`): **Preserved**
- Non-cancellable production concurrency (`cancel-in-progress: ${{ github.event_name == 'pull_request' }}`): **Preserved**
- `environment: Production` on `deploy-backend` (line 248) and `deploy-frontend` (line 402): **Preserved**
- Timeouts (`5`, `20`, `20`, `30`, `45`, `15`, `15`): **Preserved**
- False `visual-regression job` comments / `--update-snapshots` / `docker` or `buildx` references in `ci-cd.yml`: **0 hits**
- Docker files (`backend/Dockerfile`, root `.dockerignore`): **Untouched and present** (deferred to `03-02` after owner checkpoint)
- Wall-clock post-change run: **None yet** (evidence-only per D-13; no push/merge/deploy performed in `03-01`).


