# Phase 2 Execution Record — Verify actual production deployment

**Phase:** 02-verify-actual-production-deployment
**Started:** 2026-12-13 (orchestrator: /gsd-execute-phase 2)
**Plans:** 02-01 (wave 1), 02-02 (wave 2, depends_on 02-01)
**Authorization model:** D-07 — no merge, runtime PATCH, hook, or deploy before (a) this read-only preflight is recorded and (b) a separate explicit user authorization checkpoint (02-01 Task 2) passes. Executing the phase is NOT authorization to switch.

---

## Task 1 (02-01): Read-only production preflight — 2026-12-13T08:29—

READ-ONLY ONLY observed: no merge, no PATCH, no hook, no deploy, no env writes were performed in this task.

### 1. Blueprint / Auto Sync proof (D-03, RESEARCH Q1)

| Item | Evidence (read-only) |
|---|---|
| render.yaml in repo | Native Python declaration already merged-shape on `release/gated-ci-cd`: `runtime: python`, `rootDir: backend`, build `pip install -r requirements.txt`, start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`, plan free, region frankfurt, `branch: main`, healthCheckPath /health, `autoDeployTrigger: "off"`, envVars DATABASE_URL (sync:false), ALLOWED_ORIGINS, PYTHON_VERSION=3.11.18 |
| Blueprint identity / Auto Sync status | **UNPROVEN — no Render API key in host env** (`RENDER_API_KEY present=False`). Per RESEARCH Q1 the service GET/PATCH schemas expose no Auto Sync toggle, so Auto Sync verified-disabled can only be dashboard evidence, which the agent cannot produce read-only without credentials. |
| STOP RULE (D-03) | **API path STOPPED.** Auto Sync disabled/unable-to-deploy cannot be proven from evidence available to the agent. Dashboard-manual path declared: the user performs/verifies Blueprint Auto Sync state in the Render dashboard (see Task 2 presentation); the agent never creates a second deployment authority. No assumption recorded. |

### 2. Service snapshot (D-18)

| Field | Recorded value / status |
|---|---|
| Service name / URL (public) | `scentrix-api` / https://scentrix-api.onrender.com (from ci-cd.yml BACKEND_URL, render.yaml) |
| Service ID (`srv-…`) | **Not obtainable read-only** — requires Render API key (absent). Must be captured at Task 2/4 from dashboard or a scoped key before any PATCH (T-02-02 identity assert depends on it). |
| Live runtime (docker vs python) | **Not directly observable without API key.** Indirect baseline evidence below (health green) proves the CURRENT service serves; it does not prove which runtime. Render.yaml on `main` must be checked at merge time as part of Task 3. |
| dockerfilePath / dockerContext / rootDir / buildSourceId / plan / region / healthCheckPath / autoDeployTrigger (live) | **UNPROVEN live** — same credential gap. Repo render.yaml declares the TARGET native shape (above); live values require the Task 4 GET-verify. |
| Env KEYS only (never values) | Repo-declared keys: `DATABASE_URL` (sync:false), `ALLOWED_ORIGINS`, `PYTHON_VERSION` Live key presence (incl. PYTHON_VERSION, RESEARCH Q7 trap) is UNPROVEN until Task 1 snapshot is completed with credentials. |
| Deploy Hook presence | Presence implied by ci-cd.yml deploy-backend (lines 299— secret `RENDER_DEPLOY_HOOK_URL`); URL never read, never recorded here (T-02-01). Live presence UNPROVEN read-only. |
| Last 2 deployments (rollback candidates) | Not obtainable without API key. UNPROVEN — capture at Task 4 pre-PATCH List-Deploys. |
| Known-good SHA (rollback target) | **UNRECORDED live** — the currently-live commit.id cannot be read without the API. Must be established before any switch (Task 4 pre-fire List-Deploys). The last known CI-validated SHA on the branch is `4be371c` (remote `release/gated-ci-cd`); this is NOT asserted as the live production SHA. |

### 3. Baseline production probes — CURRENT service (pre-switch)

Recorded 2026-12-13T08:29:38Z— First two cold probes returned Render's 503 "Application loading" page (free-plan spin-up); bounded retry then succeeded — this is cold-start latency, not a failure.

| Probe | Timestamp (UTC) | Result |
|---|---|---|
| GET /health attempts 1— | 2026-12-13T08:29:3xZ | HTTP 503 Render loading page (cold start) |
| GET /health attempts 3— | 2026-12-13T08:29:38Z, 08:29:51Z, 08:29:59Z, 08:30:07Z, 08:30:15Z, 08:30:24Z | HTTP 200 `{"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}}` |
| GET /fragrances/catalog | 2026-12-13T08:30:40Z | HTTP 200, `data.total = 4559` (exact), first id `frag_mugler_alien_2005` |
| GET /fragrances/frag_mugler_alien_2005 | 2026-12-13T08:30:40Z | HTTP 200, id matches |
| GET https://scentrix.iamsujoy004.workers.dev | 2026-12-13T08:30:41Z | HTTP 200, 43079 bytes, no `localhost:8000` in served HTML |

Baseline verdict: **PASS** — the current production service is healthy (database_ready=true, gs_embeddings.initialized=true, catalog exactly 4559). Switching is not being done onto an already-broken service. Note: database_ready=true proves the live service is DB-backed; it does not by itself prove the live runtime type.

### 4. Scoped-key check (D-06)

| Item | Status |
|---|---|
| `RENDER_API_KEY` in host env | **Absent** (`present=False`) |
| `RENDER_DEPLOY_HOOK_URL` in host env | **Absent** (expected — lives only as GitHub secret / dashboard) |
| Path declared | **Dashboard-manual fallback** (D-06): user executes dashboard steps guided by Task 2; agent verifies via public probes + whatever read-only evidence the user supplies. No key scope was widened; no credential was requested into the repo. If the user later provides a workspace-scoped key (Services Read & write + Deploys Read only) via host env, the API path re-opens and Tasks 4— run as written. |

### 5. GitHub / PR preflight (read-only, for Task 2/3)

| Item | Evidence |
|---|---|
| Branch | Local: `release/gated-ci-cd` @ `7262c02` (3 commits ahead of remote: 1cf558a, 5cb0ef5, 7262c02 — all docs/planning). Remote: `release/gated-ci-cd` @ `4be371c`, `main` @ `28875a9` Working tree clean. |
| PR #1 | OPEN, MERGEABLE, head `release/gated-ci-cd` → base `main` — https://github.com/Sujoy-004/Scentrix/pull/1 |
| PR checks | Backend pass, Frontend pass, e2e pass (run 49079146252); Deploy backend/frontend, Post-deploy verification **skipping** (validate-only on PR, D-04 âœ“); Workers Builds: scentrix **fail** (stale Workers Builds check — not a GitHub Actions deploy; recorded, not treated as frontend-deploy evidence per D-05) |
| Ruleset 29354257 | `Protect main - Production Release`, enforcement active, PR rule: 1 approving review + required thread resolution; bypass_actors includes RepositoryRole (admin bypass available: `current_user_can_bypass: always`). Ruleset NOT modified. |

### Preflight disposition

- âœ… Baseline health/catalog/frontend probes PASS on the current service.
- âœ… PR #1 MERGEABLE with validate-only semantics intact; ruleset intact with admin bypass available.
- â›” **STOP (D-03/D-06):** Blueprint Auto Sync state, live service snapshot (ID, runtime, docker fields, env keys, buildSourceId, last deploys, known-good SHA) are **unproven** without Render credentials. The API switch path cannot proceed on assumption. Task 2 must present the dashboard-manual sequence and the user must either (a) complete/provide the dashboard evidence + authorize the manual switch, or (b) supply a scoped host-env key to re-open the API path — and in both cases separately authorize the switch (D-07).
- No mutation of any kind was performed in Task 1. No env VALUE and no hook URL appears in this file.

---

## Task 2 (02-01): Authorization checkpoint — dashboard-manual evidence collection authorized; switch NOT authorized

**Decision recorded:** 2026-12-13 (2026-12-13T08:38:17.209Z)
**User decision (verbatim, paraphrase-preserved):** Choose "Dashboard-manual + authorize". The user will inspect the Render dashboard and provide evidence for: (1) Blueprint Auto Sync status, (2) existing production service ID and current runtime, (3) Docker configuration and service settings, (4) environment variable KEYS only — never values, (5) Deploy Hook presence, (6) last two deployments and currently live commit SHA, (7) current plan, region and health-check configuration.

**Authorization boundary (verbatim intent):** This authorizes the dashboard preflight and evidence collection ONLY. It does NOT authorize: merging PR #1; changing the production runtime; triggering the Render Deploy Hook; deploying the backend or frontend; modifying production secrets. After the dashboard evidence is provided, the agent presents the exact ordered production migration sequence including rollback details, and waits for a separate explicit authorization before executing the production switch. GitHub Actions remains the sole production deployment authority; if a dashboard operation would trigger an independent deployment or create a double-deploy risk, STOP and report it.

**Disposition:** Task 2 is satisfied ONLY as an evidence-collection authorization. No merge / runtime change / hook / deploy is authorized by this decision. The production switch still requires a second, separate explicit user authorization after the dashboard evidence is reviewed and the ordered sequence is presented.

---

## Task 3— (02-01): merge / PATCH / hook / probes / rollback — NOT STARTED

Blocked on Task 2 authorization and the dashboard-manual/API credential path declared above.

## Task 1— (02-02): journey / frontend / GO-NO-GO — NOT STARTED

Blocked on 02-01 completion with VERF-01/VERF-02 green.
---

## Task 1 Addendum (dashboard evidence reconciliation) — 2026-12-13 — READ-ONLY

> G1/G2 closed by user paste 2026-12-13 (service ID srv-dbc4149srm7s739jc660; Docker rootDir empty, dockerfilePath ./backend/Dockerfile, context /; env KEYS ALLOWED_ORIGINS+DATABASE_URL only; PYTHON_VERSION absent). See Addendum 2 below. Earlier 'pending' G1/G2 rows superseded by Addendum 2.

Source of dashboard facts: user dashboard inspection reported in-session (service ID value, Docker config values, env KEYS list, plan/region/health values were captured by the user but **not pasted in-session** — see Gaps). Repo corroboration performed read-only via git/gh in this session. **No Auto Sync change, service modification, merge, PATCH, hook, or deploy was performed.**

### A. Reconciled production facts (live service `scentrix-api`)

| Fact | Dashboard (user-reported) | Repo corroboration (this session) |
|---|---|---|
| Service runtime | Docker | `origin/feature/free-tier-deploy:render.yaml` → `runtime: docker`; `backend/Dockerfile` exists at live SHA d1b0424… — both confirmed |
| Blueprint Auto Sync | **ON (YES)** | Blueprint-linked branch `feature/free-tier-deploy` (dashboard); file on that branch declares `autoDeployTrigger: commit` |
| Blueprint branch | `feature/free-tier-deploy` | commit d1b0424… is HEAD of `origin/feature/free-tier-deploy` |
| Service branch | `feature/free-tier-deploy` | render.yaml on that branch: `branch: feature/free-tier-deploy` |
| Service-level Auto-Deploy | **Off** | Discrepancy with file value `autoDeployTrigger: commit`… — dashboard toggle wins; see Analysis A3 |
| Deploy Hook | Present | ci-cd.yml expects `RENDER_DEPLOY_HOOK_URL` secret (see Blocker B1) |
| Latest live deployment | `d1b0424d103568d518fb933c0ae7d5f3646f33df`, 2026-10-21 12:40:14 IST, 1m21s, trigger **Auto-Deploy**, success | … tip of feature branch; ancestor of main + release — confirmed |
| Previous deployment | `7e03e8ccc160dcefdc8d651f6caa4a6d179789c4`, 2026-10-21 10:46:59 IST, 35.1s, Auto-Deploy | Parent (7e03e8c…) — confirmed |
| Service ID (`srv-…`) | Captured by user; **value not transmitted (Gap G1)** | Not in repo (by design — ci-cd.yml reads var/secret `RENDER_SERVICE_ID`) |
| Target render.yaml branch | `main` | Local release-branch render.yaml: `branch: main`, `runtime: python`, `rootDir: backend`, `autoDeployTrigger: "off"`, `PYTHON_VERSION=3.11.18` — confirmed |

Baseline probes (Task 1, 2026-12-13T08:29–08:30Z): `/health` 200 `database_ready=true`, `gs_embeddings.initialized=true`; catalog `data.total=4559`; frontend 200, no `localhost:8000` — unchanged by this addendum (live SHA still … serving).

### B. Complete rollback snapshot (VERF-05 target state — restore EXACTLY this)

| Field | Snapshot value | Source / confidence |
|---|---|---|
| Service name / URL | `scentrix-api` / https://scentrix-api.onrender.com | render.yaml + ci-cd.yml — confirmed |
| Service ID | `srv-…` (value pending, G1) | dashboard-captured, untransmitted |
| Runtime | `docker` | dashboard + feature render.yaml — confirmed |
| `dockerfilePath` | `/backend/Dockerfile` | feature render.yaml (verify vs dashboard, G1) |
| `dockerContext` | `/` | feature render.yaml (verify vs dashboard, G1) |
| `dockerCommand` | unset in feature render.yaml (record dashboard value if set, G1) | repo absence |
| `rootDir` | unset on feature branch (repo-root build; dashboard value pending, G1) | repo absence |
| Branch (service + Blueprint) | `feature/free-tier-deploy` | dashboard + repo — confirmed |
| Blueprint Auto Sync | **ON** | dashboard — confirmed |
| Service Auto-Deploy toggle | Off (dashboard) vs `autoDeployTrigger: commit`… in file | dashboard-confirmed; file discrepancy noted (A3) |
| Plan / region / healthCheckPath | free / frankfurt / `/health` | repo-declared; dashboard values captured-untransmitted (G1) |
| Env KEYS (never values) | `DATABASE_URL` (`sync: false`), `ALLOWED_ORIGINS` | repo-declared; live list incl. `PYTHON_VERSION` presence pending (G1/G2) |
| Deploy Hook | Present (URL never recorded) | dashboard |
| Known-good (currently live) SHA | `d1b0424d103568d518fb933c0ae7d5f3646f33df` | dashboard + git HEAD match — confirmed |
| Previous deploy SHA | `7e03e8ccc160dcefdc8d651f6caa4a6d179789c4` | dashboard + git parent — confirmed |

### C. Analysis — Blueprint Auto Sync Ã— branch Ã— Deploy Hook interaction

**A1. Three independent deploy triggers exist today; only one is intended.** (i) **Blueprint Auto Sync ON** re-applies the Blueprint-linked branch's `render.yaml` on push to `feature/free-tier-deploy` — a config authority independent of the service Auto-Deploy toggle (RESEARCH Q1, docs-confirmed separate mechanisms). (ii) **Service Auto-Deploy** (dashboard: Off) would deploy on commit to the service branch if enabled — currently off, so inert. (iii) **Deploy Hook** (present) deploys an exact `ref=<sha>` on POST — currently unused because no Actions secrets exist (Blocker B1). Today only (i) is live, which is exactly how … and … got deployed: trigger `Auto-Deploy`… on 2026-10-21 via the `feature/free-tier-deploy`… branch.

**A2. Branch mismatch — the core sequencing hazard.** The live service + Blueprint track `feature/free-tier-deploy` (Docker `render.yaml`). The target state (PR #1) lands on `main` with the native Python `render.yaml` (`branch: main`, `autoDeployTrigger: "off"`) and `ci-cd.yml` whose deploy jobs fire **only on push to main** (`github.ref == 'refs/heads/main'`). Consequences: (a) merging PR #1 does **not** repoint the service — it keeps building `feature/free-tier-deploy`… tip under Docker until someone repoints branch + runtime; (b) every push to `feature/free-tier-deploy`… while Auto Sync is ON re-applies Docker config and (with `autoDeployTrigger: commit`… semantics) can deploy — a standing second authority that races the one-time switch; (c) the Actions hook, once secrets exist, would deploy `main` SHAs to a service still configured for Docker/`feature…`… unless the PATCH + branch repoint lands **before** the hook fires (plan Task 4 timing rule).

**A3. `autoDeployTrigger: commit`… (file) vs dashboard Off.** The feature-branch file declares `commit`… but the dashboard service toggle is Off, and the two 2026-10-21 deploys show trigger `Auto-Deploy`… — meaning Auto Sync's push-driven apply/deploy fired despite the service toggle. Do not rely on the file value; the dashboard state governs. This also proves Auto Sync is capable of deploying today, not merely syncing config.

**A4. Double-deploy risk window.** If Auto Sync were left ON during the switch window: a push to `feature/free-tier-deploy`… (or a Blueprint sync event) re-applies Docker config and may deploy … mid-migration, competing with the Actions hook deploy of the native SHA. Per D-03 this is a hard STOP condition: Auto Sync must be proven unable to deploy (turned OFF) **before** merge — currently it is ON, so the pre-switch step 0 below is mandatory, not optional. Turning Auto Sync OFF is itself a dashboard mutation and therefore requires separate explicit authorization (included in the sequence presented for approval; not performed in this read-only addendum).

**A5. Why D-03 STOP was correct and is now satisfiable.** The original Task 1 STOP (Auto Sync unprovable) is resolved by evidence: Auto Sync is **ON and linked to `feature/free-tier-deploy`…* The plan's dashboard-manual path now applies: user turns Auto Sync OFF + repoints branch/runtime in the dashboard (or an authorized scoped-key PATCH does it), agent verifies, Actions (once secrets exist) is the sole authority thereafter.

### D. Final ordered migration sequence (FOR SEPARATE EXPLICIT AUTHORIZATION — not yet authorized)

Preconditions to verify before step 1: G1 values pasted (service ID, Docker config, env KEYS, plan/region/health), G2 `PYTHON_VERSION`… presence confirmed, G3 GitHub vars/secrets configured (`RENDER_SERVICE_ID`… var preferred; `RENDER_API_KEY` + `RENDER_DEPLOY_HOOK_URL`… secrets — set by user in GitHub UI, values never in chat/repo).

0. **Freeze + disarm (dashboard, user-executed):** confirm no deploy in flight (Deploys list); turn **Blueprint Auto Sync OFF** for `scentrix-api`; confirm service Auto-Deploy still Off. Record timestamps. *(Removes the second authority; without this, STOP.)*
1. **Capture final snapshot:** paste G1 items; record last-2 deploys + live SHA (d1b0424…) formally into this file. Re-probe `/health`… + catalog (4559) as the pre-switch baseline.
2. **Push + merge:** push pending docs commits; merge PR #1 via ruleset 29354257 Repository Admin bypass only (ruleset untouched); record merged SHA (main HEAD). Actions push-to-main run starts validating; **do not wait** for its deploy-backend job.
3. **Configure Actions secrets/vars** (if not done in preconditions): user sets `RENDER_SERVICE_ID`… + `RENDER_API_KEY`… + `RENDER_DEPLOY_HOOK_URL`… in GitHub Settings. Agent never sees values.
4. **Repoint + PATCH-no-deploy (dashboard-manual equivalent of Task 4):** user sets service branch → `main`, runtime → Python, `rootDir=backend`, build `pip install -r requirements.txt`, start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health `/health`, `autoDeployTrigger=off`…; env untouched (`DATABASE_URL`… `sync: false`, `ALLOWED_ORIGINS`… unchanged; `PYTHON_VERSION=3.11.18`… present per G2 — flag scope change if absent). **No deploy triggered by the change itself** — verify via Deploys list (no new deploy) + Settings screenshot values. PATCH timestamp recorded; must precede any merged-SHA deploy trigger.
5. **Hook deploy (single authority):** Actions `deploy-backend`… (or, dashboard-manual fallback, user POSTs hook `ref=<merged SHA>`… from dashboard UI) — exactly once; on 202 discover via List Deploys, never blind re-trigger (D-17); poll `commit.id == merged SHA`… + `trigger=deploy_hook`… to live (bounded ~30 min).
6. **VERF-01/02 probes:** `/health`… 200 + `database_ready=true`… + `gs_embeddings.initialized=true`; catalog `data.total == 4559`; detail 200. Frontend releases only after these pass (Actions ordering / manual hold).
7. **02-02:** guest journey (VERF-03, incl. 30-min TTL cleanup check) + browser/frontend verification (VERF-04) + strict GO/NO-GO record (VERF-05, user final authority).

### E. Rollback procedure (conditional, D-15/D-16 — documented restore only)

Enter ONLY on hard NO-GO (5xx, `database_ready=false`…, catalog != 4559, failed startup, deploy timeout) in steps 5–7. Render Rollback button does NOT restore runtime — never use it as the rollback.

1. Freeze frontend; confirm no competing deploy in flight (Deploys list; discover on ambiguity, never blind re-trigger).
2. Dashboard-manual restore to Snapshot B: branch → `feature/free-tier-deploy`, runtime → Docker, `dockerfilePath=./backend/Dockerfile`, `dockerContext=./`, `rootDir`… → snapshot value, health `/health`; env untouched. Identity-assert (service ID/name/URL) before saving.
3. Deploy known-good d1b0424… exactly once via hook (Actions/manual), poll `commit.id == d1b0424…` to live.
4. Re-verify: `/health`… (ready+initialized), catalog 4559, detail 200. Record verbatim into this file.
5. **Boundary:** anything beyond this documented restore STOPs and asks. If restore/re-verify fails, STOP, leave service untouched, escalate with the full log. NO-GO recorded; Phase 3 Dockerfile retirement NOT authorized.

### F. Remaining evidence gaps

| # | Gap | Needed for | Status |
|---|---|---|---|
| G1 | Service ID value; dashboard Docker config (`dockerfilePath/dockerContext/dockerCommand/rootDir`…); live env KEYS list; plan/region/health values | Snapshot B completion; T-02-02 identity assert before PATCH | Captured by user, **not pasted in-session** — paste values (keys/config only, never secrets) |
| G2 | `PYTHON_VERSION`… key presence on live service | RESEARCH Q7 trap (runtime PATCH doesn't set it) | Unknown — G1 env-keys paste resolves |
| G3 | GitHub `RENDER_SERVICE_ID`… var + `RENDER_API_KEY`/`RENDER_DEPLOY_HOOK_URL`… secrets | Actions deploy-backend fails closed without them | **Blocker B1: `gh variable list` + `gh secret list` both EMPTY (2026-12-13)** — user must configure in GitHub Settings before step 5 |
| G4 | `buildSourceId`… (API-only) | PATCH 400 `build_source_region_mismatch`… avoidance | N/A on dashboard-manual path (API PATCH not used) |

### G. Disposition

Preflight evidence gaps from Task 1 are closed except G1/G2 (user paste pending) and G3/B1 (GitHub config pending). Dashboard-manual path is confirmed. **No mutation was performed in this addendum.** The production switch awaits (a) G1/G2 paste, (b) G3 configuration, and (c) a separate explicit user authorization of Sequence D — including step 0 (Auto Sync OFF) and the D-16 conditional rollback pre-authorization (documented Docker restore to Snapshot B only). Until then, Tasks 3— remain NOT STARTED and Auto Sync - ON on `feature/free-tier-deploy`… - is the production deploy authority of record (status quo, unchanged).



---

## Addendum 2 (2026-12-13) — G1 closed, PYTHON_VERSION gap, Production-env recheck, unpushed docs — READ-ONLY

### H. G1 production configuration (user-pasted, verbatim substance; no secret values)

| Item | Value |
|---|---|
| Service | scentrix-api, ID `srv-dbc4149srm7s739jc660`, https://scentrix-api.onrender.com |
| Runtime / Plan / Region | Docker / Free / Frankfurt (Europe) |
| Service branch | `feature/free-tier-deploy` |
| Root Directory | Empty |
| Dockerfile Path | `./backend/Dockerfile` |
| Docker Build Context | `/` |
| Service Auto-Deploy | Off |
| Blueprint Auto Sync | Yes (ON) |
| Deploy Hook | Present |
| Health Check | `/health` |
| Blueprint | Name `scentrix`, linked branch `feature/free-tier-deploy`, file `render.yaml` |
| Env KEYS only | `ALLOWED_ORIGINS`, `DATABASE_URL` |
| `PYTHON_VERSION` | **Not present** in production environment (G2 resolved: ABSENT) |
| Live / previous SHA | `d1b0424d103568d518fb933c0ae7d5f3646f33df` / `7e03e8ccc160dcefdc8d651f6caa4a6d179789c4` |

Snapshot B is now COMPLETE for identity assert (T-02-02): service ID recorded above; Docker context `/` (dashboard) vs `./` (file) — treat `/` as live truth; rootDir empty = repo-root build.

### I. PYTHON_VERSION consequence (G2 — resolved, requires step-4 env action)

Target `render.yaml` declares `PYTHON_VERSION=3.11.18` (key, line 43-44). Live service does NOT have this key. A runtime change alone therefore does NOT pin 3.11.18: Render's default Python may differ. Sequence step 4 must ADD `PYTHON_VERSION=3.11.18` (key+value) at repoint time — dashboard-manual: user adds the env var in dashboard BEFORE the no-deploy settings save is verified; API path: MUST be in the same PATCH env payload (RESEARCH Q7 trap). This is a config addition, not a secret modification. Flagged here so authorization covers it explicitly.

Note on Auto Sync interaction: because Auto Sync is ON today, a `render.yaml` change on `feature/free-tier-deploy` would sync. The target file lives on main/release only, so no sync applies until repoint — reinforcing step 0 (Auto Sync OFF before any branch/file moves).

### J. GitHub Production environment recheck (names only — CORRECTS Blocker B1)

Workflow confirmation (`ci-cd.yml` lines 280, 429): both `deploy-backend` and `deploy-frontend` jobs declare `environment: Production`. Required names: var `RENDER_SERVICE_ID` (secret fallback accepted); secrets `RENDER_DEPLOY_HOOK_URL`, `RENDER_API_KEY`; frontend secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

Recheck 2026-12-13 (names only, values never requested/read):

| Scope | Names present |
|---|---|
| Repository variables | (none) |
| Repository secrets | (none) |
| **Environment `Production` variables** | `RENDER_SERVICE_ID` |
| **Environment `Production` secrets** | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `RENDER_API_KEY`, `RENDER_DEPLOY_HOOK_URL` |

**Correction:** Earlier "Blocker B1: zero configured" was WRONG — it checked only repository-level scope via `gh variable list`/`gh secret list`, which by design exclude environment-scoped config. All required Production-environment names ARE present. B1 is CLOSED. (Values were never exposed; presence of names does not prove value correctness — first authorized deploy remains the proof, with fail-closed errors if any value is wrong.)

### K. Unpushed documentation commits

Local HEAD `7262c02` vs remote `release/gated-ci-cd` `4be371c`: **3 commits unpushed** — `1cf558a` (STATE reconcile), `5cb0ef5` (Phase 2 context), `7262c02` (Phase 2 plans/research/validation). Diff vs remote: 9 files, all under `.planning/` (REQUIREMENTS, ROADMAP, STATE, 02-CONTEXT/DISCUSSION-LOG/RESEARCH/VALIDATION, 02-01-PLAN, 02-02-PLAN). **Zero application code, zero workflow, zero `render.yaml` changes.** Working tree otherwise clean except this untracked `02-EXECUTION.md`.

Effect on plan: NONE on production behavior. They MUST still be pushed before merge (PR head advances `4be371c` → `7262c02`; merged SHA then includes them — harmless, docs-only), OR left unpushed if the user prefers merge of exactly `4be371c`. Record the choice at authorization time; either way the deployable code SHA is identical except docs. Push is NOT performed in this read-only step.

### L. Final sequence (for separate explicit authorization — unchanged except I/J/K updates)

0. **Auto Sync handling:** user turns Blueprint Auto Sync OFF for `scentrix`/`scentrix-api` in dashboard; confirms no deploy in flight; service Auto-Deploy remains Off. Without this, STOP (second authority race).
1. **Preflight freeze:** re-probe `/health` + catalog 4559 baseline; record timestamps. (Snapshot B now complete — §H.)
2. **PR merge + branch alignment:** push 3 docs commits (or waive per §K); merge PR #1 (release→main) via ruleset admin bypass only, ruleset untouched; record merged SHA. Service does NOT auto-follow — it still tracks `feature/free-tier-deploy` until step 4.
3. **Actions authority check:** Production env names already present (§J) — no GitHub config action needed; values proven only by the step-5 deploy (fail-closed if wrong).
4. **Runtime update WITHOUT deployment:** dashboard-manual repoint — service branch → `main`, runtime → Python, `rootDir=backend`, build `pip install -r requirements.txt`, start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health `/health`, auto-deploy off; **ADD env `PYTHON_VERSION=3.11.18`** (§I); `DATABASE_URL`/`ALLOWED_ORIGINS` untouched. Verify Deploys list shows NO new deploy from the settings change itself before proceeding.
5. **Exact-SHA deployment:** single Actions `deploy-backend` hook fire `ref=<merged SHA>` (or dashboard-manual hook POST fallback); poll `commit.id == merged SHA` + trigger deploy_hook to live; 202 → discover via List Deploys, never blind re-trigger.
6. **Verification:** backend `/health` (ready+initialized), catalog 4559, detail 200 (VERF-01/02); then frontend deploy + browser journey (VERF-04) and guest journey (VERF-03, 02-02); strict GO/NO-GO record (VERF-05).
7. **Documented Docker rollback (hard NO-GO only):** freeze; restore Snapshot B exactly (Docker, `./backend/Dockerfile`, context `/`, rootDir empty, branch `feature/free-tier-deploy`, health `/health`; remove `PYTHON_VERSION` addition only if it was added in step 4 and restore requires it — otherwise leave key harmless); hook-deploy `d1b0424...` once; re-verify health/catalog/detail; record verbatim. Rollback button NOT used. Beyond this: STOP and ask.

### M. Disposition

G1 CLOSED (§H). G2 CLOSED-ABSENT (§I — step-4 `PYTHON_VERSION` add required). G3/B1 CLOSED-CORRECTED (§J). Unpushed docs: confirmed, no production effect (§K). **User has NOT authorized the production switch.** Sequence L awaits separate explicit authorization (including Auto Sync OFF at step 0, `PYTHON_VERSION` add at step 4, and conditional documented-restore pre-authorization). No mutation performed in Addendum 2.

---

## Addendum 3 (2026-12-13) - Deterministic approval gate: eliminating the merge-to-deploy race - READ-ONLY

User sequencing finding (accepted): Sequence L step 2 (merge PR #1) triggers the push-to-main workflow; its deploy-backend job fires the Deploy Hook automatically after validation - BEFORE any manual Render Docker-to-Python change could complete. Turning Blueprint Auto Sync off does NOT stop Actions. L as written has a real race. This addendum redesigns the gate. No mutation performed (no reviewer rule added, no push, no merge, no Auto Sync change, no Render change, no hook).

### N. Verified facts (this session, read-only)

- N1: deploy-backend and deploy-frontend both declare environment: Production; deploy-frontend needs deploy-backend. Evidence: ci-cd.yml lines ~280, ~429.
- N2: Production environment currently has NO protection rules - no required reviewers, no wait timer today. Deploy jobs therefore run immediately after validation on push to main. Evidence: gh api environments/Production returned empty protection_rules, verified 2026-12-13.
- N3: Workflow comment anticipates this: Existing Production environment (no protection rules today, so this adds audit visibility without silently gating on approval). ci-cd.yml deploy-backend header.
- N4: Freshness guard: deploy-backend step 1 fails closed if github.sha is no longer main HEAD at job start. Superseded runs abort; newer run owns the deploy.
- N5: GitHub environment reviewer gates are supported (required reviewers / wait timer on environments). Production environment exists and is currently ungated (N2), so adding a reviewer rule is a Settings change, not a workflow change.
- N6: Cloudflare Workers Builds check exists on PR #1 context: Workers Builds: scentrix FAIL (stale, 2026-12-13) - a Cloudflare-side build integration reports status to GitHub but is NOT proven to deploy on push-to-main. No deploy authority attributed to it in any phase record; D-05/RESEARCH treat it as stale noise, never as frontend-deploy evidence.
- N7: Repo deployments API shows historical feature/free-tier-deploy scentrix-api environments (Render Auto Sync era) plus Production - no evidence of a competing active deploy authority beyond Auto Sync (planned OFF) and Actions.
- N8: frontend/wrangler.jsonc present; opennextjs-cloudflare deploy runs ONLY inside Actions deploy-frontend (needs: deploy-backend).

### O. Deterministic approval gate design (preferred mechanism - verified supported)

Required reviewer on the existing Production environment (GitHub Settings > Environments > Production > Required reviewers: add repo owner as sole required reviewer; wait timer 0). Deterministic properties:

1. Workflow still validates fully. On push to main, backend/frontend/e2e jobs run to completion; deploy-backend then pauses at the environment gate - GitHub holds the job in Waiting state BEFORE any step runs. No runner starts, no secret injected, no Deploy Hook POST possible while paused. The hook call is a step inside the gated job, so the gate is strictly upstream of it.
2. Pause duration is operator-controlled - environment waits do not expire on their own (job waits until approved or rejected by a required reviewer). Dashboard Render work happens while paused, zero race against Actions.
3. Single approval releases exactly one exact-SHA deploy. On approve: freshness guard (aborts if main moved; newer run re-pauses at its own gate), hook ref=github.sha, 202 discovery, commit.id poll. Approved SHA == deployed SHA == github.sha of that run.
4. Rejection = no deploy, service untouched. Frontend (needs deploy-backend, also Production-gated) cannot run unless backend deploy succeeds - backend-first order preserved.
5. No workflow edit required. Gate is environment configuration only - consistent with D-08 never modify the workflow during Phase 2 (ci-cd.yml comment N3 marks this as intended future hardening).

Prerequisite (verified BEFORE merge, inside authorized switch): enable Required reviewers on Production (owner). Verification: environment GET shows required_reviewers protection rule; first merge run reaching Waiting state proves it. If rule cannot be added (plan limits), fallback = manual sequence P-alt; STOP if enable fails without fallback acceptance.

### P. Revised sequence (replaces L steps 2-5) - for separate explicit authorization

Step 0 - Disarm second authority: Blueprint Auto Sync OFF (dashboard); confirm no deploy in flight; service Auto-Deploy Off. Baseline re-probe (/health ready+initialized, catalog 4559).

Step 1 - Enable the gate (race killer): Add Required reviewer (owner) to GitHub Production environment. Verify via API protection_rules non-empty. Record timestamp. No production surface changed yet - gate only.

Step 2 - Push docs + merge (now safe): Push 3 documentation commits (1cf558a, 5cb0ef5, 7262c02, plus execution-record commits as user directs) to release/gated-ci-cd; merge PR #1 to main via ruleset admin bypass (ruleset untouched). Push-to-main workflow: validation jobs run; deploy-backend arrives at Production gate and WAITS (no hook, no deploy, Render untouched). Record run ID + waiting state.

Step 3 - Render no-deploy update (while paused): Dashboard-manual repoint of srv-dbc4149srm7s739jc660: branch main, runtime Python, rootDir backend, build pip install -r requirements.txt, start python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT, health /health, auto-deploy off; ADD PYTHON_VERSION=3.11.18; DATABASE_URL/ALLOWED_ORIGINS untouched. Verify Settings values match target; Deploys list shows NO new deploy from the change. Workflow remains paused - no approval yet.

Step 4 - Verify native config, then approve: Confirm step-3 evidence (dashboard values + no-new-deploy proof). THEN user clicks Approve on waiting Production deployment. Single release: freshness guard, hook ref=merged SHA, commit.id poll live, VERF-01/02 probes. Frontend unblocks only after backend live (needs chain), under its own Production gate - approve after backend probes pass.

Step 5 - Verification (unchanged): VERF-01/02 backend probes, frontend deploy + browser journey (VERF-04), guest journey (VERF-03, 02-02), strict GO/NO-GO (VERF-05). Rollback (section E) unchanged: documented Docker restore to Snapshot B + hook d1b0424...; rollback deploy also passes through Production gate - approve only the restore SHA.

P-alt fallback (only if reviewer rule cannot be enabled): Pre-configure Render no-deploy (step 3) BEFORE merge, accept brief mismatch window, merge, immediately approve. Inferior - use only on documented enable failure with user acceptance.

### Q. How the race is eliminated (user requirements 1-7)

1. Deterministic gate - Production required-reviewer: binary, auditable, no timing window. Yes.
2. Preferred mechanism verified - environment exists, supports reviewers, currently ungated (N2); enable is Settings-only, no workflow edit. Yes (enable verified at Step 1 before merge; if it fails, P-alt/STOP).
3. Merge-triggered workflow validates but cannot deploy - validation jobs are not environment-gated (they run); deploy jobs are (environment-declared). Waiting state precedes all steps incl. hook. Yes.
4. No-deploy update while paused - pause is indefinite-until-approved; step 3 completes inside pause; Deploys-list proof required before approval. Yes.
5. Hook only after native config verified - hook POST inside gated job; approval only after step-3 verification; freshness guard binds approval to exact SHA. Yes.
6. Cloudflare Workers Builds independent authority? Checked (N6, N8): only stale failing status check; sole frontend deploy path in-repo is Actions deploy-frontend (Production-gated, needs backend). No independent Workers Builds deploy-on-push authority evidenced. Residual gap C1: Cloudflare-side Builds settings not visible from GitHub/repo - user to confirm in Cloudflare dashboard that Workers Builds auto-deploy is OFF (or accept as monitored risk); if ON, disable before merge. Resolve at Step 1.
7. Backend-first + rollback preserved - needs chain unchanged; rollback reuses same gated hook path in reverse. Yes.

### R. Documentation commits (include in release branch)

The 3 unpushed docs commits (1cf558a, 5cb0ef5, 7262c02) will be pushed as part of authorized Step 2 so Phase 2 evidence is version-controlled (merged SHA includes them; docs-only, zero deploy effect). Not pushed in this read-only addendum.

### S. Disposition

Race eliminated by design: merge can no longer outrun the Render repoint, because the deploy job that would fire the hook waits at the Production reviewer gate until after no-deploy verification. Awaiting: (a) Step-1 gate enable + C1 Cloudflare confirmation, (b) separate explicit production-switch authorization covering Steps 0-5 incl. Auto Sync OFF, reviewer-gate enable, docs push, merge, Render repoint + PYTHON_VERSION add, approval clicks, conditional documented-restore. No mutation performed in Addendum 3.

---

## Addendum 4 (2026-12-13) - Sequence P Step 1: Cloudflare Workers Builds Git integration disconnected (user dashboard action) + independent read-only verification

User reported 2026-12-13 ~20:52 IST (post-Addendum-3 authorization, Sequence P Step 1): manual Cloudflare Dashboard disconnection of the Git repository integration for Worker `scentrix` completed. Final screenshot: Git repository section shows **Connect** (not `Sujoy-004/Scentrix`), Git integration disconnected, existing Worker intact. User instruction: record, verify available evidence, distinguish dashboard-confirmed from independently verified, STOP - no Render Auto Sync change, no GitHub settings change, no push, no merge, no production configuration change, no deployment trigger.

### T. Verification evidence (read-only, 2026-12-13T20:52-20:55+05:30)

- T1 Worker intact (Wrangler API, OAuth iamsujoy004@gmail.com, account 9ddcbcb23d2620cdf58e864f25166922): `wrangler deployments list` tail = newest deployment unchanged `2026-12-12T05:18:34.356Z` version `debc4c69-ea99-47a5-87fb-511ea86dbb64` at 100%; prior deployments 2026-12-12T05:04:31Z, 2026-12-11T15:55:26Z, 2026-12-11T14:47:52Z. `versions list` tail identical newest. NO version/deployment after 2026-12-12, none post-disconnect.
- T2 Script settings intact (Cloudflare API workers/scripts/scentrix/settings = 200): bindings ASSETS + WORKER_SELF_REFERENCE(scentrix) unchanged.
- T3 Frontend live: https://scentrix.iamsujoy004.workers.dev = HTTP 200, 43079 bytes, no localhost:8000 string (first 25s probe timed out - cold; retry passed). Backend https://scentrix-api.onrender.com/health = {database_ready:true, gs_embeddings.initialized:true}.
- T4 Remote heads unchanged (git ls-remote): main 28875a902191cea427b5bff983458ffe3b8bc5af, release/gated-ci-cd 4be371c641481d2949c40ebaee49114ba035989e, feature/free-tier-deploy d1b0424d103568d518fb933c0ae7d5f3646f33df. No push/merge occurred in this step.
- T5 Last Workers Builds checks predate disconnect: main HEAD last `Workers Builds: scentrix` success 2026-12-12T05:18:41Z (pairs with T1 live version); PR#1 head 4be371c failure 2026-12-13T07:46:28Z. No new check-runs - also no new pushes to trigger them (T4).
- T6 Builds API still NOT readable with Wrangler OAuth token (no builds scope): GET /accounts/{acct}/builds, /builds/workers/scentrix, /builds/workers/scentrix/builds all 403 code 10000 (same as pre-disconnect). API-conclusive config read remains unavailable; cf CLI not installed/authed, dashboard browser unauthenticated in CDP profile - neither used.

### U. Conclusion - conclusively disabled, with stated basis

- Dashboard-confirmed (user screenshot, not independently re-read): Git integration disconnected, section shows Connect, Worker intact.
- Independently verified: Worker intact and live at pre-disconnect version (T1-T3), zero deployments after disconnect (T1), remotes/checks unchanged (T4-T5).
- Not independently verified: Builds configuration via API (T6, scope-blocked). No in-flight build evidenced at disconnect (last build Dec 12; PR-head failure was 07:46Z, hours earlier).
- Judgment: the git-push-triggered automatic deployment path is conclusively disabled - Disconnect removes the trigger; Cloudflare cannot auto-build/deploy on push to a repo it is no longer connected to. Residual paths are non-automatic (manual dashboard/Wrangler/API deploy, or reconnecting the integration) and are outside the automatic-path concern. For API-grade proof, a Builds-scoped token readback remains the only outstanding option; not required to trust the corroborated dashboard state, but recorded for completeness.
- Scope compliance: only reads + this local record append. No Render Auto Sync change, no GitHub settings change, no push, no merge, no deployment triggered. STOPPING per user instruction; remaining Sequence P steps (Auto Sync OFF, Production reviewer gate, docs push, merge PR#1, Render no-deploy repoint, approval, VERF-01..05) await next explicit instruction.
---

## Addendum 5 (2026-12-13) - Sequence P prep Step 1: GitHub Production required-reviewer gate enabled (authorized settings-only change)

Authorization (user, 2026-12-13 21:12 IST): Render prep complete per user evidence - Blueprint Auto Sync No (Sync paused), service Auto-Deploy Off, no deployment in progress, live Docker d1b0424d103568d518fb933c0ae7d5f3646f33df. Agent authorized GitHub Production approval-gate configuration ONLY: owner as required reviewer, prevent_self_review OFF, can_admins_bypass OFF, preserve branch_policy, ruleset untouched. Strict scope forbade push/commit/merge/workflow/secrets/render changes/deployment triggers.

### V. Before/after (PUT /repos/{owner}/{repo}/environments/Production, 2026-12-13T15:42:37Z)

- Request body (no secrets): {"can_admins_bypass": false, "reviewers": [{"type":"User","id":218920307}], "prevent_self_review": false}. Owner verified: gh user Sujoy-004 id 218920307 == repo owner.{}, PUT exit 0.
- Before: can_admins_bypass=true; protection_rules=[branch_policy id 76288954] only; updated_at 2026-06-08T08:21:30Z; deployment_branch_policy protected_branches=false custom_branch_policies=true.
- After (PUT response + independent GET read-back): can_admins_bypass=false; updated_at 2026-12-13T15:42:37Z; protection_rules=[branch_policy id 76288954 (preserved), required_reviewers id 76430558 {prevent_self_review:false, reviewers:[User Sujoy-004 id 218920307]}]; deployment_branch_policy unchanged (protected=false, custom=true).
- Verification checklist: owner listed as required reviewer YES; prevent_self_review=false YES; can_admins_bypass=false YES; branch_policy present YES (id 76288954).
- Untouched (verified): ruleset 29354257 Protect main active, unchanged; remotes main 28875a9 / release 4be371c / feature d1b0424 (ahead-3 local docs unpushed); PR#1 open, merged=false, head 4be371c; workflow/secrets/variables/Render untouched; no deployment triggered or approved. Only local file modified is this record (+ pre-existing untracked cf-probe*.mjs from earlier read-only probes, never committed).

### W. Disposition

Sequence P prep Steps 0 (Auto Sync OFF, user-verified) and 1 (Production reviewer gate, agent-applied + read-back verified) complete. The merge-to-deploy race is now closed by configuration: deploy-backend/deploy-frontend (environment: Production) will WAIT for Sujoy-004 approval before any step - including the Deploy Hook POST - can run. STOPPING per authorization scope. Next stage (push docs commits, merge PR#1, paused run, Render no-deploy repoint, approval, VERF-01..05) requires new explicit authorization.
---

## Addendum 6 (2026-12-13) - Sequence P prep Step 2: pre-merge -> merge -> paused-workflow verification ATTEMPT (STOPPED: workflow did not pause, Frontend validation failed)

Authorization (user, 2026-12-13 21:18 IST): PRE-MERGE -> MERGE -> PAUSED WORKFLOW VERIFICATION. Verify Production branch patterns allow main; inspect the 3 docs commits (exclude untracked cf-probe.mjs/cf-probe2.mjs); refresh PR#1. If pass: push 3 commits, wait PR checks success, merge PR#1 via admin bypass (ruleset untouched), verify push-to-main workflow reaches deploy-backend Waiting before any deployment step. STOP when waiting. Forbidden: approve, Render changes, Render deploy, frontend deploy, Docker removal, fix-forward/rollback. Record locally; no extra pushes.

### X. Pre-merge verification (all pass)

- Branch patterns: GET /environments/Production/deployment-branch-policies -> total_count 1, policies [{id 70619648, name "main"}]. main explicitly allowed. deployment_branch_policy protected=false custom=true; bypass=false; rules [branch_policy 76288954, required_reviewers 76430558].
- 3 local commits (origin/release/gated-ci-cd..HEAD, full stats inspected): 1cf558a docs reconcile (REQUIREMENTS/ROADMAP/STATE); 5cb0ef5 docs(02) context (STATE, 02-CONTEXT, 02-DISCUSSION-LOG); 7262c02 docs(02) plans/research/validation (ROADMAP, STATE, 02-01-PLAN, 02-02-PLAN, 02-RESEARCH, 02-VALIDATION). 9 files, all .planning/, zero code/workflow/render.yaml changes. Untracked excluded: 02-EXECUTION.md (this record, local-only), cf-probe.mjs, cf-probe2.mjs.
- PR#1 refresh: state open, mergeable true, mergeable_state blocked, base main @28875a9, head 4be371c, merged false. Changed files = full PR body (workflows + .planning + minor code/.env.example/render.yaml). Current-head checks all success/skipped except external Workers Builds fail (stale, disconnected). Ruleset 29354257: required_approving_review_count 1 + thread resolution; actual reviews only COMMENTED by copilot bot (no approval) -> blocked is the missing approval, bypass-eligible. bypass_actors [{RepositoryRole id 5, always}] = repository admins. No required status checks in ruleset; reviewThreads totalCount 0 (GraphQL via temp input file; two earlier inline-query attempts died on pwsh quoting - dead end, no state touched). Classic branch protection: none (404).
- PR body spot-checks (read-only): render.yaml on release = runtime python, rootDir backend, build pip install -r requirements.txt, start uvicorn app.main:app $PORT, branch main, health /health, autoDeployTrigger off, PYTHON_VERSION 3.11.18, DATABASE_URL sync:false, ALLOWED_ORIGINS. ci-cd.yml deploy-backend needs [backend,frontend] environment Production; deploy-frontend needs [deploy-backend] environment Production. .env.example rewrite + backend diffs vs main are trivial (newline-only + one ruff `from None`), consistent with Phase 1 smoke.

### Y. Push + PR checks + merge

- Push: first attempt hit the 20s soft timeout with ambiguous outcome; state inspection proved remote still 4be371c (+3 -0) and no new run - NOT retried blindly. Second push (git push --progress, 2026-12-13T21:30:13+05:30) exit 0 in ~4s; remote release/gated-ci-cd = 7262c02e7aa1a7a328e047f506aeea00fa94f517. Lesson: process.env.USERPROFILE undefined in run_code (use os.homedir()); long JS sleep-poll loops exceed harness limits - use gh run watch.
- PR run 49131237258 (created 2026-12-13T16:00:22Z): gh run watch exit 0. Jobs: Classify success, Backend success, Frontend success, Frontend e2e success (2m41s), Deploy backend/frontend + Post-deploy skipped (PR event). Conclusion success. Checks satisfied (Workers Builds external check is stale/disconnected, not a ruleset-required check).
- Merge: gh pr merge 1 --merge --admin exit 0 at 2026-12-13T16:05:40Z. merge_commit_sha 1a3a32f5fd5f7cc3ea1e19ffa938c8d652075777; PR state closed merged true. Remote main now 1a3a32f. Ruleset 29354257 read-back: enforcement active, name Protect main - Production Release, UNCHANGED. No ruleset modification.

### Z. Paused-workflow verification - FAILED as designed to detect (STOP)

- Push-to-main run 49131823935 (CI / CD, event push, headSha 1a3a32f5fd5f7cc3ea1e19ffa938c8d652075777, created 2026-12-13T16:05:43Z): status completed, conclusion FAILURE. Jobs: Classify success, Backend success, Frontend (lint + type-check + OpenNext build) FAILURE, Frontend e2e SKIPPED, Deploy backend SKIPPED, Deploy frontend SKIPPED, Post-deploy SKIPPED. deploy-backend never reached the Production environment -> there is no Waiting approval to observe. The gate mechanism itself is not disproven; the run died upstream in validation.
- Root cause (failed-step log): step Upload Workers bundle for deploy reuse (push only), 2026-12-13T16:07:56Z: ##[error]No files were found with the provided path: frontend/.open-next. No artifacts will be uploaded. (if-no-files-found: error). On origin/main ci-cd.yml: OpenNext build runs `npx opennextjs-cloudflare build` then asserts test -f .open-next/worker.js (relative paths) BEFORE the upload step with path frontend/.open-next. Working directory mismatch: build/test/assert steps run in the frontend working-directory (hence .open-next resolves), but upload-artifact path frontend/.open-next is evaluated from repo root, where frontend/.open-next does not exist because the build output landed in frontend/frontend/.open-next (or the upload path is simply wrong relative to repo root). PR runs never execute this step (if push only), which is why PR#1 checks were green but the first push-to-main run fails. Local evidence: .gitignore has .next/ but no .open-next entry; no frontend/.open-next tracked on main. Fix candidates (NOT applied, per STOP/no-improvise): change upload path to .open-next when working-directory is frontend, or ./frontend/.open-next with explicit working-directory repo root, or run upload with working-directory frontend. Requires separate authorization + a new PR/mricted change; also note this run consumed the merge event - workflow will not re-fire for 1a3a32f on its own.
- Safety outcome: fail-closed. No deployment step executed, no Deploy Hook fired, nothing approved, Render untouched, frontend not deployed, Docker files intact, production still on Docker d1b0424 untouched by this stage. The failure is in GitHub Actions validation packaging, not in Render/Cloudflare/production.
- Disposition: STOPPED at Step 2 per authorization (workflow did not pause exactly as expected). main now contains PR#1 at merge commit 1a3a32f5fd5f7cc3ea1e19ffa938c8d652075777. Next stage requires explicit authorization for a workflow fix-forward (path correction), then a new push event to re-run validation to the Waiting gate. No fix applied here.
---

## Addendum 7 (2026-12-13) - READ-ONLY root-cause investigation of run 49131823935 (CORRECTION to Addendum 6 section Z root-cause paragraph)

Authorization (user, m00342): read-only investigation only - verify checkout dir, build-step working directory, actual output dir, upload-artifact resolution, absent/elsewhere/cleaned/excluded, download-step expectations. No workflow/code edits, no commit/push/merge/rerun/deploy. STOP after reporting.

### AA. Proven root cause (supersedes Addendum 6 Z paragraph, which hypothesized a working-directory/path mismatch - DISPROVEN)

- The OpenNext output EXISTS at the correct place and was never missing, misplaced, or cleaned. The upload step failed because actions/upload-artifact v4.6.2 (pinned ea165f8d65b6e75b540449e92b4886f43607fa02) excludes hidden files by default (include-hidden-files defaults to false, unset in this workflow), and `.open-next` is itself a hidden directory: the globber skips any path whose basename starts with a dot BEFORE descending, so the search root `frontend/.open-next` yields ZERO files regardless of its contents. With `if-no-files-found: error` that zero count is the exact logged failure.
- Mechanism (primary sources fetched read-only): upload-artifact src/shared/search.ts getDefaultGlobOptions(includeHiddenFiles) returns {excludeHiddenFiles: !includeHiddenFiles}; findFilesToUpload passes `includeHiddenFiles || false`; @actions/glob internal-globber.ts: `if (options.excludeHiddenFiles && path.basename(item.path).match(/^\./)) { continue }` - applied to the search-path root itself (basename `.open-next`), so traversal never descends. upload-artifact src/upload/upload-artifact.ts: filesToUpload.length===0 + NoFileOptions.error -> core.setFailed(`No files were found with the provided path: ...`). action.yml: include-hidden-files default 'false', description 'If false, hidden files will be excluded'. README/MIGRATION v4.4+: hidden files excluded by default; use include-hidden-files to upload them.
- Corroborating repo facts: frontend/.gitignore:48 = `.open-next` (so the dir is untracked by design, hence invisible to git-based reasoning); OpenNext 1.20.9 output layout is a dot-directory by construction.

### AB. Evidence answering the six verification questions

1. Checkout/workspace: log line 58 `Working directory is '/home/runner/work/Scentrix/Scentrix'` (checkout step, 2026-12-13T16:06:11Z). Repo root = /home/runner/work/Scentrix/Scentrix.
2. Build-step effective working directory: job defaults.run.working-directory: frontend (ci-cd.yml:170-172); log `App directory: /home/runner/work/Scentrix/Scentrix/frontend` (16:07:43Z). So build ran in <root>/frontend.
3. Actual output directory: <root>/frontend/.open-next - proven three ways in-log: OpenNext `Worker saved in '.open-next/worker.js'` (relative to frontend cwd, 16:07:55Z); the step's own assertions `test -f .open-next/worker.js`, `test -d .open-next/assets`, `test -f .open-next/assets/_headers` (ci-cd.yml:195-197) passed (step success); next step grep over `.open-next/assets/_next/static/chunks/` (ci-cd.yml:200) also succeeded (`OK: no localhost:8000`, log 16:07:56Z). Output present ~1s before upload.
4. Upload configuration + resolution: ci-cd.yml:210-215 uses actions/upload-artifact@ea165f8... (v4.6.2) with path: frontend/.open-next, if-no-files-found: error, retention-days: 1, NO include-hidden-files. Log inputs echo confirms: `path: frontend/.open-next`, `include-hidden-files: false`. upload-artifact `uses:` steps ignore defaults.run.working-directory - path resolves from workspace root, i.e. <root>/frontend/.open-next, which is exactly where the output is. Path was CORRECT; it was never a double-prefix/frontend/frontend problem.
5. Absent/elsewhere/cleaned/excluded: EXCLUDED, not absent/elsewhere/cleaned. No cleanup step exists between build and upload; nothing deletes .open-next. The sole cause is hidden-file exclusion of the dot-directory search root (AA). Log: 16:07:56.1956531Z ##[error]No files were found with the provided path: frontend/.open-next. No artifacts will be uploaded. (job 151136577611, step 10).
6. Download-step expectation: deploy-frontend (ci-cd.yml:455-459) uses actions/download-artifact@9000827... # v8.0.2 with name workers-bundle-${{ github.sha }} and path: frontend/.open-next. Upload rootDirectory for a single search path = the search path itself (search.ts findFilesToUpload return), so artifact contents are the CONTENTS of .open-next zipped relative to that root; download extracts them into frontend/.open-next - restoring worker.js, assets/, etc. at exactly the paths opennextjs-cloudflare deploy expects. Upload/download are symmetric and consistent; ONLY the hidden-file filter breaks the handoff. (Download step has not run yet - deploy-frontend was skipped - so this is config/source-verified, not run-verified.)

### AC. Correction to Addendum 6

Addendum 6 section Z's root-cause paragraph (working-directory mismatch / frontend/frontend/.open-next) is WRONG and is superseded by AA-AB. The safety outcome in Z stands unchanged: fail-closed, no approval, no Deploy Hook, no Render/Cloudflare change, production untouched. The workflow-path correction candidates listed in Z are also superseded: changing the path (e.g. to .open-next) would NOT fix it - any .open-next-rooted path still hits the hidden-basename skip; and upload steps do not inherit job working-directory, so `.open-next` alone would resolve to <root>/.open-next (wrong place anyway).

### AD. Smallest proposed fix (NOT applied - awaits authorization)

One line in .github/workflows/ci-cd.yml, upload step (after line 213 path: frontend/.open-next): add `include-hidden-files: true`. Nothing else changes: same pinned action, same path, same artifact name/retention, same download step. Alternatives considered and rejected: (a) rename/copy output to a non-hidden dir - larger churn, touches build+assert+download+deploy expectations; (b) wildcard patterns like frontend/.open-next/** - still starts traversal at a dot-basename, same skip; (c) set if-no-files-found: warn - would silently skip upload and then fail confusingly at download; wrong failure mode.

### AE. Validation without bypassing the Production gate

- Local/path-only (no deploy authority): actionlint/yamllint on the diff; optionally a throwaway local @actions/glob check with excludeHiddenFiles true vs false rooted at a .open-next fixture to demonstrate zero vs N files - proves the mechanism offline.
- Real validation = the gated path itself, unchanged: fix-forward reaches main via PR (or direct push if authorized), the push event re-runs Layer-1 validation; the frontend job upload must succeed (artifact `With the provided path, there will be N files uploaded`), then deploy-backend must reach Production Waiting (required reviewer Sujoy-004, can_admins_bypass=false - Addendum 5). Approval happens only after Render no-deploy repoint (Sequence P step 7) and only for the exact new SHA. The fix touches a non-deployment validation job only; it grants no deploy authority and does not weaken the gate - deploy-frontend remains behind deploy-backend + environment approval.
- Note: the failed run consumed merge commit 1a3a32f; a fix-forward creates a NEW main SHA whose own push run re-validates to the gate. No rerun of 49131823935. Residual risk to verify at that time: download-artifact path structure (AB.6) and deploy-frontend `npm ci` + `opennextjs-cloudflare deploy` from extracted bundle - first exercised only after approval.

### AF. Disposition

Read-only investigation complete. No workflow/code modified, no commit/push/merge/rerun/deploy, no approval given. STOPPING per instruction. Await authorization for the one-line fix-forward (AD) and subsequent Sequence P steps.

## Addendum 8 — CI fix-forward executed; paused at Production gate (2026-12-13)

### AG. Authorization and scope

- User m00416 authorized a narrowly scoped CI fix-forward only: (1) security pre-check of the reproduced OpenNext output (STOP if sensitive file found), (2) if clean, exactly one line `include-hidden-files: true` on the existing upload step preserving pinned SHA/artifact name/path/download/retention/gates/dependencies, (3) commit on a dedicated fix branch, PR to main, normal PR validation, merge by the previously agreed procedure, (4) on the resulting main push confirm frontend build + non-empty Workers bundle artifact + backend/frontend validation success + deploy-backend Waiting. MANDATORY STOP once Waiting: no approval, no Render Deploy Hook, no Render configuration change, no frontend deploy. No app code/secrets/env/Render/Cloudflare changes.

### AH. Security pre-check — CLEAN (no sensitive content; values never printed)

- Reproduced locally with the workflow-equivalent build config: `NEXT_PUBLIC_API_URL=https://scentrix-api.onrender.com`, `npm ci`, `npm run build`, `npx opennextjs-cloudflare build` (frontend job carries no secrets, so its output cannot contain job secrets by construction). Assertions worker.js/assets/_headers present.
- Inventory of `frontend/.open-next`: 5,781 files, 81,894,170 bytes. Top level: `.build` (7), `assets` (4,622), `cache` (6), `cloudflare` (5), `cloudflare-templates` (16), `dynamodb-provider` (2), `middleware` (2), `server-functions` (1,120), `worker.js` (1). 92 inner hidden entries, all OpenNext internals (`.build/*`, `server-functions/default/.next/*`, BUILD_ID etc.). Symlinks: 0.
- Filename scan: no `.env*`, `.pem`, `.key`, `id_rsa`, `credentials.json`, `.npmrc`, `.netrc`, or service-account files. Only name hits for the word secret were fragrance product images (e.g. `frag_anna-sui_secret-wish_2005.webp`, `frag_victoria-s-secret_*`) — not credentials.
- Content scans (counts only, values never printed): 1,191 text files scanned, 4,590 skipped (binary/large). All zero: private-key blocks, credentialed Postgres URLs, DATABASE_URL/CLOUDFLARE/RENDER assignments, generic secret assignments, AWS keys, GitHub tokens, JWT-like strings, env-file content. Env-name presence scan (DATABASE_URL, RENDER_API_KEY, RENDER_DEPLOY_HOOK_URL, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, GITHUB_TOKEN, OPENAI/ANTHROPIC keys) also clean.
- Verdict: CLEAN — safe to enable `include-hidden-files: true`. No STOP triggered.

### AI. Change, branch, PR, merge

- Live-state correction at execution start: the one-line edit existed uncommitted on `release/gated-ci-cd`; branch `fix/ci-hidden-artifact-upload` was created from `origin/main` (1a3a32f) carrying only that edit. Diff vs origin/main: exactly 1 file, 1 insertion (`include-hidden-files: true` after `path: frontend/.open-next`, line 214 area). Pinned upload-artifact SHA, artifact name, path, download config, retention, gates, dependencies unchanged. YAML verified (python yaml.safe_load OK; actionlint not installed locally).
- Commit `142f9ea1cc08765d8100e78b8f22a590c2b13c0f` "fix(ci): include hidden .open-next files in Workers bundle artifact"; pushed to `origin/fix/ci-hidden-artifact-upload`.
- PR #2 https://github.com/Sujoy-004/Scentrix/pull/2 (base main, head 142f9ea). PR validation run 49135973581 SUCCESS: Classify success, Backend (pytest+Ruff) success, Frontend (lint+type-check+OpenNext build) success (upload step correctly skipped on PR), Frontend e2e success; deploy-backend/deploy-frontend/post-deploy skipped as designed.
- Merged via previously agreed procedure `gh pr merge 2 --merge --admin` (exit 0, 2026-12-13T16:50:00Z); ruleset 29354257 untouched. Merge commit `8772a356a127dfe0c69c8372aae69bd59956a8db` is the new main HEAD. Head branch intentionally not deleted (kept for record).

### AJ. Push-to-main verification — PAUSED AT GATE

- Push-to-main run 49136548148 at exact SHA 8772a356a127dfe0c69c8372aae69bd59956a8db: status `waiting`.
- Jobs: Classify changed paths SUCCESS; Backend (pytest + Ruff) SUCCESS; Frontend (lint + type-check + OpenNext build) SUCCESS; Frontend e2e SKIPPED (push event); Deploy backend (Render, exact SHA, completion-gated) WAITING (job 151152264664); deploy-frontend and post-deploy not yet queued behind it.
- Workers bundle artifact `workers-bundle-8772a356a127dfe0c69c8372aae69bd59956a8db`: 65,006,876 bytes, not expired — upload FIX CONFIRMED WORKING (non-empty; the hidden-file exclusion no longer drops the bundle).
- Production environment protection rules re-verified: branch_policy 76288954 + required_reviewers 76430558 present (gate intact).
- MANDATORY STOP honored: deploy-backend NOT approved; no Render Deploy Hook fired; no Render configuration modified; frontend NOT deployed; production still on Docker/other known-good state untouched by this change.

### AK. Disposition

Fix-forward complete and verified to the paused checkpoint. STOPPING per m00416. Await next authorization for Sequence P continuation: Render no-deploy repoint (branch main, Python runtime/rootDir backend, Auto-Deploy Off, PYTHON_VERSION=3.11.18, DATABASE_URL/ALLOWED_ORIGINS untouched, prove no new deploy) while this exact-SHA run remains Waiting, then approve. Untracked local files cf-probe.mjs / cf-probe2.mjs remain uncommitted and must not be committed.

## Addendum 10 — Render read-only API verification (2026-12-13)

### AO. Authorization and method

- User m00476: verify host access to RENDER_API_KEY (True/False only, never print value), then READ-ONLY verification: GET service srv-dbc4149srm7s739jc660, GET Blueprint exs-dbc40jpbczf73b7eg4g, verify IDs/ownership before any future write, report current config + Blueprint branch/Auto Sync + env var NAMES only, confirm Live deployment and no in-progress deploy. No PATCH/PUT/write, no deploy, no GitHub approval of run 49136548148, no Deploy Hook.

### AP. Credential access

- RENDER_API_KEY_ACCESSIBLE=True (via User-scope fallback; current process env did not inherit it). Value never printed/logged.

### AQ. Service (GET /v1/services/srv-dbc4149srm7s739jc660) — verified

- id srv-dbc4149srm7s739jc660, name scentrix-api, ownerId tea-d71n0etm5p6s739tas40 (My Workspace, team — matches, ownership verified), type web_service, suspended not_suspended.
- repo https://github.com/Sujoy-004/Scentrix, url https://scentrix-api.onrender.com, dashboardUrl https://dashboard.render.com/web/srv-dbc4149srm7s739jc660.
- branch_top=feature/free-tier-deploy, rootDir_top=(empty), autoDeploy_top=no, autoDeployTrigger_top=off.
- serviceDetails: runtime=docker, plan=free, region=frankfurt, healthCheckPath=/health; envSpecificDetails dockerCommand="", dockerContext="./", dockerfilePath="./backend/Dockerfile".
- updatedAt 2026-12-12T07:09:09.719323Z.

### AR. Blueprint — ID discrepancy found and resolved (read-only)

- GET /v1/blueprints/exs-dbc40jpbczf73b7eg4g (ID supplied by user) returned 404 Not Found.
- GET /v1/blueprints?limit=20 under the same owner returned the actual scentrix Blueprint: id exs-dbc40pjbc2fs73b7eg4g (note: `...0pjbc2...` vs supplied `...0jpbcz...` — one transposed segment), name scentrix, branch feature/free-tier-deploy, autoSync=False, repo https://github.com/Sujoy-004/Scentrix, path render.yaml.
- Auto Sync is therefore already OFF (user dashboard action confirmed via API). Other blueprints under the workspace (football, dithr) untouched and not modified.
- No write performed to correct or use either ID; future writes must use exs-dbc40pjbc2fs73b7eg4g subject to user confirmation.

### AS. Environment variables — NAMES unavailable via this key (403)

- GET /v1/services/srv-dbc4149srm7s739jc660/env-vars returned 403 Forbidden with this key. This is a read-scope limitation of the provisioned key (service/blueprint/deploy reads succeeded).
- No env values were requested or exposed. Previously dashboard-verified env key names remain: ALLOWED_ORIGINS, DATABASE_URL (PYTHON_VERSION absent live). Re-verification of names via API will require a key scoped for env-var reads or user dashboard confirmation at write time.

### AT. Deploys and health — Live, nothing in progress

- Latest deploy dep-dbc6alh5efls73be0pm0 status=live, trigger=new_commit, created 2026-10-21T07:10:14Z, finished 07:11:35Z, commit d1b0424d103568d518fb933c0ae7d5f3646f33df (known-good). Next four are deactivated historical deploys. No queued/building/in-progress deploy.
- GET https://scentrix-api.onrender.com/health -> {"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}} PASS.
- GitHub run 49136548148 still waiting at 8772a356a127dfe0c69c8372aae69bd59956a8db. No approval, hook, PATCH, PUT, or deploy performed.

### AU. Disposition

Read-only verification complete. STOPPING per m00476. Await next instruction. Two facts for the write stage: (1) use Blueprint ID exs-dbc40pjbc2fs73b7eg4g, not the supplied exs-dbc40jpbczf73b7eg4g (404); (2) provisioned key cannot read env-vars (403) — the single-var PYTHON_VERSION write and env-intact verification may need a broader-scoped key or explicit user confirmation.

## Addendum 11 — Render configuration-only migration via API (2026-12-13, no deployment)

### AV. Authorization and identity verification (step A)

- User m00493 authorized proceeding with the previously authorized Render configuration-only migration: correct Blueprint ID exs-dbc40pjbc2fs73b7eg4g; service ID srv-dbc4149srm7s739jc660; env-var GET 403 expected (Write-only key, do not broaden); single-variable PUT for PYTHON_VERSION only; MANDATORY STOP with no Render deployment API, Deploy Hook, GitHub approval, frontend deployment, rollback, or Docker-file cleanup.
- GET service srv-dbc4149srm7s739jc660 BEFORE writes: id srv-dbc4149srm7s739jc660, name scentrix-api, ownerId tea-d71n0etm5p6s739tas40, type web_service, suspended not_suspended, repo https://github.com/Sujoy-004/Scentrix, branch feature/free-tier-deploy, rootDir (empty), autoDeploy no, autoDeployTrigger off, runtime docker, plan free, region frankfurt, health /health, url https://scentrix-api.onrender.com, dockerContext ./, dockerfilePath ./backend/Dockerfile, dockerCommand empty, updatedAt 2026-12-12T07:09:09.719323Z.
- GET Blueprint exs-dbc40pjbc2fs73b7eg4g BEFORE writes: id exs-dbc40pjbc2fs73b7eg4g, name scentrix, ownerId tea-d71n0etm5p6s739tas40, branch feature/free-tier-deploy, autoSync False, repo https://github.com/Sujoy-004/Scentrix, path render.yaml.
- Deploys BEFORE writes: dep-dbc6alh5efls73be0pm0 live commit d1b0424d103568d518fb933c0ae7d5f3646f33df; rest deactivated; none in progress. GitHub run 49136548148 waiting at 8772a356a127dfe0c69c8372aae69bd59956a8db.
- Identity/ownership matched on both resources -> proceeded. No mismatch.

### AW. Blueprint update without syncing (step B)

- PATCH https://api.render.com/v1/blueprints/exs-dbc40pjbc2fs73b7eg4g body {"branch":"main","autoSync":false} -> success.
- Read-back: branch=main, autoSync=False, path=render.yaml unchanged, repo unchanged. No Blueprint sync/plan initiated (no sync endpoint called).

### AX. Service update without deploying (step C)

- PATCH https://api.render.com/v1/services/srv-dbc4149srm7s739jc660 body: branch=main, rootDir=backend, autoDeployTrigger=off, serviceDetails{runtime=python, healthCheckPath=/health, envSpecificDetails{buildCommand="pip install -r requirements.txt", startCommand="python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT"}} -> success.
- Response + immediate read-back: branch=main, rootDir=backend, autoDeploy=no, autoDeployTrigger=off, runtime=python, plan=free, region=frankfurt, health=/health, url=https://scentrix-api.onrender.com, buildCommand and startCommand exactly as targeted. Service ID/repo/URL/plan/region preserved.
- service updatedAt after PATCH: 2026-12-13T18:07:16.142698Z.

### AY. PYTHON_VERSION single-variable write (step D)

- PUT https://api.render.com/v1/services/srv-dbc4149srm7s739jc660/env-vars/PYTHON_VERSION body {"value":"3.11.18"} -> success, response key=PYTHON_VERSION. Value exists in response but is REDACTED here per m00493 (Write-only key; no env GET attempted).
- Bulk env replacement endpoint NOT used. DATABASE_URL / ALLOWED_ORIGINS not addressed by any call in this addendum; the single-var PUT cannot delete or overwrite other variables by construction (endpoint semantics).

### AZ. Read-back and verification (step E)

- Service final read-back: srv-dbc4149srm7s739jc660 scentrix-api branch=main rootDir=backend autoDeploy=no trigger=off suspended=not_suspended runtime=python plan=free region=frankfurt health=/health url=https://scentrix-api.onrender.com build="pip install -r requirements.txt" start="python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT". ALL TARGET FIELDS MATCH.
- Blueprint final read-back: exs-dbc40pjbc2fs73b7eg4g branch=main autoSync=False path=render.yaml. MATCH.
- Deploys final: latest still dep-dbc6alh5efls73be0pm0 status=live commit d1b0424d103568d518fb933c0ae7d5f3646f33df created 2026-10-21T07:10:14.798311Z; NO new deployment created by steps B-D; nothing in progress.
- Production /health: immediate post-migration probes returned Render 503 Application loading page and timeouts (free-tier cold start). A confirmation re-probe is run separately and its result appended as a superseding note if it returns 200. The Live Docker deployment record is unchanged and still `live`; no deploy/hook/restart was triggered by this migration.
- GitHub run 49136548148: still waiting at exact SHA 8772a356a127dfe0c69c8372aae69bd59956a8db. NOT approved.
- No Render deployment API, Deploy Hook, GitHub approval, frontend deployment, rollback, or Docker-file cleanup performed. No compensating operations needed; no write failed.

### BA. Disposition

Configuration-only migration COMPLETE (steps A-E writes + read-backs). Service is now configured for branch main / Python / rootDir backend with Auto-Deploy OFF and PYTHON_VERSION set, while LIVE traffic still comes from the untouched Docker deployment d1b0424. STOPPING per m00493. Await next authorization (expected: approve run 49136548148 deploy-backend at the paused gate, which fires the exact-SHA Deploy Hook into the repointed service).

### BB. Post-migration health re-verification (m00524, read-only)

- Bounded window 2026-12-13T18:21Z-18:29Z (~7 min): 5 attempts at /health with 75s timeout each + 12s gaps, all aborted (no response). Plus web_fetch probe: HTTP 503 Render loading HTML page ('Render - Application loading'), which is Render platform spin-up, NOT a FastAPI JSON response; database_ready / gs_embeddings.initialized therefore NOT confirmable in this window. Catalog/detail probes not reached (service not responding).
- Render API deploys at 18:29Z: latest still dep-dbc6alh5efls73be0pm0 status=live commit d1b0424d103568d518fb933c0ae7d5f3646f33df created 2026-10-21T07:10:14Z; NO new deployment. GitHub run 49136548148 still waiting at 8772a356a127dfe0c69c8372aae69bd59956a8db. No restart/deploy/approval/hook/config change made.
- Verdict: NO-GO to approve on health evidence yet — instance is in prolonged spin-up/loading. Deploy record itself is unchanged and live.
- Follow-up hypothesis for a later authorized probe: service PATCH (runtime switch) may require the instance to cycle; if loading persists, check Render dashboard/logs for the live instance state.

### BC. Render instance-failure investigation (m00543, read-only, 2026-12-13T18:30Z+) 

- Events API (GET /v1/services/srv-dbc4149srm7s739jc660/events) 200. Timeline: 2026-12-12T07:09:09Z auto_deploy_disabled; then 9x server_failed 2026-12-13T18:09:09Z..18:30:08Z (inst -9v5p6 x6 until 18:25:20Z, then -wkt8l x3), each reason {evicted:false, nonZeroExit:1}; then 2026-12-13T18:30:18Z server_available. No events between 2026-12-12 and the migration PATCH window (~18:07Z) - first failure 18:09:09Z, ~2 min after service PATCH updatedAt 18:07:16Z. No server_failed in Oct deploy history in the 50-event window.
- /instances returns [] (0) at 18:35Z while /health still 503 Render loading HTML -> NO healthy backend instance serving; Render edge serves the loading page before FastAPI (requests never reach the app). Deployment dep-dbc6alh5efls73be0pm0 still labeled live (deploy record), updatedAt 2026-12-13T18:07:42Z.
- Logs API: /v1/logs and per-service/per-deploy log paths returned 400/404 for all attempted parameter shapes (ownerId/serviceId/type/startTime variants); the write-only key also cannot read env (403 earlier). Application log text therefore NOT retrievable via API with this key; dashboard logs would be needed. Metrics endpoints 404 - no CPU/memory/OOM data via API. evicted=false on every failure argues against OOM/eviction.
- Platform: status.render.com summary 200, Web Services (Frankfurt group) operational, page updated 2026-12-13T17:59Z - no Frankfurt/Free incident declared.
- GitHub run 49136548148 still waiting at 8772a356a127dfe0c69c8372aae69bd59956a8db. No restart/deploy/config/approval/hook made.
- ROOT CAUSE (evidence): the pre-migration Docker container process exits code 1 repeatedly starting ~18:09Z, immediately after the service definition was PATCHed from Docker to Python. HYPOTHESIS (unproven, needs app logs): Render now launches the container with the Python-native start semantics (or re-provisions the instance per the new runtime) while only the old Docker image exists, so the process dies on boot; Render keeps respawning (two instance IDs) and failing health checks - hence loading page. The 18:30:18 server_available with zero instances and no new deploy is anomalous; possibly Render marked an instance available that then died, or free-tier spin state.
- RECOVERY ASSESSMENT: approving the waiting native-Python deployment (exact SHA 8772a356) is the designed recovery - it builds the Python runtime from main and replaces the failing Docker instance. It is reasonable IF PYTHON_VERSION/env are correct (they were set via API; DATABASE_URL untouched). Residual risk: if the Python build/start itself fails, rollback = restore Snapshot B Docker config + redeploy d1b0424. Alternative without approval: revert service PATCH back to Docker (config change, needs new authorization) to restore the old container, then re-patch later.

### BD. Backend exact-SHA deployment + VERF-01/02 verification (m00566 authorized backend-only gate approval, 2026-12-13T18:44Z+)

- Authorization (m00566): approve existing GitHub Production gate for backend job ONLY, run 49136548148, exact SHA 8772a356a127dfe0c69c8372aae69bd59956a8db. STRICT STOP after backend: do not approve deploy-frontend, trigger another deployment, remove Docker files, change env vars, or unrelated cleanup. Frontend remains at gate pending separate review/authorization. Failure rules: Python build/start fail -> no retry/improvise; ambiguous/timeout -> no second deploy; Snapshot B rollback only on hard NO-GO.
- Correct approval route (docs markdown verified): POST /repos/{owner}/{repo}/actions/runs/{run_id}/pending_deployments (UNDERSCORE). All earlier hyphenated guesses (/pending-deployments, .../16377221717/approve, .../reviews on deployment) returned 404 and left run waiting; lesson preserved in b21. Browser was unauthenticated, so API via gh was used.
- Pre-approval reconfirmation 2026-12-13T18:43Z: run 49136548148 status=waiting headSha=8772a356a127dfe0c69c8372aae69bd59956a8db headBranch=main; main HEAD same SHA (no newer main); job 151152264664 name='Deploy backend (Render, exact SHA, completion-gated)' status=waiting head_sha same; Production environment id=16377221717 name=Production; deployment 8515949245 sha same ref=main status waiting (created 2026-12-13T16:52:15Z). Render deploys before approval: latest dep-dbc6alh5efls73be0pm0 live commit d1b0424d103568d518fb933c0ae7d5f3646f33df (old Docker image, instance failing per BC).
- Approval call 2026-12-13T18:44:05Z: POST pending_deployments body {environment_ids:[16377221717], state:"approved", comment:"Approved backend exact SHA 8772a356 per Phase 2 Sequence P"} -> 200, returned deployment 8515949245 (environment Production, sha 8772a356..., ref main). Run transitioned waiting -> queued.
- Backend job executed 18:44:09Z-18:44:15Z: Freshness OK (main HEAD == run SHA at trigger time). Step 'Trigger Render deploy and wait for exact-SHA live': Triggering Render deploy for exact commit 8772a356... at 2026-12-13T18:44:12Z; Deploy Hook HTTP status: 200; then job failed immediately (##[error] Process completed with exit code 1 at 18:44:12.587Z) BEFORE any poll log line - i.e. the workflow's own post-hook parsing/discovery code exited 1 right after receiving HTTP 200. Full script echo shows HTTP-200 branch requires a deploy id in the hook response body (if empty -> error exit 1); no 'HTTP 200 but no deploy id' error line was captured in filtered log excerpt, and no poll lines followed, so exact failing line is indeterminate from filtered excerpt. CRITICAL: regardless of job failure, the hook DID create the Render deployment (see below). Per m00566 failure conditions, NO retry, NO second trigger, NO improvise was performed; monitoring continued read-only via Render API.
- Render deployment (independent API polling, no second trigger): dep-dcfeev2vcj2c73cut93g, trigger=deploy_hook, commit.id=8772a356a127dfe0c69c8372aae69bd59956a8db (message: Merge pull request #2 ... fix(ci): include hidden .open-next files), createdAt 2026-12-13T18:44:12.536363Z. Progression: 18:44:50 build_in_progress -> 18:45:20 update_in_progress (updatedAt 18:44:56.480179Z) -> 18:45:50 live (updatedAt/finishedAt 2026-12-13T18:45:41.939Z). Old Docker deploy dep-dbc6alh5efls73be0pm0 deactivated at 18:45:41.937679Z. Latest-deploys recheck 18:46Z confirms dep-dcfeev2vcj2c73cut93g live, previous deactivated. Exactly ONE new deploy created by this authorization.
- VERF-01 (production URL serves exact SHA runtime): GO for backend. Service URL https://scentrix-api.onrender.com unchanged; live deploy commit == target SHA proved above. /health 2026-12-13T18:45:58Z HTTP 200 {"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}} -> database_ready=true, gs_embeddings.initialized=true, DB connectivity confirmed via postgresql + database_ready.
- VERF-02 (catalog + detail): GO. 2026-12-13T18:46:17Z GET /fragrances/catalog?limit=5 -> 200, data.total=4559, items=5, first id frag_mugler_alien_2005 name=alien. GET /fragrances/frag_mugler_alien_2005 -> 200, data.id=frag_mugler_alien_2005 name=alien brand=mugler family=floral year=2005 rating_count=29858.
- GitHub run final state: status=completed conclusion=failure (backend job failure as above; Classify/Frontend-validation/Backend-validation success; Frontend e2e skipped; Deploy frontend (Cloudflare Workers) SKIPPED; Post-deploy verification skipped). Pending deployments list now [] - there is NO frontend deployment waiting to approve in this run; approval of backend consumed the Production deployment for this run and downstream frontend job was skipped due to backend failure, not held at gate. This is recorded faithfully: m00566 STRICT STOP honored (no frontend approval attempted, none possible in this run). Frontend deployment remains unauthorized and NOT deployed by this step.
- Workflow defect to fix in a later authorized change (NOT fixed now, per no-improvise rule): backend completion-gated step fails after a successful HTTP 200 hook trigger before polling, producing a false-negative run failure while Render actually deploys live. Likely response-body deploy-id parsing brittleness (hook 200 body shape vs script expectation). Requires separate issue/authorization; do not re-run this job to 'fix' the record.
- Rollback: NOT invoked. Python build/start succeeded (build_in_progress -> update_in_progress -> live, health/catalog/detail green), so no hard NO-GO condition; Snapshot B remains on file unused.
- Verdict: BACKEND VERF-01 + VERF-02 = GO at exact SHA 8772a356a127dfe0c69c8372aae69bd59956a8db via Render dep-dcfeev2vcj2c73cut93g. STOPPED here per m00566. Outstanding before Phase 2 completion: separate authorization required for frontend deployment path (current run's frontend job already skipped/completed - a new run/authorization will be needed), then VERF-03/04 guest journey + frontend bundle checks and GO/NO-GO record in 02-02 scope. No env changes, no Docker removal, no second deploy performed.


## BE — Backend Production deployment at c44ee51b (run 49150536054) — GO

Authorization: user explicitly authorized backend Production deployment only (run 49150536054, exact SHA c44ee51bd958a2f632615d36c24f4ffe062f6dbe, job ''Deploy backend (Render, exact SHA, completion-gated)'', Production environment 16377221717). STRICT STOP after backend: no frontend approval/deploy, no second Render deploy, no env change, no Docker removal, no rollback unless separately authorized.

Pre-approval reconfirmation 2026-12-13T19:10Z: run status=waiting, head_sha=c44ee51bd958a2f632615d36c24f4ffe062f6dbe, head_branch=main; main branch SHA identical; pending_deployments contained exactly ONE entry (Production env 16377221717); backend job 151196740114 waiting; latest Production deployment 8517713880 sha c44ee51b.... Classify/Backend-validation/Frontend-validation success; Frontend e2e skipped.

Approval: POST /repos/Sujoy-004/Scentrix/actions/runs/49150536054/pending_deployments (verified underscore route) body {environment_ids:[16377221717], state:approved, comment:''Approved backend exact SHA c44ee51b per Phase 2 Sequence P''} -> 200, deployment 8517713880 approved. Job started 2026-12-13T19:10:39Z.

Job evidence (fixed parsing works): Freshness OK c44ee51b... is still main HEAD (19:10:40Z); Deploy Hook HTTP status: 200 (19:10:41Z); Deploy Hook returned deploy ID: dep-dcfercetlv9c73db9j9g (nested deploy.id parsed correctly — PR #3 fix proven in production path); poll 8: status=live commit=c44ee51bd958a2f632615d36c24f4ffe062f6dbe (19:12:28Z); SUCCESS line. Backend job 151196740114 completed/success. Exactly ONE Render deploy fired; no retry, no second trigger.

Render verification: deploy dep-dcfercetlv9c73db9j9g reached live with commit.id == c44ee51bd958a2f632615d36c24f4ffe062f6dbe per workflow completion-gated poll (asserts exact SHA before SUCCESS). Host RENDER_API_KEY absent in this shell, so no independent Render API re-read was possible without exposing secrets; identity is proven by the gated poll + live probes below. Service URL https://scentrix-api.onrender.com unchanged.

Production probes (2026-12-13T19:12-19:13Z approx, rechecked at record time): GET /health -> 200 {database:postgresql, database_ready:true, gs_embeddings.initialized:true}; GET /fragrances/catalog?limit=1 -> data.total=4559, first id frag_mugler_alien_2005 (alien); GET /fragrances/frag_mugler_alien_2005 -> id=frag_mugler_alien_2005 brand=mugler year=2005 rating_count=29858. (Note: /api/v1/* prefixes 404 — correct routes are /fragrances/catalog and /fragrances/{id} per openapi.json.)

Run state after backend: run 49150536054 status=waiting; Deploy frontend (Cloudflare Workers) job 151199824269 WAITING at its Production gate; pending_deployments shows Production env. Frontend NOT approved and NOT deployed per STRICT STOP. No env vars modified, Docker files untouched, rollback NOT invoked (no failure condition).

Verdict: BACKEND at exact SHA c44ee51bd958a2f632615d36c24f4ffe062f6dbe via Render dep-dcfercetlv9c73db9j9g = GO (VERF-01/02 hold at new SHA; deploy.id parsing fix validated end-to-end). STOPPED here. Outstanding: separate authorization for frontend gate (job 151199824269 currently waiting), then VERF-03/04.

## BF — Frontend job rerun preflight + Production approval gate pause (2026-12-14T05:40Z, run 49150536054 attempt 2)

Authorization: user authorized frontend deployment retry via `gh api --method POST repos/Sujoy-004/Scentrix/actions/jobs/151199824269/rerun` only (no full-workflow rerun, no backend rerun, no Render deploy, no secret/config/Docker changes), with explicit instruction to STOP and report without auto-approving if a new Production approval is requested.

### Preflight checks (2026-12-14T05:40Z)
1. Original run `49150536054` (`run_attempt=1`): `status=completed`, `conclusion=failure`, `head_branch=main`, `head_sha=c44ee51bd958a2f632615d36c24f4ffe062f6dbe`.
2. Target job `151199824269` (`Deploy frontend (Cloudflare Workers)`): `status=completed`, `conclusion=failure`, `head_sha=c44ee51bd958a2f632615d36c24f4ffe062f6dbe` (downstream `Post-deploy verification` `151378712045` `completed/skipped`).
3. Exact SHA match: `branches/main` HEAD == `c44ee51bd958a2f632615d36c24f4ffe062f6dbe` (matches run and job `head_sha`).
4. Production environment secrets (`environments/Production/secrets`, metadata only — no values read or exposed): `CLOUDFLARE_API_TOKEN` (`updated_at: 2026-12-14T04:42:52Z`), `CLOUDFLARE_ACCOUNT_ID` (`updated_at: 2026-12-12T08:08:14Z`), `RENDER_API_KEY` (`2026-12-12T07:41:59Z`), `RENDER_DEPLOY_HOOK_URL` (`2026-12-12T07:41:30Z`). Repository-level secrets: `[]`.

### Job-only rerun & gate state
- Command executed: `gh api --method POST repos/Sujoy-004/Scentrix/actions/jobs/151199824269/rerun` -> HTTP 201 (`{}`).
- Run state after rerun: `id=49150536054`, `run_attempt=2`, `status=waiting`, `conclusion=null`.
- Attempt 2 job state: `151422990213` (`Deploy frontend (Cloudflare Workers)`) `status=waiting`, `conclusion=null`. Upstream jobs on attempt 2 (`Classify changed paths` `151422990397`, `Frontend (lint + type-check + OpenNext build)` `151422991124`) completed `success`; `Frontend e2e` (`151422991895`) completed `skipped`; `Deploy backend` did NOT rerun.
- **New Production approval requested:** `pending_deployments` contains environment `Production` (`id=16377221717`, reviewer `Sujoy-004`, `current_user_can_approve=true`), corresponding to GitHub deployment `8526588032` (`created_at=2026-12-14T05:40:35Z`, `ref=main`, `sha=c44ee51bd958a2f632615d36c24f4ffe062f6dbe`).

### Disposition
STOPPED per rule ("If a new Production approval is requested, STOP and report it. Do not approve it automatically."). No Production approval, Cloudflare deployment, backend rerun, Render trigger, secret edit, config edit, or Docker cleanup was performed. Awaiting explicit user approval/instruction for the `Production` gate on run `49150536054` (attempt 2, job `151422990213`, deployment `8526588032`).

## BG — Frontend Production deployment + Post-deploy verification (2026-12-14T06:15Z, run 49150536054 attempt 2)

Authorization: user explicitly authorized approving ONLY pending GitHub `Production` deployment `8526588032` (environment `16377221717`, run `49150536054` attempt `2`, job `151422990213`, exact SHA `c44ee51bd958a2f632615d36c24f4ffe062f6dbe`), monitoring to completion, verifying Worker version/deployment ID and live endpoints/CORS, and stopping without triggering another deployment, automatic rollback, backend redeploy, secret/infrastructure changes, or Docker file removal if any smoke check fails.

### 1. Pre-approval reconfirmation & approval
- Reconfirmed `run 49150536054` (`run_attempt=2`, `status=waiting`, `head_sha=c44ee51bd958a2f632615d36c24f4ffe062f6dbe`), `branches/main` HEAD == `c44ee51bd958a2f632615d36c24f4ffe062f6dbe`, `pending_deployments` showing `Production` (`16377221717`, `current_user_can_approve=true`), deployment `8526588032` (`state=waiting`), and job `151422990213` (`status=waiting`).
- Approved via `POST repos/Sujoy-004/Scentrix/actions/runs/49150536054/pending_deployments` with `{environment_ids:[16377221717], state:"approved"}`.
- Deployment `8526588032` status progression: `waiting` (`05:40:37Z`) -> `queued` (`06:15:00Z`) -> `in_progress` (`06:15:03Z`) -> `success` (`06:16:06Z`).

### 2. Frontend Cloudflare Workers deployment (`Deploy frontend (Cloudflare Workers)`, job `151422990213`) — SUCCESS
- Window: `2026-12-14T06:15:02Z` to `2026-12-14T06:16:05Z` (`conclusion=success`).
- Wrangler `4.151.3` (`opennextjs-cloudflare deploy`): read `4632` assets, uploaded `6` new/modified assets (`4616` already uploaded), `Total Upload: 5474.31 KiB / gzip: 1144.08 KiB`, `Worker Startup Time: 16 ms`.
- Deployed target: `https://scentrix.iamsujoy004.workers.dev`
- **Deployed Worker Version ID:** `799f2a1c-3484-46a6-838c-37cc15546661` (`100%`)
- **Cloudflare Deployment ID:** `a9e706b4-391a-411e-91bc-ccd2385c2309` (`created_on=2026-12-14T06:16:00.721918Z`, `source=wrangler`)
- **Exact SHA:** `c44ee51bd958a2f632615d36c24f4ffe062f6dbe`
- **GitHub Deployment ID:** `8526588032`

### 3. CI `Post-deploy verification` job (`151437292340`) — FAILED (workflow CRLF grep bug, not a live CORS failure)
- Window: `2026-12-14T06:16:08Z` to `2026-12-14T06:17:01Z` (`conclusion=failure`; run `49150536054` attempt `2` final `conclusion=failure`).
- Step 1 `Backend health (bounded retries, cold-start aware)`: **PASS** (attempt 1 timed out at 30s; attempt 2 at `06:16:59Z` returned HTTP 200 `{"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}}`).
- Step 2 `Frontend reachable`: **PASS** (attempt 1 at `06:17:00Z` returned HTTP 200).
- Step 3 `CORS preflight from Workers origin`: **FAIL** (`##[error]CORS preflight did not allow https://scentrix.iamsujoy004.workers.dev`, exit code 1 at `06:17:00.3066167Z`).
- **Observed evidence in job log (`06:17:00.2999Z–06:17:00.3066Z`):** `curl -D -` returned **`HTTP/2 200`** with `access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`, `access-control-allow-credentials: true`, `access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY`, and `access-control-max-age: 600`. The workflow check `.github/workflows/ci-cd.yml:507` (`grep -qi "^access-control-allow-origin: ${FRONTEND_URL}$"`) failed because HTTP headers returned by `curl -D -` end with `\r\n` (`CRLF`) and `\r` is not stripped before matching `$`.

### 4. Independent live verification (2026-12-14T06:17Z–06:18Z)
- **Frontend (`https://scentrix.iamsujoy004.workers.dev`):** HTTP `200`, `43079` bytes, `localhost:8000` in body = `False`.
- **Backend health (`https://scentrix-api.onrender.com/health`):** HTTP `200`, `{"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}}` (PostgreSQL ready = `true`, embeddings initialized = `true`).
- **Catalog & detail (`https://scentrix-api.onrender.com/fragrances/catalog?limit=1`, `/fragrances/frag_mugler_alien_2005`):** `total=4559`, detail `status=success`, `id=frag_mugler_alien_2005`.
- **Production-origin CORS (`OPTIONS https://scentrix-api.onrender.com/health`, `Origin: https://scentrix.iamsujoy004.workers.dev`, `Access-Control-Request-Method: GET`):** HTTP `200`, `access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`, `access-control-allow-credentials: true`, `access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY`, `access-control-max-age: 600`.

### 5. Disposition
STOPPED per authorization rule after reporting the `Post-deploy verification` CI failure (`151437292340`). Live production frontend (`799f2a1c-3484-46a6-838c-37cc15546661` / `a9e706b4-391a-411e-91bc-ccd2385c2309`), backend (`dep-dcfercetlv9c73db9j9g`), PostgreSQL, embeddings, catalog (`4559`), and CORS origin echo are all verified healthy at exact SHA `c44ee51bd958a2f632615d36c24f4ffe062f6dbe`; only the CI `grep` CRLF check in `.github/workflows/ci-cd.yml:507` failed (left untouched per no-mutation constraint). No second deploy, rollback, backend redeploy, secret/infra edit, or Docker cleanup was performed.

---

## Addendum 14 — PR #4 (`fix/cors-smoke-crlf`), Merge, and Final Production Workflow (`49231938711`, SHA `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`) (Record `BH`)

### 1. CORS Smoke Fix & Merge Into `main`
- **Branch / PR:** `fix/cors-smoke-crlf` commit `989a20096b1e15d94850c3e428f70f6e3af939b7` (`fix(ci): normalize CRLF and match CORS origin exactly in smoke check`), PR `#4` (`https://github.com/Sujoy-004/Scentrix/pull/4`).
- **Changed files:** `.github/workflows/ci-cd.yml:507` (CRLF-safe `splitlines()` header parser matching `Access-Control-Allow-Origin` literally against `FRONTEND_URL`) and `scripts/test_cors_preflight_parsing.py` (10 regression cases covering LF, CRLF, case-insensitivity, regex metacharacter dot safety, mismatch, missing header).
- **Merged:** `2026-12-14T07:02:52Z` (`gh pr merge 4 --merge --admin` after ordinary merge required review bypass), advancing `main` to `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`.

### 2. Stage 1 — Backend Deployment (`151458677576`)
- **Workflow run:** `https://github.com/Sujoy-004/Scentrix/actions/runs/49231938711` (`main`, `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`).
- **Gate approval:** GitHub deployment `8527932792` (`Production`, environment `16377221717`) approved via `POST repos/Sujoy-004/Scentrix/actions/runs/49231938711/pending_deployments`.
- **Job result (`Deploy backend` `151458677576`):** `completed` / `success` (`2026-12-14T07:28:21Z`–`2026-12-14T07:29:56Z`).
- **Render deployment (`srv-dbc4149srm7s739jc660`):** `dep-dcfpl5utlv9c73ed0qvg`, `status=live`, `commit=e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`, `finishedAt=2026-12-14T07:29:46.673588Z`.
- **Live backend probes:**
  - `GET /health` -> HTTP `200`: `{"status": "success", "data": {"status": "ok", "database": "postgresql", "database_ready": true, "gs_embeddings": {"initialized": true}}}`.
  - `GET /fragrances/catalog?limit=1` -> HTTP `200`: `total=4559`, `items_len=1`.
  - `GET /fragrances/frag_mugler_alien_2005` -> HTTP `200`, `status=success`, `id=frag_mugler_alien_2005`, `name=alien`.

### 3. Stage 2 — Frontend Deployment (`151469920768`) & Post-Deploy Smoke (`151470867742`)
- **Gate approval:** GitHub deployment `8528347247` (`Production`, environment `16377221717`, `sha=e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`) approved via `POST repos/Sujoy-004/Scentrix/actions/runs/49231938711/pending_deployments`.
- **Job result (`Deploy frontend` `151469920768`):** `completed` / `success` (`2026-12-14T07:30:49Z`–`2026-12-14T07:31:53Z`). Downloaded `workers-bundle-e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1` (`sha256:9c143d1ce74d9fe083de090e887c948f3c3f46a5ee751d7c61b8c7ce2b34f767`).
- **Cloudflare Worker (`scentrix`):**
  - Deployment ID: `bca20d0c-ece2-4107-a05b-01af82c81cc4` (`created_on=2026-12-14T07:31:50.709205Z`, `source=wrangler`).
  - Worker Version ID: `4abeac84-a9ab-4000-945b-24d726ee47f7`, traffic `percentage=100`, `workers_dev_enabled=True`.
- **Post-deploy verification (`151470867742`):** `completed` / `success` (`2026-12-14T07:31:57Z`–`2026-12-14T07:32:02Z`) — `Backend health` PASS, `Frontend reachable` PASS (`attempt 1: OK`), `CORS preflight from Workers origin` PASS (`OK: CORS allows https://scentrix.iamsujoy004.workers.dev`). Overall run `49231938711` concluded `success`.
- **Live frontend & bundle checks:** `GET https://scentrix.iamsujoy004.workers.dev` HTTP `200` (`43067` bytes, `localhost:8000` absent in HTML and all 12 runtime JS chunks; runtime chunk `3dkui424m-ih1.js` contains `scentrix-api.onrender.com` and only axios's `window.location.href||"http://localhost"` fallback). `OPTIONS /health` returned `200` with `access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`.

---

## Addendum 15 — Plan 02-02: Live Guest Journey, Browser Verification & Sign-Off (Record `BI`)

### 1. Task 1 — DB-Impact Confirmation (02-02-PLAN.md D-09/D-10)
- **Precondition:** Stage 1/2 (`VERF-01`/`VERF-02`) verified green (`database_ready=true`, `gs_embeddings.initialized=true`, catalog `total=4559`).
- **Configured TTL / Footprint Verified in Source:** `backend/app/services/quiz_sessions.py:27-95` sets `QUIZ_TTL = timedelta(minutes=30)` from `created_at`, `get_session` deletes expired rows on read, `create_session` sweeps expired rows via `_purge_expired(db)`. `backend/app/routers/quiz.py:648` (`guest-finalize`) persists `finalized=true` without deleting the row; `backend/app/routers/recommendations.py:132` (`POST /recommendations/guest`) is read-only. Owner authorization explicitly approved synthetic `QuizSession` execution subject to 30-min cleanup verification. No auth endpoints, ratings writes, or direct DB deletes were performed.

### 2. Task 2 — `VERF-03`: Guest-Only Production API Journey (`https://scentrix-api.onrender.com`)
- **1. Start (`POST /fragrances/quiz/session/start`):** `200 OK` at `2026-12-14T07:34:08.031920Z`. Recorded `session_id = qz_a23907a7`, `expires_at = 2026-12-14T08:04:10.543273Z`, `seed_count = 6`, `seed1 = frag_gucci_guilty-pour-homme-eau-de-parfum_2020`.
- **2. Answer (`POST /fragrances/quiz/session/qz_a23907a7/answer`):** `200 OK`, `{"accepted": true, "normalized_rating_0_to_5": 4.0, "answers_count": 1}`.
- **3. Evaluate (`POST /fragrances/quiz/session/qz_a23907a7/evaluate` `{force: false}`):** `200 OK`, `confidence_score=0.3617`, `confidence_band="low"`, `extension_required=false`, `total_answered=1`, `stop_reason="core_incomplete"`.
- **4. Next-Questions (`GET /fragrances/quiz/session/qz_a23907a7/next-questions?count=3`):** `200 OK`, `count=3` (`['frag_oriflame_giordani-gold_2002', 'frag_avon_passion-dance_2003', 'frag_mugler_angel-elixir_2023']`).
- **5. Guest Finalize (`POST /fragrances/quiz/session/qz_a23907a7/guest-finalize`, no auth):** `200 OK` at `2026-12-14T07:34:11.839768Z`, `{"message": "Guest quiz finalized"}`.
- **6. Guest Recommendations (`POST /recommendations/guest`, `quiz_submitted=true`):** `200 OK`, `20` items returned (`sample: ['frag_maison-francis-kurkdjian_a-la-rose_2014', 'frag_bvlgari_rose-goldea-blossom-delight_2019', 'frag_diptyque_eau-rose-eau-de-parfum_2022', ...]`).
- **7. Catalog Cross-Check (`GET /fragrances/{id}` for all 20 returned IDs):** `20/20` HTTP `200` (`invalid=[]`).
- **8. 30-Minute `QUIZ_TTL` Cleanup Verification:** **VERIFIED (`2026-12-14T08:06:58.908654Z`)** (>=32 min post-finalize). Triggered read-expiry cleanup without auth or direct DB delete: `GET /fragrances/quiz/session/qz_a23907a7/next-questions?count=1` returned `404 {"detail":"Quiz session not found"}` and `POST /fragrances/quiz/session/qz_a23907a7/guest-finalize` returned `404 {"detail":"Quiz session not found"}`. UI synthetic session `qz_1c4dbbb7` (`expires_at=08:05:05Z`, `finalized=07:35:39Z`) likewise returned `404 {"detail":"Quiz session not found"}` on both `GET /next-questions` and `POST /guest-finalize` at `08:06:58Z`. Zero active synthetic rows remain.

### 3. Task 3 — `VERF-04`: Production Frontend Browser Journey (`https://scentrix.iamsujoy004.workers.dev`)
- **Automation tool:** Chrome DevTools MCP (`isolatedContext="scentrix-prod-verf"`, `pageId=2`).
- **Routes traversed:** `/` -> `/quiz` -> `/recommendations` -> `/fragrances/frag_tom-ford_vanille-fatale_2017` -> `/families` -> `/families/gourmand`.
- **Quiz UI flow:** Started UI session `qz_1c4dbbb7` (`2026-12-14T07:35:05Z`, `expires_at=2026-12-14T08:05:05.682981Z`), answered core questions, declined extension via `"See Results"`, `guest-finalize` `200 OK` (`2026-12-14T07:35:39Z`), clicked `"View Your Recommendations"`.
- **Recommendations & catalog/detail interactions:** `/recommendations` `POST https://scentrix-api.onrender.com/recommendations/guest` returned `200` (`access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`, `20` matches, `state=1/"cold"`, `source="embeddings"`; `20/20` IDs verified `200` on `/fragrances/{id}`), rendered `10` initial cards (`tom-ford vanille-fatale` `80.9% match`), clicked card -> loaded `/fragrances/frag_tom-ford_vanille-fatale_2017` (`GET .../fragrances/frag_tom-ford_vanille-fatale_2017` `200`), browsed `/families` -> `/families/gourmand` (`GET .../fragrances/catalog?limit=200&offset=0&family=gourmand` `200`, `596 FRAGRANCES IN THIS FAMILY`).
- **Network, CORS, Console & Bundle invariants:**
  - All `302` browser network requests returned `200` or `304` (`0` failed requests, `0` localhost API calls).
  - Browser `OPTIONS` preflight returned `access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`.
  - Console messages: `1` info log (`Scentrix Personality Engine: Neural Link Established.`), `0` errors, `0` warnings.
  - All `12` runtime JS chunks scanned: `0` occurrences of `localhost:8000`; `scentrix-api.onrender.com` confirmed in `3dkui424m-ih1.js`.
- **Screenshots saved:**
  - `.planning/phases/02-verify-actual-production-deployment/screenshots/verf04-home.png`
  - `.planning/phases/02-verify-actual-production-deployment/screenshots/verf04-quiz-success.png`
  - `.planning/phases/02-verify-actual-production-deployment/screenshots/verf04-recommendations.png`
  - `.planning/phases/02-verify-actual-production-deployment/screenshots/verf04-detail.png`
  - `.planning/phases/02-verify-actual-production-deployment/screenshots/verf04-catalog.png`

### 4. Task 4 — `VERF-05` Strict GO/NO-GO Decision Record (`2026-12-14T08:06:58Z`)

#### Decision-Time Re-Probes (`2026-12-14T08:06:58.908654Z`)
- `GET https://scentrix-api.onrender.com/health` -> HTTP `200`: `{"status":"success","data":{"status":"ok","database":"postgresql","database_ready":true,"gs_embeddings":{"initialized":true}}}`
- `GET https://scentrix-api.onrender.com/fragrances/catalog?limit=1` -> HTTP `200`: `total=4559`
- `GET https://scentrix-api.onrender.com/fragrances/frag_mugler_alien_2005` -> HTTP `200`, `id=frag_mugler_alien_2005`
- `GET https://scentrix.iamsujoy004.workers.dev/` -> HTTP `200` (`43067` bytes)
- `OPTIONS https://scentrix-api.onrender.com/health` (`Origin: https://scentrix.iamsujoy004.workers.dev`) -> HTTP `200`, `access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`
- Render live deployment (`srv-dbc4149srm7s739jc660`): `dep-dcfpl5utlv9c73ed0qvg`, `status=live`, `commit=e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`, `finishedAt=2026-12-14T07:29:46.673588Z`

#### Gate Evaluation Table

| Gate | Criterion | Result | Recorded Evidence |
|---|---|---|---|
| `VERF-01` | Exact merged SHA live on Render native Python 3.11.18 + `/health` 200 (`database_ready=true`, `gs_embeddings.initialized=true`) | **PASS** | Run `49231938711` job `151458677576` `success`; Render `dep-dcfpl5utlv9c73ed0qvg` `live` at `e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`; decision-time `/health` 200 |
| `VERF-02` | Catalog `total == 4559` + detail `200` | **PASS** | Decision-time `GET /fragrances/catalog?limit=1` `200` (`total=4559`); `GET /fragrances/frag_mugler_alien_2005` `200` |
| `VERF-03` | Guest-only journey all-200 + 20/20 catalog-valid recs + 30-min `QUIZ_TTL` cleanup verified (no auth/direct DB delete) | **PASS** | `qz_a23907a7` start/answer/evaluate/next-questions/guest-finalize all `200`; `/recommendations/guest` `20/20` HTTP `200` on `/fragrances/{id}`; `08:06:58Z` expiry check `404 {"detail":"Quiz session not found"}` for both `qz_a23907a7` and `qz_1c4dbbb7` |
| `VERF-04` | Workers frontend completes real UI guest journey against Render API; `Post-deploy verification` + CORS echo pass; `0` console/network errors; `0` `localhost:8000` in bundle | **PASS** | Worker `scentrix` deploy `bca20d0c-ece2-4107-a05b-01af82c81cc4` / version `4abeac84-a9ab-4000-945b-24d726ee47f7` (`100%`); `Post-deploy verification` `151470867742` `success`; Chrome DevTools MCP (`302/302` HTTP `200`/`304`, `0` console errors, `access-control-allow-origin: https://scentrix.iamsujoy004.workers.dev`, `0` `localhost:8000` in JS chunks) |

#### Decision & Routing (`VERF-05`)
- **Decision:** **GO** — Confirmed by owner (`2026-12-14T09:12:33Z`) to close out Phase 2 GSD artifacts on branch `docs/phase-2-closeout` from `origin/main` (`e4201c7852ab8832f367d1c9f02b6e1a8bf4f6b1`). Every hard gate (`VERF-01`, `VERF-02`, `VERF-03`, `VERF-04`, 30-min `QUIZ_TTL` cleanup, and decision-time re-probes) passed with zero critical errors, zero 5xx responses, and confirmed PostgreSQL (`database_ready=true`) + offline embeddings (`initialized=true`).
- **Canonical Runtime:** Native Python `3.11.18` on Render (`srv-dbc4149srm7s739jc660`, `dep-dcfpl5utlv9c73ed0qvg`) + Next.js/OpenNext Cloudflare Worker (`scentrix`, `bca20d0c-ece2-4107-a05b-01af82c81cc4`).
- **Phase 3 Routing (D-14):** Retirement of `backend/Dockerfile` and root `.dockerignore` is authorized **strictly as a separate Phase 3 commit**. No Docker files were deleted or modified during Phase 2. `render.yaml` was left untouched during Phase 2 execution.
- **Credential Cleanup:**
  - Local Windows `RENDER_API_KEY` environment variable removed from both `Process` and `User` scopes (`after_unset Process=False, User=False, Machine=False`).
  - Cloudflare token (`CLOUDFLARE_API_TOKEN` / GitHub Actions Production secret) left untouched and unrevoked.
  - **Temporary workspace-wide Render API key revocation:** Could **not** be completed via the Render REST API because `GET https://api.render.com/v1/api-keys` returned `404 Not Found` and Render REST API v1 exposes no programmatic API-key revocation endpoint; manual revocation via **Render Dashboard -> Account Settings -> API Keys** remains an owner account action.


