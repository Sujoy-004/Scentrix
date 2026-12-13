---
phase: 01-native-python-deployment
researched: 2026-12-13
status: complete
confidence: high
---

# Phase 1 Research: Native Python deployment, Docker out of CI

## Summary

The locked decisions in 01-CONTEXT.md (D-01 to D-16) are feasible as written. Live Render documentation confirms every load-bearing semantic this phase relies on: fully-qualified PYTHON_VERSION, rootDir behaviour, required buildCommand/startCommand for non-Docker services, existing-service Blueprint sync by name, sync:false preservation on update, and autoDeployTrigger off.

Two facts need execution-time proof rather than assumption, and both are already inside the locked proof bar: (1) whether Render runs the start command from rootDir (the temp service in D-13/D-14 proves it), and (2) whether actions/setup-python resolves python-version 3.11.18 (proven by the first CI run after the pin change).

Python 3.11.18 is a real released patch version (python.org release page verified 2026-12-13), so the exact pin in D-07/D-08 is satisfiable on both Render and GitHub Actions.

## Verified Render semantics

### 1. PYTHON_VERSION must be fully qualified — D-07 holds
Source: https://render.com/docs/python-version
- Set via the PYTHON_VERSION environment variable to a fully qualified version (example given: 3.13.5). Any released version from 3.7.3 onward can be specified. Unqualified forms are only acceptable in a .python-version file, which D-07 correctly avoids.
- Consequence: PYTHON_VERSION=3.11.18 in render.yaml envVars is the correct mechanism. Default versions by service creation date do not apply once the variable is set.

### 2. rootDir scopes build triggers and commands — D-05 holds with one proof obligation
Source: https://render.com/docs/blueprint-spec.md (rootDir section)
- rootDir is the service root directory within the repo. Changes to files outside rootDir do not trigger a build for the service.
- dockerfilePath is relative to rootDir (relevant only to the current Docker shape; the conversion removes those fields).
- Implication A (filter): with rootDir backend, non-backend changes will not trigger backend builds. Acceptable here because production deploys are gated by the exact-SHA Deploy Hook (autoDeployTrigger off), not by auto-deploy on push. The planner must keep the hook path untouched.
- Implication B (working directory): build and start commands are expected to run from rootDir, which is what makes pip install -r requirements.txt and app.main:app resolve. This is the one semantic NOT confirmed verbatim in the fetched spec text. The temp Render service (D-13/D-14) is the proof. If the proof fails, execution must STOP and surface the deviation; D-04 locks the exact commands, so silently adding cd/PYTHONPATH workarounds would break a locked decision.

### 3. buildCommand and startCommand are required for non-Docker services — D-04 holds
Source: blueprint-spec.md (buildCommand/startCommand sections)
- buildCommand is required for non-Docker-based services; the documented Python example is literally pip install -r requirements.txt.
- startCommand is required for most services.
- Consequence: the D-04 pair (pip install -r requirements.txt with rootDir backend; python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT) matches the documented shape exactly.

### 4. Existing-service Blueprint sync applies by name — D-01 holds
Source: blueprint-spec.md (name field)
- If the name of an existing service is added to the Blueprint file, Render attempts to apply the Blueprint configuration to that existing service.
- Consequence: converting scentrix-api in place means editing render.yaml for the existing service name and syncing; no replacement service. Service identity, URL, and Deploy Hook target are preserved by construction.

### 5. sync:false values are ignored on update — D-03 holds
Source: blueprint-spec.md (envVars / sync discussion)
- Render prompts for sync:false values only during initial Blueprint creation. When an existing Blueprint is updated, Render ignores sync:false variables; new secrets must be added manually.
- Consequence: DATABASE_URL with sync:false in the converted render.yaml keeps the stored Neon value untouched during the runtime conversion. Do not change it to a value: entry (that would put a secret in the repo).

### 6. autoDeployTrigger off — D-03/D-06 hold
Source: blueprint-spec.md (autoDeployTrigger)
- off disables auto-deploys and replaces the deprecated autoDeploy: false.
- Consequence: keeping autoDeployTrigger: "off" preserves gated exact-SHA deploys. Phase 1 changes no deployment trigger behaviour.

## Python 3.11.18 availability — D-07/D-08 pins are satisfiable
- python.org release page for 3.11.18 exists (verified 2026-12-13): https://www.python.org/downloads/release/python-31118/
- Render accepts any fully qualified released version from 3.7.3 onward (python-version doc).
- actions/setup-python accepts an exact patch version in python-version; resolution of 3.11.18 depends on the setup-python versions manifest being current. Risk is low (3.11.18 shipped well before this phase) but nonzero: the first CI run after the pin change is the proof, and python-version: "3.11" remains the documented fallback if the manifest lags. The planner should include a verify step that surfaces this explicitly rather than letting CI fail opaque.
## Standard Stack

| Layer | Choice | Source of truth |
|---|---|---|
| Runtime | Render native Python (runtime: python) | render.yaml (converted) |
| Python | 3.11.18 exact via PYTHON_VERSION env var | D-07; Render python-version doc |
| Install | pip install -r requirements.txt (rootDir backend) | D-04; backend/requirements.txt |
| Start | python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT | D-04; matches Dockerfile CMD contract |
| CI Python | actions/setup-python v5, python-version "3.11.18" x3 | D-08; ci-cd.yml pins 146/264/319 |
| Serving deps | backend/requirements.txt (18 lines, unchanged) | Same file the Docker image installs |

Note the deliberate split that already exists and that Phase 1 must not disturb: CI tests install the pyproject dev extra (pip install -e ".[dev]", ci-cd.yml line 152) because tests need pytest/ruff/mypy, while the deployed runtime installs only requirements.txt. The native build follows the runtime side of that split, exactly like the Dockerfile does today.

## Local deploy surface (verified 2026-12-13)

- render.yaml (37 lines): service scentrix-api, runtime docker (line 12), dockerfilePath ./backend/Dockerfile (line 16), dockerContext ./ (line 17), plan free, region frankfurt, branch main, healthCheckPath /health, autoDeployTrigger off, DATABASE_URL sync:false, ALLOWED_ORIGINS value unchanged.
- backend/Dockerfile (47 lines, rollback artifact, DO NOT modify): FROM python:3.11-slim, PYTHONPATH=/app, installs backend/requirements.txt, copies backend/app, non-root appuser, CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}. The native start command dropping the ${PORT:-8000} default is correct: Render always injects PORT for native services, and D-04 locks --port $PORT.
- .github/workflows/ci-cd.yml (578 lines): backend job lines 131-173 (working-directory backend, setup-python pin line 146, Docker smoke lines 162-173, job display name line 132); additional setup-python pins at lines 264 (e2e) and 319 (visual-regression); deploy jobs after line ~340 implement exact-SHA hook + poll and must not be touched by this phase.

## Architecture Patterns

### Convert in place, prove in a throwaway twin
Keep the production service identity fixed (D-01). Prove the native shape on a temporary service with identical configuration and an isolated SQLite database (D-13), then delete the twin (D-14). Production conversion happens only in Phase 2, behind the authorization gate.

### rootDir backend mirrors the proven CI layout
The backend CI job already runs with working-directory backend (ci-cd.yml line 139) and installs/tests successfully from there. rootDir backend (D-05) makes Render use the same relative layout: requirements.txt and the app package resolve without PYTHONPATH tricks.

### Equivalence is the contract
Native must be behaviourally identical to the Docker runtime it replaces: same requirements file, same uvicorn target, same host/port binding, same /health contract (main.py lines 69-78: database_ready via ensure_schema(), gs_embeddings.initialized). Any deviation is a Phase 1 failure, not an optimization opportunity (optimizations are Phase 4).

## Don't Hand-Roll

- Smoke requests come from existing tests and route contracts (D-10): backend/tests/test_health.py, test_database.py, and the verified route surface in 01-CONTEXT.md canonical refs. Do not invent payloads.
- Install strategy comes from backend/requirements.txt unchanged (D-04). Do not introduce a lockfile migration, a pyproject-based production install, or a second requirements file in this phase.
- Render configuration comes from render.yaml Blueprint fields (buildCommand/startCommand/envVars), not from dashboard-only settings, so the conversion is reviewable in git.

## Common Pitfalls

1. **Unqualified PYTHON_VERSION (3.11 instead of 3.11.18).** Render rejects the unqualified form for the env var method. D-07 already requires the fully qualified form; the plan verify step must grep the converted render.yaml for the exact string.
2. **rootDir build-filter surprise.** After conversion, pushes touching only non-backend files will not trigger backend builds. This is harmless under hook-gated deploys, but anyone testing the temp service via push-triggered builds must push a backend/ change (or trigger manually). Note it in the temp-service task.
3. **Start-command working directory assumption.** If Render does not run startCommand from rootDir, app.main:app will not import. D-04 locks the command text, so the correct response to a failed proof is STOP and escalate, not an improvised cd/PYTHONPATH edit.
4. **Removing the Docker smoke before native proof.** Sequence matters: local fresh-venv smoke and temp-service proof first (Plan 01-01), CI Docker-smoke removal second (Plan 01-02). The Dockerfile itself stays until the Phase 2 go/no-go (D-16) regardless of CI.
5. **setup-python patch resolution.** If the actions/setup-python manifest does not yet carry 3.11.18, CI fails at setup. Low probability; explicit fallback is reverting that pin to "3.11" and recording the deviation. The CI run immediately after the pin change is the check.
6. **Secret handling on sync.** Never convert DATABASE_URL to a value: entry, and never print it during smoke or temp-service work. sync:false is preserved (D-03) and the temp service must use isolated SQLite, never production Neon (D-13).
## Validation Architecture

Phase requirement coverage: NDEP-01 (native Python service shape), NDEP-02 (Python 3.11.18 pin), NDEP-03 (artifacts load / boot smoke), NDEP-04 (env contract unchanged, DB-down degrade), NDEP-05 (Docker smoke out of CI, Dockerfile retained).

### Local fresh-venv smoke (NDEP-01, NDEP-02, NDEP-03) — before any Render touch
- Clean venv on Python 3.11.18; pip install -r backend/requirements.txt from the backend directory (mirrors rootDir semantics).
- Import app.main; start uvicorn app.main:app on a scratch port.
- GET /health returns 200 with database_ready true (isolated SQLite) and gs_embeddings.initialized true.
- GET /fragrances/catalog and GET /fragrances/{id} return real data (4559-item catalog file).
- POST /quiz/start, POST /quiz/{session_id}/answer, POST /recommendations/guest return valid responses built from existing test contracts (D-10).
- CORS preflight/response from https://scentrix.iamsujoy004.workers.dev origin is accepted (D-12).

### Database-down test (NDEP-04) — separate from the happy-path smoke
- Start the app with an unreachable DATABASE_URL. /health must still return 200 with database_ready false, and file-backed catalog requests must keep working (D-11). Quiz flows are explicitly not required without a database.

### Temporary Render service proof (NDEP-01, NDEP-03) — platform proof, then delete
- Create one temporary native Python service from the release branch with the exact D-04/D-07 configuration and isolated SQLite (D-13). Never production Neon, never production credentials.
- Verify: build succeeds from rootDir backend, service starts, /health green with embeddings initialized, catalog endpoints serve real data.
- Delete the temporary service after proof (D-14). Record the outcome in the phase verification notes.

### CI verification (NDEP-02, NDEP-05)
- All three setup-python pins read "3.11.18" (grep-verifiable); first CI run proves manifest resolution.
- docker/setup-buildx-action and docker/build-push-action steps are absent from the backend job; backend job display name no longer mentions Docker (D-15).
- Diff scope check: render.yaml + ci-cd.yml only (plus smoke artifacts per planner discretion); backend/Dockerfile and .dockerignore byte-unchanged; deploy jobs (exact-SHA hook, backend-first ordering, no-cancel) untouched.
- Authorization gate check (D-16): no merge to main, no push to main, no production deploy anywhere in this phase.

### Nyquist mapping

| Requirement | Automated check | Manual/platform check |
|---|---|---|
| NDEP-01 native shape | Grep converted render.yaml for runtime/rootDir/build/start exact strings | Temp service build+start proof |
| NDEP-02 Python pin | Grep render.yaml + ci-cd.yml for 3.11.18 (x4 sites: 1 env var + 3 CI pins) | CI run resolves pin; temp service reports 3.11.18 |
| NDEP-03 boot/artifacts | Fresh-venv smoke script exit 0; /health + catalog assertions | Temp service /health + catalog over HTTP |
| NDEP-04 env/DB-down | DB-down smoke asserts database_ready false + catalog 200 | Diff confirms DATABASE_URL/ALLOWED_ORIGINS untouched |
| NDEP-05 Docker out of CI | Grep ci-cd.yml: no docker/ actions; git diff shows Dockerfile untouched | n/a |

## Open Questions

1. **rootDir working directory for startCommand** — expected from rootDir per monorepo convention, but not stated verbatim in the fetched spec. Resolved by temp-service evidence during Plan 01-01 execution. On failure: STOP and escalate (D-04 locks the command). Owner: executor of 01-01.
2. **setup-python 3.11.18 manifest resolution** — low risk, resolved by first CI run after Plan 01-02 pin change. Fallback documented in Pitfall 5. Owner: Plan 01-02 verify step.
3. **Temp service creation mechanics** (dashboard vs API vs CLI) — executor discretion per 01-CONTEXT.md Claude's Discretion, bounded by D-13/D-14 isolation and deletion. If credentials are unavailable to the executor, the plan must carry a manual checkpoint step instead of assuming access.

## Sources

- Render Blueprint spec (Markdown): https://render.com/docs/blueprint-spec.md — rootDir, buildCommand, startCommand, name/existing-service sync, sync:false updates, autoDeployTrigger.
- Render, Setting Your Python Version: https://render.com/docs/python-version — PYTHON_VERSION fully qualified requirement, precedence over .python-version, supported range 3.7.3+.
- Python.org release page: https://www.python.org/downloads/release/python-31118/ — 3.11.18 is a released version.
- actions/setup-python: https://raw.githubusercontent.com/actions/setup-python/main/README.md — python-version input accepts exact patch versions.
- Local files verified 2026-12-13: render.yaml, backend/Dockerfile, backend/requirements.txt, backend/pyproject.toml, backend/app/main.py, .github/workflows/ci-cd.yml, .planning/phases/01-native-python-deployment/01-CONTEXT.md.

---
*Phase: 1-Native Python deployment, Docker out of CI*
*Research completed: 2026-12-13 (parent takeover after spawned researcher returned without writing a file; built-in web search was billing-blocked with HTTP 402, so live Render/python.org docs were fetched directly; agent-reach CLI is not installed on this host and was not needed)*
---
