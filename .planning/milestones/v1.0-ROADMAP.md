# Roadmap: Scentrix

## Overview

Milestone: replace the Render Docker runtime with native Python deployment, prove the real production deployment works, then simplify the CI/CD workflow that the Docker step forced into shape, and only then optimize backend/frontend code against measured baselines. Order is deliberate and user-directed: runtime first (Dockerfile kept as rollback), production verification gate second, workflow cleanup third, evidence-driven optimization last. No merge to main and no production deployment happens without explicit user authorization at each gate.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Native Python deployment, Docker out of CI** - Render backend runs natively on Python 3.11; CI drops the Docker build smoke; Dockerfile retained as rollback
- [x] **Phase 2: Verify actual production deployment** - Live API + frontend proven end-to-end on the native runtime; go/no-go on retiring the Dockerfile (completed 2026-12-14)
- [x] **Phase 3: Simplify remaining CI/CD workflow** - Post-Docker workflow simplified with gated exact-SHA deploy invariants intact, single-authority docs aligned, and Docker files retired (completed 2026-12-15)
- [x] **Phase 4: Evidence-driven backend/frontend optimization** - Measured baselines first; optimizations only where profiles prove a problem, with before/after proof (Stage A+B CODE-COMPLETE @8864370; released to main @2ba70d1 with Stage D complete 2026-12-15; OPT-03 deferred)

## Phase Details

### Phase 1: Native Python deployment, Docker out of CI
**Goal**: The Render backend service runs as a native Python service (build: install backend/requirements.txt on Python 3.11; start: uvicorn app.main:app on 0.0.0.0:$PORT) matching current Docker behavior, and CI no longer builds a Docker image — while backend/Dockerfile stays in the tree untouched as the rollback path.
**Depends on**: Nothing (first phase)
**Requirements**: [NDEP-01, NDEP-02, NDEP-03, NDEP-04, NDEP-05]
**Success Criteria** (what must be TRUE):
  1. render.yaml declares a native Python runtime (no dockerfilePath/dockerContext as the live path) with explicit buildCommand and startCommand, plan free, region frankfurt, healthCheckPath /health, autoDeployTrigger off
  2. A local/CI boot smoke using the exact production start command serves /health ok and loads catalog + embeddings artifacts from the native working-directory layout
  3. CI backend job passes without any Docker/Buildx step; backend/Dockerfile still exists unmodified in the repo
  4. Env contract unchanged: DATABASE_URL (Neon pooled, driver-pinned) and ALLOWED_ORIGINS behave identically; DB-down boot still degrades to file-backed serving
**Plans**: 2/2 complete

Plans:
- [x] 01-01: Native runtime conversion (render.yaml + any supporting config) and boot-smoke proof
- [x] 01-02: Remove Docker build smoke from CI; confirm Dockerfile retained and documented as rollback

### Phase 2: Verify actual production deployment
**Goal**: The actual production deployment (Render API + Cloudflare frontend + Neon) is verified healthy and functionally equivalent under the native runtime, ending in an explicit recorded go/no-go on retiring the Dockerfile. The production switch itself requires explicit user authorization — verification against production runs only after that authorization.
**Depends on**: Phase 1
**Requirements**: [VERF-01, VERF-02, VERF-03, VERF-04, VERF-05]
**Success Criteria** (what must be TRUE):
  1. Production GET /health returns success with database_ready and gs_embeddings initialized=true
  2. Production catalog endpoints return the real 4,559-fragrance dataset (list + detail), and guest quiz + guest recommendation flows complete successfully against the live API
  3. Production frontend loads recommendations end-to-end against the production API with no localhost fallback in the served bundle
  4. A written go/no-go decision exists: go retires the Dockerfile in Phase 3 cleanup scope; no-go keeps Docker as canonical and records the blocking failure
**Plans**: 2/2 complete

Plans:
- [x] 02-01: Authorization-gated production runtime switch and live health/catalog verification (wave 1, complete)
- [x] 02-02: Live quiz/recommendation/frontend verification and go/no-go record (wave 2, depends_on 02-01, complete)

### Phase 3: Simplify remaining CI/CD workflow
**Goal**: The remaining .github/workflows/ci-cd.yml is simplified for the post-Docker world — separate runtime and dev Python install paths guarded by check-deps-parity.sh (D-09/D-10), dead steps/comments removed — while every gated-deploy invariant (PR validate-only, exact-SHA hook + commit poll, backend-before-frontend, never-cancel production group) is preserved and the reduction is measured.
**Depends on**: Phase 2
**Requirements**: [CICD-01, CICD-02, CICD-03, CICD-04]
**Success Criteria** (what must be TRUE):
  1. ci-cd.yml contains no Docker/Buildx steps and no stale Docker-era comments; validation jobs (lint/type/test/e2e/visual) all still run with the same blocking semantics
  2. Deploy path unchanged in guarantees: exact-SHA trigger, commit.id live confirmation, backend deploys before frontend, production concurrency never cancelled
  3. Before/after counts recorded (workflow lines, jobs, steps, typical wall-clock) showing a real reduction versus the 577-line baseline
  4. DEPLOYMENT.md + render.yaml describe the native runtime as the live path (Docker mentioned only as retired/rollback per Phase 2 decision)
**Plans**: 2/2 complete (`03-01` live-verified on `main` via runs `49349361781` and `49367072493`; `03-02` complete on `main` via commits `67fe1d3`, `a15c289`, `106b87b`, `cc05b4d`, and Docker retirement `74c2a86` / run `49451791200`)

Plans:
- [x] 03-01: Four-output classifier + workflow rewiring (wave 1; live-verified on `main`: `bf821b4`, `8a25a2b`, `d109c41`)
- [x] 03-02: Docs alignment (`DEPLOYMENT.md`, `render.yaml` audit) + separate Docker retirement commit (wave 2; complete on `main`: `67fe1d3`..`cc05b4d`, `74c2a86` / run `49451791200`)

### Phase 4: Evidence-driven backend/frontend optimization
**Goal**: Backend and frontend code are optimized only where measurements prove a problem: baselines captured first (latency, memory, CI duration, bundle size), each change justified by a profile and verified with before/after numbers plus the existing test suite.
**Depends on**: Phase 3
**Requirements**: [OPT-01, OPT-02, OPT-03, OPT-04]
**Success Criteria** (what must be TRUE):
  1. A baseline record exists (backend endpoint latencies cold/warm, memory footprint, CI wall-clock, frontend bundle metrics) taken before any optimization change
  2. Every optimization change cites its measurement and shows before/after improvement with backend tests passing and recommendation behavior unregressed
  3. No speculative rewrites: areas without measured problems are left alone, and the cold-start retry contract (80s, retry-once, 4xx never) is unchanged unless data says otherwise
  4. Any semantic/product-behavior change (dispatcher, quiz, explanations) has an explicit PROJECT.md decision before it lands
**Plans**: 2 plans

Plans:
- [x] 04-01-PLAN.md — Stage A CI classifier fix, Python 3.11.18 venv, permanent golden parity suite, and local/capped/frontend/CI/live baselines (`04-BASELINES.md`)
- [x] 04-02-PLAN.md — Stage B owner-approved optimization execution (C3,C4), before/after proof, parity verification (CODE-COMPLETE @8864370; verified and released @2ba70d1, Stage D complete)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Native Python deployment, Docker out of CI | Plans: 2/2 | Complete (pushed, CI green) | 2026-12-13 |
| 2. Verify actual production deployment | 2/2 | Complete    | 2026-12-14 |
| 3. Simplify remaining CI/CD workflow | 2/2 | Complete | 2026-12-15 |
| 4. Evidence-driven backend/frontend optimization | Plans: 2/2 (04-01 Stage A + 04-02 Stage B CODE-COMPLETE @8864370; released @2ba70d1) | Complete (Stage D verified; OPT-03 deferred) | 2026-12-15 |
