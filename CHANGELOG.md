# Changelog

All notable changes to Scentrix are recorded here. Dates are Asia/Calcutta. Production releases ship from `main` through the gated CI/CD pipeline (see [DEPLOYMENT.md](DEPLOYMENT.md)); the live code commit is `2ba70d1` (2026-12-15) — later commits are docs-only `.planning/*` and carry no deploy.

## [Released] — 2026-12-15 — Phases 1–4 on production (`2ba70d1`)

Full release history: Phase 1 native-Python Render blueprint, Phase 2 go-live, Phase 3 Docker retirement + gated four-output CI/CD (classifier, parity guard, exact-SHA Render Deploy Hook, Production environment gate), Phase 4 evidence-driven optimization.

### Phase 4 — Evidence-driven backend optimization (Stage A + Stage B)

- **Stage A (baseline, no app edits):** golden-parity fixture captured from the unmodified backend (25 tests in `backend/tests/test_golden_parity.py`); backend/frontend/CI/live baselines in `.planning/phases/04-evidence-driven-optimization/04-BASELINES.md`; `.planning/*` unblocked in the CI classifier (docs-only pushes skip deploy).
- **Stage B (approved C3 + C4 only):** C3 precomputes lowered search fields at catalog hydration (`backend/app/services/catalog.py`, `backend/app/routers/catalog.py`) — the measured `_filter_rows` bottleneck; C4 caches the popularity ordering (`backend/app/services/popularity.py`). Parity preserved exactly (fixture unchanged); suite 95 passed. Micro-benchmarks (median): family=amber filter 20.12 → 0.78 ms; `PopularityService.get_top(12)` 0.85 → 0.006 ms. No production HTTP improvement was established (Stage D probes within noise) and nothing is claimed beyond the measured local paths. C1/C2 deferred, C5 rejected, C6/frontend (OPT-03) deferred by owner decision.
- **CI determinism:** backend pytest runs with `PYTHONHASHSEED=0` (commit `8ba1d2a`, backend job only) so hash-order-sensitive tests pass deterministically in CI. Production `feature_based` set-iteration ordering remains process-dependent — CI determinism is not production determinism.
- **Stage D:** production release verified live (Render backend `2ba70d1` + Cloudflare frontend); details in `.planning/phases/04-evidence-driven-optimization/04-STAGE-D-REPORT.md`. Known costs/limits retained: C3 memory +7.89 MiB tracemalloc peak (~+16.6 MiB RSS); Win32 CPU-cap validation never applied (ERROR_BAD_LENGTH 24) — no Render-equivalent capped numbers exist.

## Earlier phases

See `.planning/ROADMAP.md` and `.planning/phases/` for per-phase summaries and verification reports (Phase 1: native Python deployment; Phase 2: production go-live; Phase 3: Docker retirement + gated CI/CD).
