# Phase 2 Research — Verify Actual Production Deployment

**Sources:** 02-CONTEXT.md (D-01..D-20), REQUIREMENTS.md VERF-01..05, ROADMAP Phase 2, render.yaml, .github/workflows/ci-cd.yml, backend contracts, Render docs fetched 2026-12-13. Web search HTTP 402 (Insufficient Balance); verdicts cite web_fetch or mark UNVERIFIED-HYPOTHESIS. No production state touched.

## Summary
- Switch is feasible under D-02 single-authority sequence: merge → Actions validate → PATCH service docker→python WITHOUT deploying → Deploy Hook ref=<exact SHA> → poll commit.id live → verify backend → deploy frontend.
- Highest risk is Blueprint Auto Sync (independent of autoDeployTrigger): if it cannot be proven disabled/unable before merge, STOP to dashboard-manual (D-03).
- Rollback button does NOT restore runtime (D-15 confirmed by docs): rollback = manual PATCH back to recorded Docker snapshot + hook ref=known-good-SHA + poll + re-verify (D-16).

## Locked Decisions (D-01..D-20)
D-01 retain scentrix-api in place (free frankfurt, Neon, URL preserved; reversible: costly). D-02 GitHub Actions ONLY authority; exact-SHA hook + commit.id poll; apply config without deploying first. D-03 Auto Sync separate from autoDeployTrigger; prove disabled in preflight or STOP. D-04 invariants: autoDeployTrigger off, backend-before-frontend, never-cancel prod group, PR validate-only, DATABASE_URL sync:false, ALLOWED_ORIGINS unchanged. D-05 PR #1: push 1cf558a, merge via ruleset 29354257 Admin bypass (do not weaken); blocked on review at discussion, checks SUCCESS. D-06 scoped Render key (Services Read&write + Deploys Read), host-env only, revoke after; dashboard fallback. D-07 gates: preflight → presented plan → separate authorization; decisions ≠ permission. D-08..D-13 verification/strict GO (see Validation). D-14 Dockerfile retained; retirement Phase 3 separate commit. D-15..D-19 manual Docker restore rollback, conditional pre-auth in-window only, no fix-forward, D-18 pre-switch Docker snapshot, D-19 only prod write = 1 synthetic guest row. D-20 read-only preflight mandatory; Render claims = hypotheses until live-confirmed.

## Render Platform Answers (Q1-Q7)
### Q1 Blueprint Auto Sync vs autoDeployTrigger
**CONFIRMED separate mechanisms; live Auto Sync state + API read/disable UNVERIFIED-HYPOTHESIS.** autoDeployTrigger is per-service ('off' disables automatic deploys, blueprint-spec); Auto Sync governs re-applying render.yaml on push to linked branch. Service GET/PATCH schemas expose autoDeploy/autoDeployTrigger/branch/rootDir but no Auto Sync toggle (update-service, retrieve-service). Likely dashboard-only: treat verified-disabled as dashboard evidence, confirm whether service is Blueprint-linked at all in preflight; if unprovable STOP per D-03. Sources: https://render.com/docs/blueprint-spec.md , https://api-docs.render.com/reference/update-service.md , https://api-docs.render.com/reference/retrieve-service.md

### Q2 Update Service docker→python without deploy
**CONFIRMED.** PATCH https://api.render.com/v1/services/{serviceId} (200 returns service). PATCH body: top-level rootDir='backend'; serviceDetails{runtime='python', healthCheckPath='/health', envSpecificDetails={buildCommand:'pip install -r requirements.txt', startCommand:'python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT'}} (nativeEnvironmentDetailsPATCH; replaces dockerDetails oneOf — send NO docker fields alongside). GET service fields: id, autoDeploy, autoDeployTrigger, branch, rootDir, serviceDetails{env, runtime, envSpecificDetails.dockerDetails{dockerCommand,dockerContext,dockerfilePath}, plan, region, healthCheckPath, url}. Rollback inverse: runtime='docker' + dockerDetailsPATCH{dockerfilePath:'./backend/Dockerfile', dockerContext:'./'} + snapshot rootDir. Trap: 400 build_source_region_mismatch — record buildSourceId/region first (frankfurt). Preflight GET-verify PATCH triggers no deploy. Sources: https://api-docs.render.com/reference/update-service.md , https://api-docs.render.com/reference/retrieve-service.md

### Q3 Deploy Hook ref
**CONFIRMED.** Hook URL + ?ref=<full SHA> deploys that commit; 400 non-Git service, 404 unknown SHA. ci-cd.yml already POSTs ref=TARGET_SHA. Reuse unchanged. Sources: https://render.com/docs/deploy-hooks.md

### Q4 Rollback
**D-15 CONFIRMED by docs.** Rollback = new deploy reusing target artifact + SOME config (start command, health path, docker command, env vars, instance count) for rollback deploy ONLY; does NOT overwrite current config; runtime NOT listed as restored; next standard deploy reverts to current config. Retention 'fixed number by plan' — free count UNVERIFIED-HYPOTHESIS (assume 2 conservatively; manual rebuild path avoids dependence). Preferred: manual PATCH restore (Q2 inverse) → hook ref=known-good-SHA → poll → health/Neon re-verify. Source: https://render.com/docs/rollbacks.md

### Q5 Scoped API keys
**CONFIRMED.** Scoped keys workspace-bound. Minimum Phase 2: Services Read & write (no write-only tier; needed for PATCH) + Deploys Read (poll/list). No env-value/Postgres grants (D-06 forbids; PATCH should not need env write). Hook URL is separate capability — never print/commit. Source: https://render.com/docs/api-keys.md

### Q6 Live SHA
**CONFIRMED.** GET /v1/services/{id}/deploys → commit{id,message}, status, trigger; ci-cd.yml polls createdAfter=trigger-time requiring commit.id==TARGET_SHA + trigger=deploy_hook. Sources: https://api-docs.render.com/reference/list-deploys.md

### Q7 Gotchas
PYTHON_VERSION env (3.11.18) is NOT set by runtime PATCH — preflight GET env KEYS must confirm presence, else scope changes. Keep healthCheckPath=/health in PATCH. Hook 202 = already in progress, NO deploy ID — discover via List Deploys, never blind re-trigger (D-17). startCommand must use $PORT. rootDir=backend required (likeliest silent failure — GET-verify). Free plan cold starts: poll tolerantly. Sources: https://render.com/docs/deploy-hooks.md , render.yaml:20-44

## Validation Architecture
Ops probes, not unit tests (D-08). Record status/fields/timestamps/SHA per check (D-09). Read-only first; synthetic journey only after DB impact confirmed (D-10). database_ready=false + file-backed = NO-GO (D-13).

| Req | Check (tool: curl/browser/API) | Expected |
|---|---|---|
| VERF-01 deploy | List Deploys + GET service | commit.id==authorized SHA live/success; runtime=python rootDir=backend healthCheckPath=/health. Python 3.11.18 via build logs/env keys (no endpoint exposes version — UNVERIFIED-HYPOTHESIS, preflight) |
| VERF-01 health | GET https://scentrix-api.onrender.com/health | 200, database_ready=true, gs_embeddings.initialized=true (main.py:69-78) |
| VERF-02 | GET /fragrances/catalog; GET /fragrances/{first frag_ id} | data.total EXACTLY 4559; detail 200 id match (catalog.py:277,327) |
| VERF-03 | Guest ONLY, payloads from backend tests: POST quiz start {seed_count:6,candidate_pool_size:200}; POST answer {fragrance_id:<seed1>,rating_1_to_10:8,source:'quiz_core'}; POST guest-finalize (quiz.py:648) -> 'Guest quiz finalized'; POST /recommendations/guest (recommendations.py:132) ids ∈ catalog | All 200; exactly 1 QuizSession row finalized=true NO delete; VERIFY purge ≤30min QUIZ_TTL on next create/read (quiz_sessions.py); NEVER auth endpoints (ratings) |
| VERF-04 | Browser automation https://scentrix.iamsujoy004.workers.dev journey; CORS preflight Origin echo; bundle has production API URL, no localhost (api.ts:5 fallback absent) | Journey completes, no CORS/failed/console errors. Backend before frontend (D-02) |
| VERF-05 | Written GO/NO-GO in execution evidence | GO only if ALL pass; GO→Phase 3 Dockerfile retirement separate commit (D-14); NO-GO→D-16 Docker restore + reason recorded. User final authority |

Evidence artifact: 02-EXECUTION.md (preflight D-18 snapshot: service ID, runtime/dockerfilePath/dockerContext, env KEYS only, branch, plan/region, healthCheckPath, autoDeployTrigger, live SHA, baseline probes; then per-gate results, synthetic session ID/timestamps/cleanup, rollback if any, decision). One-off procedure; do NOT expand ci-cd.yml — mirror smoke assertions only.

## Risks
1. Auto Sync double-deploy on merge — prove disabled or STOP dashboard-manual (D-03). 2. Wrong-service mutation — assert service ID/name/URL before every PATCH/hook. 3. Rollback button trap — runtime not restored, config not overwritten; manual PATCH path only. 4. Hook 202 ambiguity — List Deploys discovery, no blind re-trigger, no competing deploy (D-17). 5. PATCH surprises — confirm no-deploy-on-PATCH live; GET-verify after; build_source_region_mismatch. 6. Secret leak — scoped key min perms, host-env only, revoke after; hook URL + env values never in evidence/commits. 7. Ruleset bypass misuse — Admin bypass only after preflight approval; never weaken Protect main (D-05); stale Workers Builds IN_PROGRESS ≠ frontend deployed. 8. Synthetic row persists if purge never triggers — verify; trigger via new guest start only; never DELETE rows/hand-write ratings (D-19).

## Sources
https://render.com/docs/blueprint-spec.md ; https://api-docs.render.com/reference/update-service.md ; https://api-docs.render.com/reference/retrieve-service.md ; https://render.com/docs/deploy-hooks.md ; https://render.com/docs/rollbacks.md ; https://render.com/docs/api-keys.md ; https://api-docs.render.com/reference/list-deploys.md ; repo: render.yaml, .github/workflows/ci-cd.yml, backend/app/main.py, routers/catalog.py, routers/quiz.py, services/quiz_sessions.py, routers/recommendations.py, frontend/src/lib/api.ts, backend tests.

**Preflight-unverified (D-20):** live Auto Sync state/disable path, Blueprint-linked?, PATCH-no-deploy live, free retention count, Python-version observability.
