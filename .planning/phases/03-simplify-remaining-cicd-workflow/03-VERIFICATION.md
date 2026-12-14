# Phase 3 Verification — Simplify remaining CI/CD workflow

**Date:** 2026-12-14  
**Base:** `origin/main` `c688dcfabe7834925eed01df0fddd72a57e25fc7`  
**Branch:** `feat/phase-3-03-01-classifier` (local validation only; **no merge, no push, no deploy performed**)  
**Evidence source:** Fresh execution outputs recorded in [03-EXECUTION.md](./03-EXECUTION.md) (all superseded draft claims removed).

## Requirement Status Summary

| Requirement | Status | Scope & Executed Evidence |
|---|---|---|
| **CICD-01** (Four-output classifier, unknown-path guard, parity check, truthful workflow) | **LOCAL-PASS** *(live CI run NOT-RUN pending integration)* | `.github/scripts/classify-changes.sh` implements D-05 four-output + `blocked_unknown` matrix (no `EVENT_NAME=push` override); `.github/scripts/test-classify-changes.sh` **52 passed, 0 failed**; `.github/scripts/check-deps-parity.sh` verifies 12 runtime deps (`pyproject.toml` vs `requirements.txt`, extras-sensitive) and `.github/scripts/test-deps-parity.sh` **14 passed, 0 failed**; `ci-cd.yml` & `visual-snapshots.yml` `yaml.safe_load` **OK**; 0 `visual-regression job` / `--update-snapshots` / `docker` hits in `ci-cd.yml`. |
| **CICD-02** (Gated deploy invariants + ordering preserved; failure-vs-skip safe) | **LOCAL-PASS** *(live CI run NOT-RUN pending integration)* | Task 4b truth table written before edits and matched to final `needs:`/`if:` expressions on `changes`, `backend`, `frontend`, `e2e`, `deploy-backend`, `deploy-frontend`, `smoke`; invariant greps confirm `ref=${TARGET_SHA}`, `commit.id == TARGET_SHA`, `head_sha != ${{ github.sha }}`, PR-only `cancel-in-progress`, `environment: Production` on both deploy jobs, separate `.[dev]` vs `requirements.txt` installs, and unchanged `timeout-minutes`. |
| **CICD-03** (`ci-cd.yml < 508`, Python pin `3.11.18` uniform + permanent assertion, D-14 pass bar) | **LOCAL-PASS** *(live CI run NOT-RUN pending integration)* | Fixed-rule counts in `03-EXECUTION.md`: **508 -> 485 lines** (`-23`), **7 -> 7 jobs**, **23 -> 25 named steps**, **10 -> 10 uses-only steps**, **2 -> 2 `setup-python`**, **3 -> 3 `pip install`**; `visual-snapshots.yml` aligned `"3.11"` -> `"3.11.18"`; `check-deps-parity.sh` live check passes (`3 workflow pin(s) match render.yaml PYTHON_VERSION='3.11.18'`). |
| **CICD-04** (`DEPLOYMENT.md` single-authority rewrite, `render.yaml` audit, separate Docker retirement) | **NOT-RUN** *(Plan 03-02 gated on owner Review Checkpoint)* | `03-02` has not started. `backend/Dockerfile` and root `.dockerignore` remain untouched on disk; `DEPLOYMENT.md` and `render.yaml` remain unmodified. |

## D-01..D-20 Verification Matrix

| Decision / Gate | Verdict | Evidence |
|---|---|---|
| D-01 Visual regression gate | **PASS (deferred gate recorded)** | 0 Linux baselines committed on `main`; no blocking visual compare added to `ci-cd.yml`; `--update-snapshots` absent; false comments removed; 18-baseline manual review gate documented in `03-EXECUTION.md`. |
| D-02..D-05, D-07 Classifier & D-05 matrix | **PASS (local suite)** | `test-classify-changes.sh` **52/52** covering push docs-only, empty diff, CI-only, shared plumbing, backend-only, frontend-only, both-layers, unknown/malformed (`blocked_unknown=true` + named paths), PR cases, renames, deletions. |
| D-04 `blocked_unknown` guard | **PASS (local + YAML)** | Guard step immediately follows `classify` in `changes` job (`exit 1` with `::error::Blocked unknown/malformed path(s): ${{ steps.classify.outputs.unknown_paths }}`), and downstream `always()` jobs require `needs.changes.result == 'success'`. |
| D-06 `render.yaml`-only row | **PASS (local suite)** | `push render.yaml-only` tested: `bv=true fv=false bd=true fd=false bu=false`. |
| D-08 Docker D/M/A rows | **PASS (local suite)** | Deletion (`D`), modification (`M`), and restoration (`A` rollback shape) tested individually and combined: validate-only, deploy-neither, `blocked_unknown=false`. |
| D-09..D-10 Separate installs + parity check | **PASS (local + live)** | `backend` keeps `pip install -e ".[dev]"`, `e2e` keeps `pip install -r requirements.txt`; `test-deps-parity.sh` **14/14** incl. `uvicorn[standard]` vs `uvicorn`, `pydantic[email]` vs `pydantic`, `python-jose[cryptography]`, specifiers, and `dev`/`ml` exclusions; live `check-deps-parity.sh` passes. |
| D-11 Pin `3.11.18` + permanent assertion | **PASS (local + live)** | `check-deps-parity.sh` asserts all 3 workflow pins (`ci-cd.yml` x2, `visual-snapshots.yml` x1) equal `render.yaml` `PYTHON_VERSION` (`3.11.18`); pin-drift fixture fails loudly. |
| D-12..D-14 `<508` + pass bar | **PASS** | `485 < 508` lines; 0 jobs removed; 0 steps removed (+2 new checks); `setup-python` (2) and `pip install` (3) not increased. |
| D-15..D-16 No composite/mega-job, invariants | **PASS** | 7 jobs preserved; diff audit shows only `if:`/`needs:`/`outputs:`/comments + 2 added steps changed. |
| D-17..D-18 Docs + Docker retirement | **NOT-RUN** | Held for `03-02` after owner Review Checkpoint authorization. `backend/Dockerfile` and `.dockerignore` verified present. |
| D-19 Ruleset / Production env untouched | **PASS** | No ruleset or environment settings edited; `environment: Production` preserved on both deploy jobs. |
| D-20 Run `49254048299` | **CLOSED** | Verified live via `gh api`: `status=completed`, `conclusion=cancelled`, `head_sha=c688dcfabe7834925eed01df0fddd72a57e25fc7` (owner cancellation authorization granted 2026-12-14). |
