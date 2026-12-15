# Requirements: Scentrix — Native Deployment & CI Simplification

**Defined:** 2026-12-13
**Core Value:** A first-time visitor can go from zero knowledge to credible, explained fragrance recommendations in under a minute — no account, no card, no blank screen.

## v1 Requirements

### Native Deployment (Phase 1)

- [x] **NDEP-01**: Render backend runs as a native Python web service (no Docker runtime) via explicit build and start commands that install backend/requirements.txt and launch uvicorn app.main:app bound to 0.0.0.0:$PORT
- [x] **NDEP-02**: Native runtime pins Python 3.11 to match the current python:3.11-slim image and the CI setup-python version, so local, CI, and production interpreters agree
- [x] **NDEP-03**: Serving artifacts (backend/app/data catalog JSON, node_embeddings_jaccard.npy, node_ids_jaccard.json, metadata.json) are present and loadable under the native working directory layout, proven by a boot smoke of the exact start command
- [x] **NDEP-04**: DATABASE_URL and ALLOWED_ORIGINS env contract is unchanged and validated at boot (Neon pooled URL driver pin still applies; app still boots DB-down in file-backed mode)
- [x] **NDEP-05**: Docker build smoke step is removed from CI backend job; the Dockerfile remains in the repo as rollback until Phase 2 verification passes

### Production Verification (Phase 2)

- [x] **VERF-01**: Production /health returns success with database type, database_ready, and gs_embeddings initialized=true under the native runtime
- [x] **VERF-02**: Catalog list + detail endpoints return real 4,559-fragrance data in production (not empty/error fallback)
- [x] **VERF-03**: Guest quiz flow (start, answer, evaluate/next-questions, guest-finalize) and guest recommendations succeed against the production API
- [x] **VERF-04**: Frontend production bundle still calls the production API URL (no localhost fallback) and loads recommendations end-to-end after the backend runtime switch
- [x] **VERF-05**: Rollback decision recorded: either Dockerfile retired (go) or runtime reverted (no-go with reason) — no silent ambiguity about which runtime is canonical

### CI/CD Simplification (Phase 3)

- [x] **CICD-01**: ci-cd.yml is simplified post-Docker (separate runtime and dev Python install paths guarded by check-deps-parity.sh per D-09/D-10; dead Docker/Buildx steps and stale comments removed) with no loss of required checks
- [x] **CICD-02**: Gated deploy invariants preserved verbatim: PR validate-only, exact-SHA Render deploy hook + commit.id poll, backend-before-frontend order, production concurrency group never cancelled
- [x] **CICD-03**: Workflow wall-clock and duplication measurably reduced versus the 508-line main baseline (and 577-line historical reference), with before/after job/step counts recorded
- [ ] **CICD-04**: DEPLOYMENT.md and render.yaml comments updated to describe the native runtime accurately, live Render dashboard reconciled, and backend/Dockerfile + root .dockerignore retired in a separate reversible commit (`DEPLOYMENT.md` & docs updated on `main`; `03-02` Task 2 live dashboard audit & Task 5 Docker deletion blocked on Render dashboard login)

### Evidence-Driven Optimization (Phase 4)

- [ ] **OPT-01**: Baseline measurements captured before any optimization: backend cold/warm latency (health, catalog, guest reco), memory footprint, CI duration — numbers recorded in phase artifacts
- [ ] **OPT-02**: Each optimization lands only with a measured problem (profile shows it) and a before/after measurement proving improvement without regressing recommendation behavior (existing backend tests + eval expectations still pass)
- [ ] **OPT-03**: Frontend bundle/loading optimizations (if any) are justified by build output or runtime measurement, not speculation; the 80s cold-start retry behavior stays intact unless measured unnecessary
- [ ] **OPT-04**: No optimization changes product semantics (3-state dispatcher, quiz precedence, explanations) without an explicit decision recorded in PROJECT.md

## v2 Requirements

Deferred to a future milestone. Tracked but not in current roadmap.

### Hardening (from codebase concerns, sequenced after runtime stability)

- **SEC-01**: Legacy /users auth surface and unused JWT serving deps retired or explicitly re-authorized
- **SEC-02**: Rating-list bounds (max_length) on batch/guest endpoints and catalog query bounds enforced
- **SEC-03**: DATABASE_URL removed from startup logs; CORS tightened and rate limiting evaluated

### Product Growth

- **PROD-01**: Device-local collections/wishlist or shareable scent profiles (no accounts)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Deleting backend/Dockerfile in Phase 1 | Explicit user directive: keep until native deployment verified (Phase 2 go/no-go) |
| Auto-merge to main / auto-deploy to production | Explicit user directive: no merge or production deployment without authorization |
| Reintroducing user accounts/auth | Anonymous-first is the validated product stance |
| Paid Render/Cloudflare tiers | $0 constraint holds unless measured failure proves free tier unworkable |
| Recommendation algorithm redesign | Phase 4 optimizes measured performance; ranking-quality work is a separate milestone |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| NDEP-01 | Phase 1 | Complete |
| NDEP-02 | Phase 1 | Complete |
| NDEP-03 | Phase 1 | Complete |
| NDEP-04 | Phase 1 | Complete |
| NDEP-05 | Phase 1 | Complete |
| VERF-01 | Phase 2 | Complete |
| VERF-02 | Phase 2 | Complete |
| VERF-03 | Phase 2 | Complete |
| VERF-04 | Phase 2 | Complete |
| VERF-05 | Phase 2 | Complete |
| CICD-01 | Phase 3 | Complete |
| CICD-02 | Phase 3 | Complete |
| CICD-03 | Phase 3 | Complete |
| CICD-04 | Phase 3 | Blocked (`03-02` Task 2/5 awaiting Render dashboard access) |
| OPT-01 | Phase 4 | Pending |
| OPT-02 | Phase 4 | Pending |
| OPT-03 | Phase 4 | Pending |
| OPT-04 | Phase 4 | Pending |

**Coverage:**
- v1 requirements: 18 total
- Mapped to phases: 18
- Unmapped: 0

---
*Requirements defined: 2026-12-13*
*Last updated: 2026-12-15 — Phase 3 03-01 live-verified on main (d109c41, run 49367072493); CICD-01..03 Complete; CICD-04 blocked on Render dashboard verification for 03-02 Task 2/5*
