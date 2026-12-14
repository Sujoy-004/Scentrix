# Phase 3: Simplify remaining CI/CD workflow - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md - this log preserves the alternatives considered.

**Date:** 2026-12-14
**Phase:** 03-simplify-remaining-cicd-workflow
**Areas discussed:** Python install unification (CICD-01), Reduction bar (CICD-03), Dockerfile fate (CICD-04), Cleanup scope (CICD-01/02), A. Validation/deployment classification split, B. Visual regression coverage, C. Python version drift, D. Documentation drift, Git authorization, Existing run 49254048299

---

## Python installation (CICD-01 / P3-D07, P3-D09)

| Option | Description | Selected |
|--------|-------------|----------|
| Parity check script | Keep dev/runtime split; tested script guards pyproject vs requirements.txt drift | ✓ |
| Generate one file from the other | Single-source generation | |
| Unify all jobs on one install command | Identical install everywhere | |

**User's choice:** Parity check (D-10); keep separate runtime/dev paths (D-09).
**Notes:** Backend uses pip install -e .[dev]; E2E/visual/Render use requirements.txt. No dev tools in production-shaped envs.

## Reduction bar (CICD-03 / P3-D03, P3-D14)

| Option | Description | Selected |
|--------|-------------|----------|
| Fewer than 508 lines, safeguards preserved | Strict reduction, no artificial optimization | ✓ |
| Exempt net-new coverage from line target | Allow growth for new checks | |
| Wall-clock as hard gate | Duration must improve | |

**User's choice:** Fewer than 508 (D-12); wall-clock recorded as evidence only (D-13).
**Notes:** No weakening CI to shrink numbers.

## Dockerfile fate (CICD-04 / P3-D15)

| Option | Description | Selected |
|--------|-------------|----------|
| Separate independently reversible retirement commit | Delete backend/Dockerfile + root .dockerignore only | ✓ |
| Keep as rollback artifact | Retain files | |
| Bundle with workflow plan | Single combined change | |

**User's choice:** Separate commit in Plan 03-02 (D-18).
**Notes:** Root .dockerignore only; backend/.dockerignore does not exist. Rollback needs Render runtime flip too. Retirement must not trigger application deployment (D-08).

## Cleanup scope (CICD-01/02 / P3-D06, P3-D08)

| Option | Description | Selected |
|--------|-------------|----------|
| Focused cleanup, no job merges | Classifier split only structural change | ✓ |
| Structural restructure | Merge/split jobs for counts | |

**User's choice:** Focused cleanup (D-16); composite actions deferred (D-15).
**Notes:** All seven jobs preserved.

## Topic A - Deployment classification (P3-D02, P3-D05, P3-D06)

| Option | Description | Selected |
|--------|-------------|----------|
| Four classifier outputs + unknown-path guard | validate/deploy per service + blocked_unknown | ✓ |
| Keep two outputs, add deploy flags | Minimal contract change | |

**User's choice:** Four outputs + guard (D-04). CI-only validates both, deploys neither (D-02). Unknown paths fail loudly, deploy blocked (D-03).
**Notes:** Frontend-only must work with backend deploy skipped; backend-only must not redeploy frontend; docs-only never deploys; known shared paths classified explicitly. Semantic render.yaml changes need explicit reconciliation - Blueprint Auto Sync disabled, deploy hook does not apply Blueprint (D-06).

## Topic B - Visual regression (P3-D01)

| Option | Description | Selected |
|--------|-------------|----------|
| Blocking compare-only after reviewing 18 baselines | Generate + manually review baselines first; integrate into E2E if feasible; never auto-update in CI | ✓ |
| Manual-baseline-only, documented | Keep non-blocking | |

**User's choice:** Blocking comparison conditional on generating/reviewing all 18 baselines (D-01).
**Notes:** Baselines do not exist on main. Verified currently NOT blocking: e2e runs test:e2e:functional; false comment claims a visual job exists - fix it. Main snapshots dir absent; only the spec file exists.

## Topic C - Python drift (P3-D11)

| Option | Description | Selected |
|--------|-------------|----------|
| Align to 3.11.18 + permanent assertion | All pins equal render.yaml PYTHON_VERSION | ✓ |
| One-time alignment only | Fix pin once | |

**User's choice:** Align + permanent consistency assertion (D-11).
**Notes:** Verified on main: visual-snapshots.yml uses 3.11 (drift). Prior branch already read 3.11.18 - branch not authoritative.

## Topic D - Documentation (P3-D10)

| Option | Description | Selected |
|--------|-------------|----------|
| Remove Cloudflare Git as supported route | GitHub Actions single authority | ✓ |
| Demote to footnote | Keep with warning | |

**User's choice:** Remove as supported production route (D-17).
**Notes:** render.yaml audit-only; .planning/ history untouched.

## Git authorization (P3-D04)

| Option | Description | Selected |
|--------|-------------|----------|
| Validate-only PR preferred; direct push permitted | Safety preference, not a requirement | ✓ |
| Direct push only | No PR route | |

**User's choice:** PR preferred, direct push permitted via role-based bypass (D-19).
**Notes:** Ruleset Protect main - Production Release ID 29354257 active; bypass RepositoryRole actor 5 always (role-based, not named-user-only). Do not weaken ruleset or Production approvals.

## Existing run 49254048299 (P3-D13)

| Option | Description | Selected |
|--------|-------------|----------|
| Cancel (recommended, NOT executed) | Docs-only release waiting at backend Production gate | |
| Approve and let it no-op | Burn approval on no-op | |
| Leave waiting | Hold production concurrency group | |

**User's choice:** Recommendation recorded in D-20; cancellation NOT executed - awaits explicit owner confirmation.
**Notes:** Verified read-only: status waiting, push to main, Classify + Frontend succeeded. Under D-04/D-05 it would never reach the gate.

## Step 0 reconciliation (P3-D12)

**User's choice:** Reconcile everything against current main before reusing prior Phase 3 work (Step 0 section in CONTEXT.md).
**Notes:** origin/main c688dcf verified: Dockerfile + root .dockerignore exist, backend/.dockerignore absent, visual pin 3.11, no snapshot dir, ci-cd.yml 508 lines / 7 jobs. Prior branch commits c161705, 28cb490, 1a8c8b2, 2905456 superseded, not authoritative.

## the agent's Discretion

- Parity script language/location under .github/scripts/ (D-10).
- Step-counting convention, fixed and recorded in verification (D-13).
- Visual comparison placement: inside existing E2E job if feasible, else separate compare-only job (D-01).
- Comment prose trims preserving invariant semantics (D-12/D-14).

## Deferred Ideas

- Composite actions - deferred (D-15).
- Generating one dependency file from the other - out of scope (D-10).
- Cancelling run 49254048299 - recorded recommendation only (D-20); execution awaits explicit owner confirmation.
