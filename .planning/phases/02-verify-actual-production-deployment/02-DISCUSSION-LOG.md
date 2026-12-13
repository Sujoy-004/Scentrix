# Phase 2: Verify actual production deployment - Discussion Log

> **Audit trail only.** Decisions are in 02-CONTEXT.md.

**Date:** 2026-12-13
**Phase:** 2-verify-actual-production-deployment
**Areas discussed:** Production switch path, Verification depth and evidence, Go/No-Go and Dockerfile fate, Rollback and failure handling

---

## Production switch path
| Option | Description | Selected |
|---|---|---|
| A — Stop if single-authority unprovable | Dashboard-manual, agent verifies | ✓ |
| B — Sequential double-deploy same SHA | Blueprint then hook | |
| A — Bypass merge after preflight | Push 1cf558a, admin bypass, ruleset untouched | ✓ (Q2a) |
| A — Scoped Render API key in host env | Fine-grained, revoke after | ✓ (Q3a) |
| B — Dashboard-manual execution | User executes | |

**User choice:** Q1a, Q2a, Q3a + conditions 1-5 (scoped key, Auto Sync verified disabled, one authority GitHub Actions, preserve identity/URL/Neon/Cloudflare/plan, preflight + known-good snapshot before merge).
**Notes:** retain existing service; verify Blueprint identity/branch/Auto Sync/service ID/API format before implementation.

## Verification depth and evidence
| Option | Description | Selected |
|---|---|---|
| A — Synthetic journey, verified cleanup | 1 guest row, verify purge ≤30min | ✓ (Q4a conditional*) |
| B — Strictly read-only | Quiz gate via temp evidence only | |
| A — Agent browser automation | Network/console evidence | ✓ (Q5a) |
| B — Manual browser run |pUser screenshots | |

**User choice:** Q4a conditional on verifying actual cleanup within 30 minutes (do not assume TTL); Q5a. Read-only first, one identified synthetico journey after DB impact confirmed; no CI expansion.
**Notes:** guest-finalize saves finalized=true without delete (quiz.py:648); auth finalize forbidden.

## Go / No-Go and Dockerfile fate
| Option | Description | Selected |
|---|---|---|
| A — Separate Phase 3 commit after GO | Snapshot preserved in Phase 2 evidence | ✓ (Q6a) |
| B — Fixed soak window | State days | |

**User choice:** Q6a. All VERF gates must pass; database_ready=false + file-backed OK is still NO-GO.
**Notes:** retain Dockerfile/.dockerignore until verified+stable; delete only in Phase 3.

## Rollback and failure handling
| Option | Description | Selected |
|---|---|---|
| A — Conditional pre-auth rollback | Documented Docker restore only, migration window only | ✓ (Q7a) |
| B — Ask every time | | |
| A — No prod fix-forward | Bounded retries then rollback; no competing deploy | ✓ (Q8a) |
| B — Bounded fix-forward window | | |

**User choice:** Q7a scoped, Q8a. Rollback button must not be assumed to restore runtime.
**Notes:** final GO/NO-GO authority is user's; agent executes only authorized actions incl. rollback.

## Claude's Discretion
Verification script form, preflight formatting, browser mechanics within evidence rules.

## Deferred Ideas
Dockerfile deletion (Phase 3 commit), CI simplification (Phase 3), optimization (Phase 4), SEC hardening (v2).

## Verification notes (agent, during discussion)
- PR #1: ruleset 29354257 requires 1 approval; only Copilot COMMENTED (quota) -> REVIEW_REQUIRED/BLOCKED; checks SUCCESS, deploys SKIPPED; admin bypass always.
- Quiz: guest-finalize no delete; TTL purge on create/read; guest reco read-only.
- Catalog data.total live = 4559. Prod still Docker; health/catalog healthy.
- Local 1cf558a docs-only unpushed; PR head 4be371c.
- Web search unavailable (provider balance); Render docs fetch unusable HTML — Auto Sync/Update Service/rollback claims left as preflight hypotheses (D-20).
- Decisions are planning decisions only; preflight + authorization gate precede any prod operation.
