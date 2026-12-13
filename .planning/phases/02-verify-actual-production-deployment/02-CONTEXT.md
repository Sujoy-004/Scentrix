# Phase 2: Verify actual production deployment - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Switch the actual production deployment (existing Render service `scentrix-api` + Cloudflare Workers frontend + Neon Postgres) from Docker to the native Python runtime proven in Phase 1, under explicit user authorization, then verify end-to-end and record an explicit go/no-go on retiring `backend/Dockerfile`.

Sequence is gated: (1) read-only production preflight, (2) user-approved execution plan, (3) separate explicit authorization for the production switch, (4) controlled single-authority deploy, (5) production verification, (6) go/no-go record. These decisions are planning decisions only — NOT permission to merge, deploy, or touch production.

Out of scope: CI expansion for verification, schema migrations/destructive DB ops, frontend config changes, Dockerfile deletion (Phase 3 separate commit), auth/legacy cleanup (v2).

</domain>

<decisions>
## Implementation Decisions

### Production switch path — single deployment authority
- **D-01:** Retain existing Render service `scentrix-api` in place. Identity, URL (https://scentrix-api.onrender.com), env vars, Neon connection, Cloudflare config, plan free (0.1 CPU/512MB), region frankfurt preserved. No replacement service. Carries forward Phase 1 D-01 — **Reversibility:** costly — undoing means flipping runtime back to Docker and re-validating Blueprint association, hook, and env config.
- **D-02:** GitHub Actions is the ONLY production deployment authority. Sequence: merge approved Phase 1 → Actions validates → apply native runtime config without deploying (Render API Update Service, if preflight confirms) → existing exact-SHA Deploy Hook (ref=<sha>) → poll until exact commit live (commit.id assertion in ci-cd.yml) → verify backend → deploy Cloudflare frontend → production verification.
- **D-03:** Blueprint Auto Sync is separate from service Auto-Deploy; autoDeployTrigger off does NOT disable it. Preflight MUST verify Blueprint identity, linked branch, Auto Sync status, service ID, exact API format BEFORE merge. Auto Sync must be verified disabled/unable to deploy before switch. If unprovable, STOP: user does dashboard steps manually, agent verifies — never two deployment authorities.
- **D-04:** Preserve invariants: autoDeployTrigger off, exact-SHA hook + commit.id poll, backend-before-frontend, never-cancel production group, PR validate-only. DATABASE_URL stays sync:false; ALLOWED_ORIGINS unchanged.
- **D-05:** PR #1 route: push pending docs-only commit 1cf558a (.planning/REQUIREMENTS.md, ROADMAP.md, STATE.md), then merge PR #1 (release/gated-ci-cd → main) via ruleset Repository Admin bypass once preflight approved. Do not weaken Protect main ruleset (29354257: 1 approving review + threads). At discussion: PR BLOCKED/REVIEW_REQUIRED (only Copilot COMMENTED, quota exhausted), MERGEABLE, validation SUCCESS, deploy SKIPPED, stale Workers Builds IN_PROGRESS. Bypass merge is user's decision at authorization gate.
- **D-06:** Credentials: workspace-scoped fine-grained Render API key, minimum permissions (service read/update + deploy trigger/poll as preflight proves). No Postgres perms, no secret-value access, no repo exposure — host env only, never committed. Revoke after migration. If cannot scope, dashboard-manual fallback (user executes, agent verifies).
- **D-07:** No merge/deploy/config change until (a) read-only preflight complete/recorded, (b) final execution sequence presented, (c) user separately authorizes switch. Preflight is read-only.

### Verification depth and evidence (no CI expansion)
- **D-08:** All four gates: VERF-01 Deployment (authorized SHA live, native Python 3.11.18, $PORT), VERF-02 Health (200, database_ready=true, gs_embeddings.initialized=true), VERF-03 APIs (catalog, detail, CORS), VERF-04 Journey (guest quiz, guest reco, live frontend). One-off procedure only — do NOT expand ci-cd.yml.
- **D-09:** Order: read-only checks first, THEN one identified synthetic guest journey after DB impact confirmed (D-10). Record status/fields/timestamps/SHA per check.
- **D-10:** Synthetic footprint verified in code: one guest QuizSession row in prod Neon; guest-finalize (backend/app/routers/quiz.py:648) saves finalized=true, NO delete; auth finalize (~641) deletes but writes ratings — NEVER use auth endpoints. Row self-purges after 30-min QUIZ_TTL on next create/read (backend/app/services/quiz_sessions.py). Guest reco is read-only. Record session ID/timestamps; VERIFY actual cleanup within 30 min — do not assume TTL guarantees deletion. No direct DB cleanup/rating writes. Non-cleanup is a reported finding.
- **D-11:** Catalog: GET /fragrances/catalog data.total exactly 4559; detail: known frag_ id 200 (catalog.py:277,327). CORS preflight from https://scentrix.iamsujoy004.workers.dev must echo origin. Reco items must validate against real catalog ids.
- **D-12:** Frontend: agent-driven browser automation on production Worker completing journey, evidence API targets https://scentrix-api.onrender.com (no localhost), no CORS/failed/console errors. Record screenshots/network/console.

### Go / no-go and Dockerfile fate
- **D-13:** Strict: ALL hard gates pass before GO. GO: exact SHA live, native 3.11.18 confirmed, health 200 database_ready=true + initialized=true, catalog 4559 + detail, quiz+reco work, frontend works, no critical errors/CORS failures. NO-GO: any hard failure, 5xx, failed startup, wrong DB, reco failure. database_ready=false with file-backed serving is still NO-GO.
- **D-14:** Retain backend/Dockerfile + .dockerignore through migration/verification. On GO, retirement only in separate Phase 3 commit. Pre-switch Docker snapshot (D-18) preserved in Phase 2 evidence.

### Rollback and failure handling
- **D-15:** Do not assume Render Rollback restores runtime — documented rollback does not list runtime among restored settings. Manual config restoration (D-18) is the rollback, not the button. Free-plan rollback limited to 2 most recent deployments.
- **D-16:** Conditional rollback pre-authorization: only during authorized Phase 2 window, only documented Docker restoration. On hard NO-GO/timeout: stop frontend rollout, restore Docker config (runtime docker, dockerfilePath ./backend/Dockerfile, dockerContext ./), deploy recorded known-good SHA, re-verify health+Neon — without re-asking. Anything beyond stops and asks.
- **D-17:** No production fix-forward. After bounded retries, hard failure/timeout triggers rollback. No live prod debugging; no competing deployment while deploy state ambiguous (202 discovery via List Deploys, never blind re-trigger).
- **D-18:** Before merge/switch record last known-good Docker config + SHA: service ID, runtime/dockerfilePath/dockerContext, env keys (never secret values), branch, plan/region, healthCheckPath, autoDeployTrigger, live SHA, baseline probe (health 200 ready+initialized, catalog 4559 — confirmed live on Docker during discussion).
- **D-19:** DB safety: no migrations/destructive ops/resets. Only permitted prod write is single synthetic guest QuizSession row (D-10), accounted in evidence.

### Preflight (mandatory, read-only, before merge)
- **D-20:** Read-only preflight before merge: Blueprint (identity, linked branch, Auto Sync), service config (ID, runtime, env keys, plan/region, health, hook/auto-deploy), triggers, prod baseline, rollback details (known-good SHA+config, previous deployments). Scoped key or dashboard evidence only. Output = execution plan for authorization (D-07). Render behavior claims (Auto Sync independence, Update Service without deploy, rollback limits) are hypotheses until preflight confirms live — Phase 1 never verified live facts; render.yaml is declaration, not proof.

### Claude's Discretion
- One-off verification script form, preflight formatting/ordering, browser mechanics — within D-08..D-12,D-20 evidence and no-CI-expansion.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase definition
- `.planning/ROADMAP.md` §Phase 2 — VERF-01..05, success criteria, drafts 02-01/02-02
- `.planning/REQUIREMENTS.md` §Production Verification — VERF-01..05 verbatim
- `.planning/PROJECT.md` — authorization gate, rollback safety, $0 budget, equivalence bar, exact-SHA invariants
- `.planning/STATE.md` — Phase 1 complete, Phase 2 gate, gsd-tools breakage
- `.planning/phases/01-native-python-deployment/01-CONTEXT.md` — D-01..D-16 locked native shape/proof/Dockerfile retention

### Deployment surface
- `render.yaml` — native on release branch; main still docker until merge
- `.github/workflows/ci-cd.yml` — deploy-backend (hook, 202 discovery, commit.id poll), deploy-frontend, smoke (health/CORS). Do not expand in Phase 2.
- `backend/Dockerfile`, `.dockerignore` — rollback artifacts, untouched Phase 2
- `DEPLOYMENT.md` — live URLs, gated pipeline

### Backend contracts
- `backend/app/main.py` — GET /health shape, lifespan
- `backend/app/routers/catalog.py` — GET /catalog:277 total, GET /{id}:327
- `backend/app/routers/quiz.py` — guest-finalize:648 (no delete), auth finalize ~641 (forbidden)
- `backend/app/services/quiz_sessions.py` — QUIZ_TTL 30min, purge on create/read
- `backend/app/routers/recommendations.py` — POST /guest:132 read-only; legacy auth endpoints forbidden
- `frontend/src/lib/api.ts` — BASE_URL line 5 localhost fallback must not appear in prod bundle
- `.planning/phases/01-native-python-deployment/01-01-SMOKE.md` — Phase 1 proof + live-facts gap

### External (confirm in preflight)
- Render Blueprint/Auto Sync: https://render.com/docs/blueprint-spec
- Render Update Service API: https://api-docs.render.com/reference/update-service
- Render rollback/zero-downtime: verify live in preflight

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- ci-cd.yml deploy-backend discipline + smoke assertions (health grep, CORS preflight) — mirror, do not modify
- Phase 1 smoke payloads in 01-01-SMOKE.md — reuse proven probes
- Catalog data.total=4559 live-verified — one-field gate

### Established Patterns
- Gated exact-SHA backend-first deploys; never-cancel prod group
- Guest-only verification; legacy auth never called
- DB-down file-backed degradation is NOT a GO signal (D-13)

### Integration Points
- Render API scoped key (D-06) behind D-07 gate; PR #1/ruleset bypass (D-05)
- Prod: scentrix-api.onrender.com health/catalog/detail/quiz/guest; scentrix.iamsujoy004.workers.dev frontend

</code_context>

<specifics>
## Specific Ideas

- Sequence: merge → Actions validates → apply runtime config without deploying → Deploy Hook → exact commit live → verify backend → deploy frontend → verify production.
- Strict GO: database_ready=false + working file-backed catalog is still NO-GO.
- Verified during discussion: PR #1 BLOCKED by REVIEW_REQUIRED ruleset (Copilot quota), bypass available; guest-finalize leaves 1 self-purging row; catalog total field live = 4559; prod still Docker (main render.yaml docker), health/catalog healthy; local 1cf558a docs-only unpushed.
- Render Auto Sync/Update Service/rollback claims unverified from this host (search unavailable, docs fetch unusable) — preflight must confirm (D-20).

</specifics>

<deferred>
## Deferred Ideas

- Dockerfile/.dockerignore deletion — separate Phase 3 commit after GO (D-14).
- CI simplification + visual-snapshots.yml python pin — Phase 3.
- Optimization baselines — Phase 4. Security hardening SEC-01..03 — v2.

</deferred>

---

*Phase: 2-Verify actual production deployment*
*Context gathered: 2026-12-13*
