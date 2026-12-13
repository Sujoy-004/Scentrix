---
phase: "02"
slug: "verify-actual-production-deployment"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-13"
---

# Phase 2 — Validation Strategy

> Per-phase validation contract. Phase 2 is live-operations verification (D-08): observable production probes with recorded evidence, not new unit tests. No CI expansion; mirror ci-cd.yml smoke assertions only.

## Test Infrastructure

| Property | Value |
|---|---|
| Framework | curl / Render API (scoped key) / agent browser automation; backend pytest only as payload source |
| Config file | none — one-off probes recorded in 02-EXECUTION.md |
| Quick run command | curl -s https://scentrix-api.onrender.com/health |
| Full suite command | Per-gate probe sequence in 02-RESEARCH.md Validation Architecture (VERF-01..05) |
| Estimated runtime | Minutes per gate; synthetic-row cleanup waits up to 30 min QUIZ_TTL (D-10) |

## Sampling Rate

- After every task commit: record probe output (status/fields/timestamp/live SHA) in 02-EXECUTION.md
- After every plan wave: re-run health + catalog read-only probes
- Before verify-work: all VERF gates green + cleanup verified + GO/NO-GO recorded (VERF-05)
- Max feedback latency: immediate per probe; cleanup check at +30 min

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---|---|---|---|---|---|---|---|---|---|
| 02-01-01 | 01 | 1 | VERF-01, VERF-05 | T-02-01 | Scoped key host-env only; env values + hook URL never recorded | API read | Render GET service/deploys | W0 preflight | pending |
| 02-01-02 | 01 | 1 | VERF-01, VERF-02 | T-02-02 | Assert service ID before PATCH/hook; PATCH no-deploy verified | API + curl | List Deploys commit.id poll; GET /health | W0 | pending |
| 02-02-01 | 02 | 2 | VERF-03 | T-02-03 | Guest-only; no auth endpoints, no ratings, no DB writes beyond 1 row | curl journey | quiz start/answer/guest-finalize + guest reco | W0 | pending |
| 02-02-02 | 02 | 2 | VERF-04 | - | Production bundle only; no localhost | browser | Browser journey on Workers URL + CORS preflight | W0 | pending |
| 02-02-03 | 02 | 2 | VERF-05 | T-02-04 | Cleanup verified-or-finding; strict GO | manual record | 02-EXECUTION.md GO/NO-GO section | W0 | pending |

Status: pending / green / red / flaky

## Wave 0 Requirements

- [ ] Preflight snapshot recorded (D-18/D-20) before any mutation — Plan 02-01 Task 1
- [ ] Scoped Render key provisioned host-env only, or dashboard-manual fallback declared (D-06) — Plan 02-01 Task 1

Existing backend tests supply guest payload shapes; no new test infra (no CI expansion, D-08).

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|---|---|---|---|
| Auto Sync disabled/unable | VERF-01 (D-03) | Dashboard-only likely; no API toggle found | Preflight dashboard/API evidence; unprovable => STOP dashboard-manual |
| Frontend journey + console/network | VERF-04 | Browser-only evidence (D-12) | Agent browser automation; record screenshots/network/console |
| Go/No-Go decision | VERF-05 | User authority (D-13) | Written record; GO requires ALL gates green |
| Synthetic-row cleanup absence | VERF-03 | TTL purge triggers on next create/read, not a timer | Re-check after 30+ min / purge trigger; persistence = reported finding, no DB cleanup |

## Validation Sign-Off

- [ ] All tasks have automated verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency under 60s per probe (cleanup gate excepted)
- [ ] nyquist_compliant: true set in frontmatter

Approval: pending
