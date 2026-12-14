# Phase 3: Simplify remaining CI/CD workflow - Research

**Researched:** 2026-12-14
**Base:** `origin/main` `c688dcfabe7834925eed01df0fddd72a57e25fc7` (verified live in this session: `git fetch` clean; `origin/main` log head matches CONTEXT Step 0)
**Branch note:** local `feat/phase-3-cicd-simplification` (HEAD `2905456`) is NOT the base. Its committed work deletes Dockerfile/.dockerignore and touches only comment/pin lines. CONTEXT Step 0 + DISCUSSION-LOG mark it superseded-reference-only. `03-EXECUTION.md`/`03-VERIFICATION.md` on that branch describe the superseded draft and must be overwritten, never appended to.
**Method:** read-only verification of every load-bearing CONTEXT claim against `origin/main` (classifier script, ci-cd.yml, visual-snapshots.yml, pyproject.toml, requirements.txt, render.yaml, DEPLOYMENT.md, package.json, ls-tree) + live GitHub API read of ruleset 29354257.

## Summary

CONTEXT.md is accurate. All verified claims below held exactly as written, with three refinements the planner must bake in: (1) the <508 line budget is tighter than it looks — the new classifier outputs, guard step, and parity step add lines, so the reduction must come from truthful comment/blank trimming of the 88 comment lines, with an explicit stop-if-impossible rule; (2) deploy-frontend success-or-skipped gating is directly expressible in GitHub Actions `if:`/`needs:` (truth table in §3) but only with an explicit job-level `if:` on deploy-frontend itself — the naive `needs` change silently breaks backend-before-frontend on the both-layers row; (3) runtime dependency parity currently HOLDS exactly (12 names, identical specifiers in both files), so the D-10 guard starts green — any divergence it later catches is real signal.

## Verified facts (origin/main)

| # | CONTEXT claim | Verified value | Evidence |
|---|---|---|---|
| 1 | ci-cd.yml 508 lines, 7 jobs | **508 lines** (PowerShell split count; `wc -l`-equivalent on the file). Jobs: changes, backend, frontend, e2e, deploy-backend, deploy-frontend, smoke | §Counting rule below |
| 2 | ~33-34 steps | **23 named steps** (`- name:`) + **10 uses-only steps** (`- uses:`) = 33 steps. setup-python ×2, `pip install` ×3 (backend `pip install -e ".[dev]"`, e2e `pip install -r requirements.txt`, plus one `pip install --upgrade pip`) | grep counts |
| 3 | backend/Dockerfile + root .dockerignore exist on main; backend/.dockerignore absent | Confirmed (byte-identical to prior-branch copies: 46 + 55 lines) | `git cat-file -e` |
| 4 | visual-snapshots.yml pins Python "3.11" (drift) | Confirmed: single `python-version: "3.11"` (line 62 per CONTEXT; grep confirms value). ci-cd.yml pins "3.11.18" ×2; render.yaml PYTHON_VERSION "3.11.18" | greps |
| 5 | No visual baseline directory on main | Confirmed: `git ls-tree -r` finds ONLY `frontend/tests/visual-regression.spec.ts` + the workflow itself. No `-snapshots/` directory, no PNG baselines | ls-tree |
| 6 | False "visual-regression job" comments | Confirmed in TWO places: ci-cd.yml e2e comments (~line 268: "visual regression runs as its own [job]"; e2e actually runs `npm run test:e2e:functional` = `--grep-invert "Visual regression"`) AND visual-snapshots.yml header ("Normal CI (ci-cd.yml `visual-regression` job) only COMPARES…") — no such job exists | greps |
| 7 | Two-output classifier; push forces both | Confirmed: emits `backend=`/`frontend=` only; lines 40-43 force both on `EVENT_NAME=push` (this is the run-49254048299 defect: docs-only push → both validate → both deploy gates reachable). Shared plumbing row: ci-cd.yml, keep-warm.yml, .github/scripts/*, .gitignore, **.dockerignore** → both. Unknown → both (fail-closed validate side only) | full script read |
| 8 | Classifier test harness covers push-forcing | Confirmed: `expect` helper parses `backend=/frontend=`; push cases (docs-only/empty/backend-only → both/both) at the tail are the exact expectations D-05 replaces | test file read |
| 9 | Ruleset 29354257 role-based bypass | Confirmed live: `gh api repos/Sujoy-004/Scentrix/rulesets/29354257` → "Protect main - Production Release", bypass `[{actor_id:5, actor_type:"RepositoryRole", bypass_mode:"always"}]` — role-based, NOT named-user. CONTEXT D-19 wording is correct | API read |
| 10 | Runtime deps parity (D-10 premise) | **Currently identical.** pyproject `[project].dependencies` (12) == requirements.txt serving list (12), specifier-for-specifier: fastapi>=0.104.1, uvicorn[standard]>=0.24.0, sqlalchemy>=2.0, python-jose[cryptography]>=3.3.0, passlib==1.7.4, bcrypt==4.0.1, pydantic-settings>=2.3.0, pydantic[email]>=2.0, python-dotenv>=1.0.1, python-multipart>=0.0.6, numpy>=1.26.4,<2, psycopg2-binary>=2.9.9. Dev extras (httpx2, ruff, mypy, pytest…) and ml extras (torch…) live only in `[project.optional-dependencies]` | both files read |
| 11 | render.yaml native; HOOK does not apply Blueprint | Confirmed: runtime python, rootDir backend, `pip install -r requirements.txt`, autoDeployTrigger "off", PYTHON_VERSION 3.11.18. Header comment still says switching/retiring "happen only after Phase 2 verification" — stale post-GO prose (03-02 may truthfully refresh it, comment-only) | full file read |
| 12 | DEPLOYMENT.md Option B Cloudflare Git route exists | Confirmed: §3 "Cloudflare Workers — the frontend" contains "Option B: connect the GitHub repo (auto-deploy)" with Workers & Pages → Import from GitHub table. Also Docker-runtime setup text (§2 area: runtime docker, dockerfilePath, root context) — both are D-17 edit targets | greps |
| 13 | deploy-backend needs/ordering today | `needs: [backend, frontend]`, `if: push && main`, environment Production. deploy-frontend `needs: [deploy-backend]` — today correct ONLY because push always validates+deploys both. Under D-05 it breaks frontend-only (see §3) | lines 275-281, 424-430 |
| 14 | Production approval posture | ci-cd.yml comment (line 279-281) admits: **Live-verification correction (2026-12-14, owner item 4):** `gh api repos/Sujoy-004/Scentrix/environments/Production` returns protection_rules = [branch_policy (protected_branches=true), required_reviewers] — the Production environment HAS a human approval gate: deploy jobs wait for a required reviewer, and only protected branches may deploy. The row's earlier 'no protection rules today / audit record' wording (sourced from the ci-cd.yml:279-281 comment) was STALE at writing time and is superseded by this live read; plans/docs now describe the gate as real. ci-cd.yml:279-281 and DEPLOYMENT.md:262-263 still carry the stale comment — deleting/correcting it is owned by 03-01 Task 4(5) + 03-02 Task 1(3). | lines 275-281 |
| 15 | run 49254048299 | Live-verified 2026-12-14 (owner item 10): `gh api repos/Sujoy-004/Scentrix/actions/runs/49254048299` -> status=completed, conclusion=cancelled, head_sha=c688dcfabe7834925eed01df0fddd72a57e25fc7. Owner cancellation authorization GRANTED 2026-12-14 (CONTEXT D-20 amendment). The run WAS cancelled; D-20 is CLOSED — plans must not call it pending or awaiting confirmation. (Earlier in-session state: waiting at backend Production gate, docs-only push 2026-12-14T09:25:46Z.) | CONTEXT D-20 + live gh reads |

## Counting rule (D-13 — fixed here, plan records it verbatim)

- **Lines:** total lines of `.github/workflows/ci-cd.yml` (PowerShell `(Get-Content).Count` == 508 on main; the 490 figure from `git show | Measure-Object -Line` drops trailing/blank lines and must NOT be used).
- **Jobs:** top-level keys under `jobs:` = 7.
- **Steps:** named steps (`^s*- name:`) = 23 before; uses-only steps (`^s*- uses:`) = 10 before; total 33. Report both numbers separately to avoid convention drift.
- **Duplicated setup:** setup-python blocks = 2 (backend, e2e); pip-install occurrences = 3. D-14(c) judges these must not increase.
- **Wall-clock:** evidence only (D-13). Last green main push run 49231938711: backend ~29s, frontend ~117s, deploy-backend ~95s after Render queue, deploy-frontend ~64s, smoke ~5s, wall ~29m queue-dominated. No comparable post-change run will exist at plan-approval time; Task 7 records "none yet" honestly if so.

## §3 — deploy-frontend gating truth table (the one hard design problem)

Current wiring: deploy-backend `needs:[backend,frontend]` + push/main if; deploy-frontend `needs:[deploy-backend]` + push/main if. Under D-05 the four deploy rows must behave as:

| Row | backend_deploy | frontend_deploy | deploy-backend | deploy-frontend | smoke |
|---|---|---|---|---|---|
| backend-only push | true | false | RUNS (after backend validate) | skipped (false gate) | per current gate |
| frontend-only push | false | true | skipped | RUNS after **skipped** backend | RUNS after frontend success |
| both push | true | true | RUNS | RUNS only after backend **success** | RUNS after frontend success |
| neither (docs/CI push) | false | false | skipped | skipped | skipped |
| unknown/shared | false | false | skipped + **blocked_unknown guard fails run** | skipped | skipped |

GitHub Actions semantics that make this expressible: a job whose `needs` job was **skipped** is itself skipped UNLESS its `if:` uses a status function (`always()` or success/failure checks) — plain conditions cannot resurrect it. Working shape (planner encodes exactly this, executor verifies with YAML + a written truth table, never by eyeballing):

- deploy-backend: `if: push&&main && backend_deploy=='true'` (unchanged needs on validation jobs). Note: with `needs:[backend,frontend]` a SKIPPED validation job also skips deploy-backend — correct for backend-only/frontend-only rows only if the OTHER layer's validation skipping is intended. CONTEXT D-05 says backend-only validates backend (deploy backend) — frontend validation will be false → frontend job skipped → deploy-backend (needs frontend) would skip too unless gated with status functions. **Planner must solve validate-skipping too**: either validation jobs always run on push (cheap, but contradicts "validate neither" rows) or deploy jobs use `if: always() && needs.<layer>.result != 'failure'`-style guards per layer. This is the plan's #1 risk; the plan's Task 4 verify MUST include the full 5-row × job truth table derived from the actual YAML semantics, and STOP-and-escalate if any row cannot be expressed.
- deploy-frontend: must run when (frontend_deploy && backend skipped) OR (frontend_deploy && backend success); must NOT run when backend failed. Expressible as `if: always() && frontend_deploy=='true' && (needs.deploy-backend.result=='success' || needs.deploy-backend.result=='skipped')` with `needs: [deploy-backend]` retained. RED FLAG for checker: bare `needs:[deploy-backend]` + plain if silently breaks frontend-only; bare removal breaks both-row ordering.

## §4 — <508 line budget feasibility

Adds: +3 classifier outputs (script, not workflow), +5 outputs block in changes job (~6 yaml lines), +guard step (~7 lines), +parity step (~4 lines), +pin assertion (~6 lines) ≈ **+23 workflow lines**. Must recover ≥24 lines to land <508. Available: 88 comment lines + 18 blank lines on main (prior-branch EXECUTION baseline). Truthful trims: stale classifier-contract header block (rewritten shorter), false visual comments (deleted outright), "budget a full Docker build cycle" comment (shortened), duplicated invariant prose. Feasible but NOT guaranteed — hence plan Task 7's explicit rule: shrink comments/blanks only; if still ≥508, STOP and report honestly (D-14 is a pass bar, not a license to delete checks; DISCUSSION-LOG records "Exempt net-new coverage from line target" was NOT selected, so the bar stands as written and a miss is reported, not hidden).

## §5 — Parity check design (D-10)

Runtime sets are currently identical (§10), including specifiers. Script contract: parse `[project].dependencies` from backend/pyproject.toml and serving lines from backend/requirements.txt; normalize (lowercase, _↔-, strip extras `[...]` for NAME comparison but keep specifier comparison); FAIL naming each divergence either direction; dev/ml optional-deps excluded; NEVER generate/rewrite either file. Implementation note for planner: ubuntu runners have python3 — a short embedded-python parse (tomllib, py≥3.11) beats fragile grep/sed. Pin assertion: every `python-version:` in both workflows must equal render.yaml PYTHON_VERSION (3.11.18); implement inside the same script or test harness so it runs in CI permanently (D-11 "PERMANENT assertion", not a one-off grep).

## §6 — Visual regression (D-01) — what the plan may and may not do

Baselines do not exist (§5) and generating 18 reviewed PNGs is an owner/manual action (visual-snapshots.yml workflow_dispatch → artifact → manual inspect → commit). Therefore 03-01 adds **NO blocking compare step**; it fixes the two false comments, aligns the pin, and records the 18-baseline gate in 03-EXECUTION.md as an explicit follow-up owner action. Any plan task that enables blocking visual comparison in ordinary CI before baselines exist violates D-01. `--update-snapshots` must never appear in ci-cd.yml.

## §7 — render.yaml-only semantics (D-06)

render.yaml classifies backend-affecting (validate + backend_deploy eligible) because the Deploy Hook applies code, not Blueprint config. Applying a Blueprint change stays a separate deliberate dashboard action. 03-02 audits repo-vs-dashboard (Auto Sync disabled, runtime python) with the owner; expected diff: comment-only (stale "happen only after Phase 2" prose) or zero. If dashboard state cannot be confirmed, Task 5 (Docker deletion) does NOT start — deleting the Dockerfile while the dashboard still builds Docker breaks deploys.

## Open questions for planner (resolve in plan, not research)

1. Validate-skip vs deploy-needs composition (§3 note) — the truth table must cover validation-job skipping, not just deploy jobs.
2. smoke job gate under frontend-only/backend-only rows (today: push+main, needs deploy-frontend presumably) — extend the same success-or-skipped pattern; state the row behaviour explicitly.
3. Where the pin assertion lives (parity script vs classifier tests vs standalone) — pick one, wire it into backend job, test it.
4. PR rows: classifier on pull_request must still emit validate flags per path (docs-only PR validates neither — acceptable? CONTEXT D-05 matrix is written for push; plans must state PR behaviour explicitly: validate-per-classifier, deploy-neither always).

## Sources

- CONTEXT.md D-01..D-20 + DISCUSSION-LOG.md (decisions, audit trail)
- `git show origin/main:...` for classify-changes.sh, test-classify-changes.sh, ci-cd.yml, visual-snapshots.yml, render.yaml, DEPLOYMENT.md, backend/pyproject.toml, backend/requirements.txt, frontend/package.json
- Live API: `gh api repos/Sujoy-004/Scentrix/rulesets/29354257`
- Prior branch `feat/phase-3-cicd-simplification` EXECUTION/VERIFICATION (superseded draft — baseline counts cross-checked, claims NOT reused)
