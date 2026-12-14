# Phase 3: Simplify remaining CI/CD workflow - Context

**Gathered:** 2026-12-14
**Status:** Ready for planning (planning/documentation only; implementation awaits separate owner authorization)
**Reconciled against:** origin/main c688dcfabe7834925eed01df0fddd72a57e25fc7

<domain>
## Phase Boundary

Simplify the remaining post-Docker CI/CD surface on main: separate validation classification from deployment classification so documentation-only and CI/workflow-only changes never trigger application deployments, keep runtime/development Python installs separate behind a tested parity guard, align Python pins, fix documentation drift, and retire backend/Dockerfile plus root .dockerignore in an independently reversible commit. All exact-SHA deployment, backend-before-frontend ordering (when both services change), production concurrency, PR validate-only, and Production approval invariants are preserved. No implementation, baseline generation, commit, push, merge, workflow cancellation/approval, deployment, or infrastructure change is authorized by this context document.

</domain>

<step0>
## Step 0 Reconciliation (main truth, verified read-only 2026-12-14)

- origin/main HEAD: c688dcfabe7834925eed01df0fddd72a57e25fc7 (owner-supplied HEAD matches remote).
- Branch feat/phase-3-cicd-simplification is NOT authoritative: prior Phase 3 commits (c161705, 28cb490, 1a8c8b2, 2905456) exist only on that branch and are NOT authoritative. Reconcile against main before reusing anything; do not blindly reuse prior Phase 3 work.
- backend/Dockerfile EXISTS on main. Root .dockerignore EXISTS on main. backend/.dockerignore does NOT exist (do not invent or target it).
- .github/workflows/visual-snapshots.yml on main pins Python 3.11 (drift vs 3.11.18 elsewhere) - align per D-11.
- No visual-regression snapshot directory exists in the main Git tree (only frontend/tests/visual-regression.spec.ts). The 18 expected baselines do NOT currently exist on main.
- .github/workflows/ci-cd.yml on main: 508 lines, 7 jobs (changes, backend, frontend, e2e, deploy-backend, deploy-frontend, smoke), approx. 33-34 steps depending on counting convention. This is the CICD-03 baseline.
- render.yaml on main is the native Python runtime (rootDir backend, pip install -r requirements.txt, autoDeployTrigger off). Blueprint Auto Sync is disabled: see D-06 note on semantic render.yaml changes.

</step0>

<decisions>
## Implementation Decisions

### Visual regression (P3-D01)
- **D-01:** Blocking visual comparison, but FIRST generate and manually review all 18 expected baselines (they do not exist on main). Integrate comparison into the existing E2E job if feasible. Never auto-update snapshots in ordinary CI; baseline regeneration stays manual (visual-snapshots.yml). Fix the inaccurate in-workflow comments claiming a visual-regression job already exists (ci-cd.yml lines ~268-271 on the prior branch; verify exact lines on main at implementation Step 0).

### Deployment classification (P3-D02, P3-D05, P3-D06 + owner reqs 1-7)
- **D-02:** CI/workflow-only pushes validate BOTH layers and deploy NEITHER.
- **D-03:** Unknown/ambiguous paths fail loudly and BLOCK deployment. Known shared application paths must be classified explicitly (no silent deploy-everything, no silent deploy-nothing).
- **D-04:** Classifier emits FOUR independent outputs - backend validation, frontend validation, backend deployment, frontend deployment - plus an unknown-path release guard (blocked_unknown style output/guard job that fails the run and names the offending paths).
- **D-05:** Decision matrix on push to main: docs-only -> validate neither, deploy neither; CI-only -> validate both, deploy neither; backend-only -> deploy backend only (no unnecessary frontend redeploy); frontend-only -> deploy frontend only (must work when backend deployment is intentionally skipped); both -> backend first, then frontend; shared / unknown -> validate both (fail-closed), deployment blocked by guard.
- **D-06:** Semantic render.yaml changes require explicit service-configuration reconciliation because Blueprint Auto Sync is disabled. Do NOT assume a Render Deploy Hook applies Blueprint changes. A render.yaml-only change is a backend-affecting change in the matrix, but applying its configuration is a deliberate separate action.
- **D-07:** Documentation-only changes must not trigger application deployments (the run 49254048299 failure mode).
- **D-08:** backend/Dockerfile + root .dockerignore retirement must not accidentally trigger an application deployment; classify these deletions so they validate appropriately without redeploying services.

### Python dependencies and pins (P3-D07, P3-D09, P3-D11)
- **D-09:** Keep separate runtime and development installation paths. Backend validation: pip install -e .[dev] (pyproject dev extra). E2E, visual, and Render: pip install -r requirements.txt (runtime only). Never install dev tools into production-shaped environments to force identical commands.
- **D-10:** Add a lightweight, TESTED Python dependency parity check (pyproject [project].dependencies vs backend/requirements.txt; fail on divergence). Generation of one file from the other is out of scope.
- **D-11:** Align all Python pins to 3.11.18 (including visual-snapshots.yml on main, currently 3.11) and add a PERMANENT consistency assertion (all workflow pins equal render.yaml PYTHON_VERSION).

### Reduction bar and measurement (P3-D03, P3-D14)
- **D-12:** Target fewer than 508 ci-cd.yml lines (main baseline) while preserving all validation/deployment safeguards. No artificial line-count optimization; no weakening of CI to shrink numbers.
- **D-13:** Record lines, jobs, steps (one fixed counting rule, recorded in verification), duplicated setup operations, and wall-clock durations before/after. Wall-clock is evidence only, NOT a hard pass/fail gate.
- **D-14:** Pass bar: strictly fewer lines than 508 AND no coverage-bearing job removed AND duplicated-setup count not increased AND preserved coverage/blocking behavior demonstrated.

### Structure, docs, Docker (P3-D08, P3-D10, P3-D15, CICD-04)
- **D-15:** Defer composite actions. Setup duplication is measured and guarded (D-10/D-11), not abstracted, in this phase.
- **D-16:** No merging/removal of logically distinct jobs. Preserve backend validation, frontend validation, isolated local-backend E2E, exact-SHA Render deployment, backend-before-frontend order, Cloudflare deployment, post-deploy smoke, non-cancellable production concurrency, PR validate-only semantics.
- **D-17:** Remove Cloudflare Git integration as a supported production deployment route in DEPLOYMENT.md (Option B). GitHub Actions is the single deployment authority. render.yaml expected unchanged (audit only); .planning/ historical records untouched.
- **D-18:** Two separate Phase 3 plans: Plan 03-01 workflow simplification/classification; Plan 03-02 documentation + Docker retirement. Docker retirement (backend/Dockerfile + root .dockerignore) is an independently reversible commit citing Phase 2 GO. Rollback requires restoring files AND flipping Render runtime config back; Git history is the recovery source.

### Git mechanics (P3-D04)
- **D-19:** Validate-only PR is the PREFERRED first route for workflow changes (safety preference). Direct pushes by Sujoy-004 remain PERMITTED through the existing owner/admin bypass (ruleset Protect main - Production Release, ID 29354257, active; bypass is role-based RepositoryRole actor 5, mode always - NOT named-user-only; do not claim no other Admin can bypass). PR use is not a repository requirement. Do not weaken/delete the ruleset; do not change Production Environment approval requirements; ruleset bypass does not grant Production deployment approval.

### Outstanding operational decision (P3-D13)
- **D-20:** Run 49254048299 (push to main 2026-12-14T09:25:46Z, documentation-only Phase 2 closeout merge) waits at the backend Production gate. RECOMMENDATION: cancel it. CANCELLATION AUTHORIZATION: GRANTED by owner 2026-12-14. Verified live 2026-12-14 (gh api): status=completed, conclusion=cancelled, head_sha=c688dcfabe7834925eed01df0fddd72a57e25fc7 — the run WAS cancelled; D-20 is CLOSED, not pending. Under D-04/D-05 its diff would deploy neither service and never reach the gate.

### Invariants (mandatory constraints, not preferences)
- Exact-SHA Render Deploy Hook + poll until live with commit.id equal to the validated SHA; backend-before-frontend when both change; frontend works when backend deployment intentionally skipped (frontend-only); backend-only does not redeploy frontend; non-cancellable production concurrency group; PRs validate-only, never deploy; Production approval requirements unchanged; ruleset 29354257 unchanged; root .dockerignore only; no dev dependencies in production-shaped envs; unknown paths fail closed.

### the agent's Discretion
- Exact parity-script language/location (script under .github/scripts/), step-counting convention (must be fixed and recorded), visual-job placement (inside existing E2E job if feasible per D-01, else separate compare-only job), and comment prose trims that preserve invariant semantics.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase requirements and prior decisions
- .planning/ROADMAP.md - Phase 3 goal and CICD-01..04 scope
- .planning/REQUIREMENTS.md - CICD-01..04, VERF-05 requirement text
- .planning/phases/01-native-python-deployment/01-CONTEXT.md - D-01..D-16 native shape (3.11.18, requirements.txt, Dockerfile kept until Phase 2)
- .planning/phases/02-verify-actual-production-deployment/02-CONTEXT.md - D-13 strict GO, D-14 Docker retirement only as separate Phase 3 commit

### Codebase truth (verify on main at Step 0)
- .github/workflows/ci-cd.yml - 508 lines / 7 jobs on main; classifier, gates, false visual comment
- .github/workflows/visual-snapshots.yml - manual baseline generation; Python 3.11 pin on main (drift)
- .github/scripts/classify-changes.sh and test-classify-changes.sh - current 2-output classifier + test harness
- backend/pyproject.toml and backend/requirements.txt - the two dependency lists parity-guarded by D-10
- render.yaml - native Python runtime, PYTHON_VERSION 3.11.18, autoDeployTrigger off, Blueprint Auto Sync disabled
- DEPLOYMENT.md - Option B Cloudflare Git route to remove (D-17); Docker-runtime drift audit
- frontend/package.json - test:e2e:functional vs test:e2e:visual scripts; frontend/tests/visual-regression.spec.ts

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- classify-changes.sh + test-classify-changes.sh: locally testable classifier harness; extend tests-first with every D-05 matrix row (docs-only, CI-only, backend-only, frontend-only, both, shared, unknown, rename D+A, deleted path including Dockerfile/.dockerignore retirement paths per D-08).
- visual-snapshots.yml: existing manual baseline-generation mechanism; reuse for D-01 baseline generation, then review/commit baselines before enabling comparison.

### Established Patterns
- Fail-closed classification: unknown/unparseable input sets both validations; deployment side becomes explicit under D-03/D-04 instead of blanket push behavior.
- Load-bearing header comments in ci-cd.yml encode invariants; trim prose, keep semantics (D-12).
- Exact-SHA hook + commit.id poll; runs are never cancelled mid-production-deploy.

### Integration Points
- changes job outputs feed backend/frontend validation if-conditions, deploy-backend/deploy-frontend gates, smoke gate, and the new blocked_unknown guard.
- deploy-frontend must tolerate intentionally skipped deploy-backend (success-or-skipped semantics) - highest-risk wiring; verify with a frontend-only diff case.
- Parity script runs as an early backend-job step; pin assertion compares workflow pins to render.yaml PYTHON_VERSION.

</code_context>

<specifics>
## Specific Ideas

- Owner direction (2026-12-14): blocking visual comparison only AFTER generating and manually reviewing all 18 baselines; integrate into existing E2E job if feasible; never auto-update snapshots in ordinary CI.
- Run 49254048299 (D-20): owner cancellation authorization GRANTED 2026-12-14; verified live completed/cancelled at head c688dcf — closed. Recorded here so every plan/doc stops calling it pending.
- render.yaml semantic changes need explicit reconciliation (Blueprint Auto Sync disabled); a deploy hook alone does not apply them (D-06).
- Prior branch feat/phase-3-cicd-simplification (c161705, 28cb490, 1a8c8b2, 2905456) is superseded reference only; main c688dcf is truth.

</specifics>

<deferred>
## Deferred Ideas

- Composite actions for setup extraction - deferred (D-15); revisit if a third Python-consuming job appears.
- Generating requirements.txt from pyproject.toml (or reverse) - out of scope; parity guard only (D-10).
- Disposition of run 49254048299 - D-20 records the recommendation; execution awaits explicit owner confirmation and is not a planning deliverable.

</deferred>

---

*Phase: 03-Simplify remaining CI/CD workflow*
*Context gathered: 2026-12-14*
