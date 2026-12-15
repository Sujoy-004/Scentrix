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
| **Framework** | Backend: `pytest >= 7.4.3` + `pytest-asyncio` + `httpx2` (`TestClient`); Frontend: `@playwright/test` (`1.58.2`) + `msw` (`^2.12.14`); Shell: `& "C:\Program Files\Git\bin\bash.exe" .github/scripts/test-classify-changes.sh` |
| **Config file** | `backend/pyproject.toml`, `frontend/playwright.config.ts` |
| **Quick run command** | `$prevDb = $env:DATABASE_URL; $tmpDb = Join-Path $env:TEMP ("scentrix-verify-" + [guid]::NewGuid().ToString("N") + ".db"); try { $env:DATABASE_URL = "sqlite:///$($tmpDb -replace '\\','/')"; backend/venv/Scripts/python.exe -m pytest backend/tests/test_golden_parity.py -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "golden parity failed" } } finally { if ($null -eq $prevDb) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $prevDb }; Remove-Item "$tmpDb*" -Force -ErrorAction SilentlyContinue }` |
| **Full suite command** | `$prevDb = $env:DATABASE_URL; $tmpDb = Join-Path $env:TEMP ("scentrix-verify-" + [guid]::NewGuid().ToString("N") + ".db"); try { $env:DATABASE_URL = "sqlite:///$($tmpDb -replace '\\','/')"; backend/venv/Scripts/python.exe -m pytest backend/tests -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "backend pytest failed" } } finally { if ($null -eq $prevDb) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $prevDb }; Remove-Item "$tmpDb*" -Force -ErrorAction SilentlyContinue }; $venvScripts = (Resolve-Path backend\venv\Scripts).Path; $prevPath = $env:PATH; $prevApiUrl = $env:NEXT_PUBLIC_API_URL; Push-Location frontend; try { npm run type-check; if ($LASTEXITCODE -ne 0) { throw "type-check failed" }; npx eslint .; if ($LASTEXITCODE -ne 0) { throw "eslint failed" }; Remove-Item Env:NEXT_PUBLIC_API_URL -ErrorAction SilentlyContinue; $env:PATH = "$venvScripts;$prevPath"; npm run test:e2e:functional; if ($LASTEXITCODE -ne 0) { throw "test:e2e:functional failed" }; npm run test:e2e:visual; if ($LASTEXITCODE -ne 0) { throw "test:e2e:visual failed" } } finally { $env:PATH = $prevPath; if ($null -eq $prevApiUrl) { Remove-Item Env:NEXT_PUBLIC_API_URL -ErrorAction SilentlyContinue } else { $env:NEXT_PUBLIC_API_URL = $prevApiUrl }; Pop-Location }` |
| **Estimated runtime** | ~15s (backend quick), ~60–180s (full frontend + E2E + visual) |

---

## Sampling Rate

- **After every task commit:** Run `& "C:\Program Files\Git\bin\bash.exe" .github/scripts/test-classify-changes.sh` (if `.github/` touched) and isolated `$env:DATABASE_URL` `backend/venv/Scripts/python.exe -m pytest backend/tests/test_golden_parity.py -q --no-cov` with `$LASTEXITCODE` check and temp DB cleanup.
- **After every plan wave:** Run isolated `$env:DATABASE_URL` `backend/venv/Scripts/python.exe -m pytest backend/tests -q --no-cov`, `backend/venv/Scripts/python.exe -m ruff check backend/app`, `Push-Location backend; try { & "C:\Program Files\Git\bin\bash.exe" ../.github/scripts/check-deps-parity.sh; if ($LASTEXITCODE -ne 0) { throw "check-deps-parity failed" } } finally { Pop-Location }`, plus inside `Push-Location frontend`: `npm run type-check`, `npx eslint .`, `$env:NEXT_PUBLIC_API_URL = 'https://scentrix-api.onrender.com'`, `npm run build`, `npx opennextjs-cloudflare build`, zero-`localhost:8000` chunk check, then `Remove-Item Env:NEXT_PUBLIC_API_URL -ErrorAction SilentlyContinue`, prepend `(Resolve-Path backend\venv\Scripts).Path` to `$env:PATH`, and run `npm run test:e2e:functional` and `npm run test:e2e:visual` when frontend/API payloads are touched.
- **Before `/gsd-verify-work`:** Full suite must be green (Stage B `CODE-COMPLETE`; Stage D live checks after explicit release authorization)
- **Max feedback latency:** 30 seconds (backend unit/parity loop)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | OPT-01 | T-04-02 | `.planning/*` baseline artifacts pass CI path classification cleanly (`blocked_unknown=false`) while unknown paths stay fail-closed; Python 3.11.18 `backend/venv` runs tracer parity + smoke timing | shell unit + tracer | `& "C:\Program Files\Git\bin\bash.exe" .github/scripts/test-classify-changes.sh; if ($LASTEXITCODE -ne 0) { throw "test-classify-changes failed" }; $prevDb = $env:DATABASE_URL; $tmpDb = Join-Path $env:TEMP ("scentrix-verify-" + [guid]::NewGuid().ToString("N") + ".db"); try { $env:DATABASE_URL = "sqlite:///$($tmpDb -replace '\\','/')"; backend/venv/Scripts/python.exe -m pytest backend/tests/test_golden_parity.py -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "golden parity tracer failed" }; backend/venv/Scripts/python.exe .planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py --mode tracer --json-out .planning/phases/04-evidence-driven-optimization/evidence/tracer_smoke.json; if ($LASTEXITCODE -ne 0) { throw "bench_backend tracer failed" } } finally { if ($null -eq $prevDb) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $prevDb }; Remove-Item "$tmpDb*" -Force -ErrorAction SilentlyContinue }` | ✅ (extend) + ❌ W0 | ⬜ pending |
| 04-01-02 | 01 | 1 | OPT-02, OPT-04 | T-04-01 | Deterministic golden parity captured from unmodified baseline (recommendations State 0/1/2, quiz precedence, empty/neutral/unknown fallbacks, seed exclusion, tie-breaking, catalog filters/sorts/pagination/detail) | unit/integration | `$prevDb = $env:DATABASE_URL; $tmpDb = Join-Path $env:TEMP ("scentrix-verify-" + [guid]::NewGuid().ToString("N") + ".db"); try { $env:DATABASE_URL = "sqlite:///$($tmpDb -replace '\\','/')"; backend/venv/Scripts/python.exe -m pytest backend/tests/test_golden_parity.py -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "golden parity failed" }; backend/venv/Scripts/python.exe -m pytest backend/tests -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "backend pytest failed" } } finally { if ($null -eq $prevDb) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $prevDb }; Remove-Item "$tmpDb*" -Force -ErrorAction SilentlyContinue }` | ❌ W0 | ⬜ pending |
| 04-01-03 | 01 | 1 | OPT-01 | T-04-01, T-04-03 | Reproducible local, Win32 Job-capped, OpenNext/Playwright frontend, 10-run `gh` CI, and read-only live baselines recorded without leaking `DATABASE_URL`/tokens or mutating Neon DB | benchmark / script | `backend/venv/Scripts/python.exe -c "import json, pathlib; p = pathlib.Path('.planning/phases/04-evidence-driven-optimization'); files = ['evidence/backend_baseline.json','evidence/frontend_baseline.json','evidence/ci_baseline.json','evidence/live_baseline.json']; assert all((p / f).exists() and (p / f).stat().st_size > 100 for f in files); [json.loads((p / f).read_text()) for f in files]; md = (p / '04-BASELINES.md').read_text(); assert 'Ranked' in md and 'tracemalloc' in md and 'Win32' in md; print('OK Stage A baselines')"; if ($LASTEXITCODE -ne 0) { throw "baseline artifact validation failed" }; & "C:\Program Files\Git\bin\bash.exe" .github/scripts/test-classify-changes.sh; if ($LASTEXITCODE -ne 0) { throw "test-classify-changes failed" }` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 2 | OPT-02, OPT-03 | T-04-06 | Explicit human approval gate reviewing `04-BASELINES.md` ranked candidates before any edit lands in `backend/`, `frontend/`, or `.github/workflows/ci-cd.yml` | checkpoint:decision (`blocking-human`) | Manual owner approval of ranked candidate IDs (`D-08`, `D-16`) | N/A | ⬜ pending |
| 04-02-02 | 02 | 2 | OPT-02, OPT-04 | T-04-04, T-04-05 | Approved backend optimizations preserve exact ordered IDs, serialized scores, explanations, bounded `@lru_cache(maxsize=32)`, and public-only `Cache-Control` (never on `/recommendations/*` or `/fragrances/quiz/*`) | unit/integration + bench | `$prevDb = $env:DATABASE_URL; $tmpDb = Join-Path $env:TEMP ("scentrix-verify-" + [guid]::NewGuid().ToString("N") + ".db"); try { $env:DATABASE_URL = "sqlite:///$($tmpDb -replace '\\','/')"; backend/venv/Scripts/python.exe -m pytest backend/tests/test_golden_parity.py -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "golden parity failed" }; backend/venv/Scripts/python.exe -m pytest backend/tests -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "backend pytest failed" } } finally { if ($null -eq $prevDb) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $prevDb }; Remove-Item "$tmpDb*" -Force -ErrorAction SilentlyContinue }; backend/venv/Scripts/python.exe -m ruff check backend/app; if ($LASTEXITCODE -ne 0) { throw "ruff check failed" }; Push-Location backend; try { & "C:\Program Files\Git\bin\bash.exe" ../.github/scripts/check-deps-parity.sh; if ($LASTEXITCODE -ne 0) { throw "check-deps-parity failed" } } finally { Pop-Location }; backend/venv/Scripts/python.exe .planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py --mode full --json-out .planning/phases/04-evidence-driven-optimization/evidence/backend_after.json; if ($LASTEXITCODE -ne 0) { throw "bench_backend full failed" }` | ✅ + W0 | ⬜ pending |
| 04-02-03 | 02 | 2 | OPT-03, OPT-04 | T-04-06 | Approved frontend/CI optimizations preserve `next@16.3.8`, `@opennextjs/cloudflare@1.20.9`, 10s/80s retry-once contract, functional E2E, and local 18 visual baselines (Windows caveat recorded) | build + E2E + visual | `$venvScripts = (Resolve-Path backend\venv\Scripts).Path; $prevPath = $env:PATH; $prevApiUrl = $env:NEXT_PUBLIC_API_URL; Push-Location frontend; try { npm run type-check; if ($LASTEXITCODE -ne 0) { throw "type-check failed" }; npx eslint .; if ($LASTEXITCODE -ne 0) { throw "eslint failed" }; $env:NEXT_PUBLIC_API_URL = 'https://scentrix-api.onrender.com'; npm run build; if ($LASTEXITCODE -ne 0) { throw "next build failed" }; npx opennextjs-cloudflare build; if ($LASTEXITCODE -ne 0) { throw "opennext build failed" }; if (Get-ChildItem .open-next/assets/_next/static/chunks -Recurse -File | Select-String -Pattern 'localhost:8000' -SimpleMatch -Quiet) { throw "localhost:8000 leaked into client chunks" }; Remove-Item Env:NEXT_PUBLIC_API_URL -ErrorAction SilentlyContinue; $env:PATH = "$venvScripts;$prevPath"; npm run test:e2e:functional; if ($LASTEXITCODE -ne 0) { throw "test:e2e:functional failed" }; npm run test:e2e:visual; if ($LASTEXITCODE -ne 0) { throw "test:e2e:visual failed" } } finally { $env:PATH = $prevPath; if ($null -eq $prevApiUrl) { Remove-Item Env:NEXT_PUBLIC_API_URL -ErrorAction SilentlyContinue } else { $env:NEXT_PUBLIC_API_URL = $prevApiUrl }; Pop-Location }; $prevDb = $env:DATABASE_URL; $tmpDb = Join-Path $env:TEMP ("scentrix-verify-" + [guid]::NewGuid().ToString("N") + ".db"); try { $env:DATABASE_URL = "sqlite:///$($tmpDb -replace '\\','/')"; backend/venv/Scripts/python.exe -m pytest backend/tests -q --no-cov; if ($LASTEXITCODE -ne 0) { throw "backend pytest failed" } } finally { if ($null -eq $prevDb) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $prevDb }; Remove-Item "$tmpDb*" -Force -ErrorAction SilentlyContinue }; & "C:\Program Files\Git\bin\bash.exe" .github/scripts/test-classify-changes.sh; if ($LASTEXITCODE -ne 0) { throw "test-classify-changes failed" }` | ✅ | ⬜ pending |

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
