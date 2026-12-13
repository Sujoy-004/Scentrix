# Phase 1: Native Python deployment, Docker out of CI - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-13
**Phase:** 1-Native Python deployment, Docker out of CI
**Areas discussed:** Render service shape, Build & start commands + working directory, Python version pinning, Proof bar before production switch

---

## Render service shape

| Option | Description | Selected |
|--------|-------------|----------|
| Convert existing service in place (Blueprint sync/API) | Keep scentrix-api identity, URL, hook; verify live facts first; autoDeploy off; sync:false preserved | ✓ |
| Create new replacement production service | New identity/URL/hook — rejected as unnecessary churn | |

**User's choice:** Convert existing service in place; verify service ID, Blueprint association, env config, URL/region/plan/health path, hook and auto-deploy before changing anything.
**Notes:** Render documents runtime change via Blueprint sync or API update; sync:false variables are ignored on updates to an existing Blueprint.

---

## Build & start commands + working directory

| Option | Description | Selected |
|--------|-------------|----------|
| rootDir backend + pip install -r requirements.txt + python -m uvicorn app.main:app on $PORT | Same install file as Docker; app.main resolves naturally from backend/ | ✓ |
| Repo-root build with PYTHONPATH | Mirrors Docker layout — rejected, unnecessary complexity | |
| pip install -e . (pyproject) | Different install path than Docker — rejected for migration phase | |

**User's choice:** Runtime python, Root directory backend, Build `pip install -r requirements.txt`, Start `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
**Notes:** No reason to change dependency installation strategy during the runtime migration.

---

## Python version pinning

| Option | Description | Selected |
|--------|-------------|----------|
| Exact 3.11.18 via PYTHON_VERSION env + CI pins changed to 3.11.18 | Explicit in service config; local/CI/Render agree on patch version | ✓ |
| .python-version / runtime.txt file | Rejected — env var preferred | |
| Loose 3.11 | Patch drift between CI and Render — rejected | |

**User's choice:** Python 3.11.18 via `PYTHON_VERSION` env var; change CI python-version "3.11" -> "3.11.18" (all three pins).
**Notes:** Render requires a fully qualified version for PYTHON_VERSION.

---

## Proof bar before production switch

| Option | Description | Selected |
|--------|-------------|----------|
| Fresh-venv full smoke + separate DB-down test + one temporary Render test service | Install/import/start/health/catalog/quiz/guest-reco/CORS locally; DB-down degrade separately; temp service on release branch with isolated SQLite, then deleted | ✓ |
| Health-only smoke | Too weak — rejected | |
| Permanent staging service | Rejected — temporary only, no prod Neon/credentials | |

**User's choice:** Full local smoke from existing tests/contracts (no invented payloads); DB-down verified separately without requiring DB-dependent features; one temporary native test service after local pass, then deleted.
**Notes:** No production runtime switch, merge, push to main, or deployment without separate approval. Initial changes only render.yaml + ci-cd.yml (main.py only on proven startup issue). Dockerfile + .dockerignore kept until native production verified.

---

## Claude's Discretion

- Smoke-test script form (pytest vs standalone vs CI step) and temp-service naming/teardown mechanics, within the locked isolation rules.

## Deferred Ideas

- Retiring Dockerfile (Phase 2 go decision / Phase 3 cleanup); SEC-03 log/CORS hardening (v2); smoke automation expansion (Phase 3/4).
