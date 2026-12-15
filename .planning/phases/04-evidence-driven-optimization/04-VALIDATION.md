---
phase: "04"
slug: "evidence-driven-optimization"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-15"
---

# Phase 04 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Backend: `pytest >= 7.4.3` + `pytest-asyncio` + `httpx2` (`TestClient`); Frontend: `@playwright/test` (`1.58.2`) + `msw` (`^2.12.14`); Shell: `bash .github/scripts/test-classify-changes.sh` |
| **Config file** | `backend/pyproject.toml`, `frontend/playwright.config.ts` |
| **Quick run command** | `cd backend && venv\Scripts\python.exe -m pytest tests/test_golden_parity.py -q --no-cov` |
| **Full suite command** | `cd backend && venv\Scripts\python.exe -m pytest tests -q --no-cov` + `cd frontend && npm run type-check && npx eslint . && npm run test:e2e:functional && npm run test:e2e:visual` |
| **Estimated runtime** | ~15s (backend quick), ~60–180s (full frontend + E2E + visual) |

---

## Sampling Rate

- **After every task commit:** Run `bash .github/scripts/test-classify-changes.sh` (if `.github/` touched) and `cd backend && venv\Scripts\python.exe -m pytest tests/test_golden_parity.py -q --no-cov`
- **After every plan wave:** Run full `cd backend && venv\Scripts\python.exe -m pytest tests -q --no-cov`, `ruff check app`, `bash ../.github/scripts/check-deps-parity.sh`, plus `cd frontend && npm run type-check && npx eslint . && npm run build && npx opennextjs-cloudflare build && npm run test:e2e:functional && npm run test:e2e:visual` when frontend/API payloads are touched
- **Before `/gsd-verify-work`:** Full suite must be green (Stage B `CODE-COMPLETE`; Stage D live checks after explicit release authorization)
- **Max feedback latency:** 30 seconds (backend unit/parity loop)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | OPT-01 | — | `.planning/` baseline artifacts pass CI path classification cleanly without wildcard exclusions | shell unit | `bash .github/scripts/test-classify-changes.sh` | ✅ (extend) | ⬜ pending |
| 04-01-02 | 01 | 1 | OPT-02, OPT-04 | — | Deterministic golden parity captured from unmodified baseline (recommendations State 0/1/2, quiz precedence, fallbacks, seed exclusion, catalog filters/sorts/pagination) | unit/integration | `cd backend && venv\Scripts\python.exe -m pytest tests/test_golden_parity.py -q --no-cov` | ❌ W0 | ⬜ pending |
| 04-01-03 | 01 | 1 | OPT-01 | T-04-03 | Reproducible local, resource-capped, frontend, CI, and read-only live baselines recorded without leaking `DATABASE_URL` or tokens | benchmark / script | `.planning/phases/04-evidence-driven-optimization/scripts/` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 1 | OPT-02, OPT-04 | T-04-01 | Backend optimizations preserve exact ordered IDs, serialized scores, explanations, and keep `@lru_cache` bounded; public `Cache-Control` never applied to personalized/quiz routes | unit/integration | `cd backend && venv\Scripts\python.exe -m pytest tests -q --no-cov` | ✅ + W0 | ⬜ pending |
| 04-02-02 | 02 | 2 | OPT-03, OPT-04 | T-04-02 | Frontend/CI optimizations preserve `next@16.3.8`, `@opennextjs/cloudflare@1.20.9`, 10s/80s retry-once contract, and all 18 visual baselines | build + E2E + visual | `cd frontend && npm run type-check && npx eslint . && npm run build && npx opennextjs-cloudflare build && npm run test:e2e:functional && npm run test:e2e:visual` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] Update `.github/scripts/classify-changes.sh` and `.github/scripts/test-classify-changes.sh` so `.planning/*` scripts and raw evidence pass CI `changes` (`blocked_unknown=false`)
- [ ] Provision isolated Python `3.11.18` `backend/venv` via `uv` matching Render and CI
- [ ] Capture deterministic golden fixtures from unmodified baseline and commit `backend/tests/test_golden_parity.py`
- [ ] Create reproducible benchmark scripts under `.planning/phases/04-evidence-driven-optimization/scripts/` and record `04-BASELINES.md` + `evidence/`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Explicit owner approval of `04-02` optimization plan (`D-08`) | OPT-02, OPT-03 | Human governance gate before editing application source | Review ranked candidates and `04-BASELINES.md` from `04-01`; explicitly approve `04-02` plan before executing Stage B |
| Explicit owner authorization for merge to `main` & production deploy (`D-16` Stage C) | OPT-04 | Protected production release gate (`config.json` `authorization` flags `false`) | Hold at `CODE-COMPLETE` until owner explicitly authorizes PR/merge/production deploy |
| Stage D post-deployment conservative live comparison (`D-16`) | OPT-01, OPT-02 | Runs only against live Render + Cloudflare production after Stage C release | Re-run read-only live probe script comparing deployed SHA against `04-BASELINES.md` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
