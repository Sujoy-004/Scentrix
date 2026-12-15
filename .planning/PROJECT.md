# Scentrix

## What This Is

Scentrix is an AI fragrance-discovery app (4,559 fragrances) that recommends scents without accounts: anonymous visitors get popularity-ranked picks, a short quiz or 1-2 ratings unlock GraphSAGE-embedding cold-start recommendations, and 3+ ratings switch to content-Jaccard warm recommendations. Frontend is Next.js 16 on Cloudflare Workers; backend is FastAPI on Render with Neon pooled Postgres locally fault-tolerant (file-backed catalog + embeddings), so the product stays useful even when the database is idle or down.

## Core Value

A first-time visitor can go from zero knowledge to credible, explained fragrance recommendations in under a minute — no account, no card, no blank screen.

## Requirements

### Validated

- ✓ Anonymous-first 3-state recommendation (Popularity / Cold GraphSAGE KNN / Warm Jaccard) with never-empty popularity fallback — v1, live
- ✓ Catalog, adaptive quiz, and guest rating flows on the live Workers + Render + Neon deployment — v1, live
- ✓ Gated exact-SHA CI/CD: PR validate-only, push-to-main deploy backend-first then frontend — v1, live
- ✓ Codebase map (.planning/codebase/, 7 documents) at commit a579425 — committed 76d61dc

### Active

- [x] Native Python deployment on Render (no Docker build) proven equivalent; Dockerfile retired in Phase 3 (74c2a86) after Phase 2 GO
- [x] Actual production deployment verified end-to-end (health, catalog, quiz, recommendations, DB-backed paths) under the native runtime
- [x] Remaining CI/CD workflow simplified after Docker removal, keeping the exact-SHA gated-deploy guarantees
- [x] Backend optimization (C3/C4) driven by measurable baselines with golden-parity proof; frontend optimization OPT-03 deferred by owner 2026-12-15 (no frontend optimization landed)

## Current State (v1.0 shipped 2026-12-15)

Milestone v1.0 complete: production code 2ba70d1 on main, Render backend live (dep-dcgibnsipgvc73fng8pg), Stage D verified. 17/18 v1 requirements satisfied; OPT-03 deferred by owner. Archive: .planning/milestones/v1.0-ROADMAP.md + v1.0-REQUIREMENTS.md; audit: v1.0-MILESTONE-AUDIT.md (PASSED WITH ACCEPTED DEFERRALS).

## Next Milestone Goals (candidates — to be defined via /gsd-new-milestone)

- OPT-03: measured frontend bundle/loading optimization (F1 _headers, F2 FragranceCard lazy, F3 CI node_modules caching)
- Production State2/feature_based hash-order determinism (CI PYTHONHASHSEED=0 only stabilizes tests, not production)
- SEC-01..03: legacy auth retirement, rating/query bounds, log/CORS hardening
- PROD-01: device-local collections/wishlist or shareable scent profiles

### Out of Scope

- Removing backend/Dockerfile before native deployment is verified — keep it as the rollback path until Phase 2 passes
- Merging to main or deploying to production without explicit user authorization — user gate, not an automation decision
- Reintroducing account/auth flows — anonymous-first is the product stance; legacy /users surface is a cleanup candidate, not a feature to revive
- Paid hosting tiers for their own sake — the $0 free-tier constraint stays unless a measured failure proves it cannot work

## Context

- Repo: single git repo, branch release/gated-ci-cd at planning time; HEAD 76d61dc (codebase map) on top of a579425.
- Backend: FastAPI >=0.104.1, Python >=3.11, sync SQLAlchemy, uvicorn, numpy <2 (only serving ML dep). requirements.txt is the serving list; pyproject hatch scripts exist for api/train/eval.
- Current deploy shape: render.yaml declares runtime docker, dockerfilePath ./backend/Dockerfile, dockerContext ./ (repo root), plan free (0.1 CPU / 512 MB), region frankfurt, healthCheckPath /health, autoDeployTrigger off. Dockerfile: python:3.11-slim, pip install -r requirements.txt, COPY backend/app ./app, non-root appuser, HEALTHCHECK curl /health, CMD uvicorn app.main:app on $PORT (default 8000).
- CI: .github/workflows/ci-cd.yml (577 lines) jobs changes -> backend (pytest + Ruff + Docker build smoke with Buildx GHA cache) / frontend / e2e / visual-regression -> deploy-backend (exact-SHA Render Deploy Hook + poll commit.id) -> deploy-frontend -> smoke. PRs validate only; push-to-main deploys gated.
- Known concerns in .planning/codebase/CONCERNS.md (legacy auth, CORS/rate-limit, DB URL in logs, unbounded rating lists, per-request KNN) — this milestone sequences deployment/CI simplification BEFORE code optimization so optimizations are measured on the stable native runtime.
- Live URLs: frontend https://scentrix.iamsujoy004.workers.dev , API https://scentrix-api.onrender.com/health . Secrets live only in host env / GH secrets, never in repo.

## Constraints

- **Authorization gate**: No merge to main and no production deployment without explicit user authorization — phases must end at a verified, reviewable state, not auto-ship.
- **Rollback safety**: Dockerfile stays in tree until native deployment is verified in production (Phase 2); Docker removal from CI happens in Phase 1 only as a build-job change, not artifact deletion.
- **$0 budget**: Render free plan, Cloudflare Workers free, Neon free — native runtime must fit 512 MB / 0.1 CPU and the 750 instance-hour budget.
- **Equivalence bar**: Native serving must match Docker behavior: same requirements set, same uvicorn entrypoint app.main:app, bind 0.0.0.0:$PORT, /health semantics (healthy even when DB unreachable), artifacts present (catalog JSON + embeddings).
- **Gated deploy invariants**: exact-SHA deploy, backend-before-frontend order, never-cancel production group, PR validate-only — simplifications must not weaken these.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Next milestone = 4 phases in order: (1) native Python deploy + remove Docker from CI, (2) verify actual production deployment, (3) simplify remaining CI/CD, (4) evidence-driven optimization | User directive 2026-12-13; de-risks runtime change before workflow cleanup, measures before optimizing | — Pending |
| Keep Dockerfile until native deployment verified | Rollback path while Render native runtime is proven | — Pending |
| No merge / no production deploy without explicit user authorization | Production is live and user-owned; agent authority stops at verified-ready | — Pending |
| Codebase mapped before planning (76d61dc at a579425) | Phase scope grounded in real render.yaml/Dockerfile/CI evidence | ✓ Good |

---
*Last updated: 2026-12-15 — milestone v1.0 complete and released @2ba70d1 (Stage D verified); next milestone via /gsd-new-milestone*
