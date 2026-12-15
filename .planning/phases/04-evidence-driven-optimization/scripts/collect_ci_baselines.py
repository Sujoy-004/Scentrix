#!/usr/bin/env python3
"""Stage A CI duration baseline (Phase 04 / 04-01, D-06).

Read-only: queries `gh run list` / `gh run view` for the last 10 completed
runs on main plus the most recent PR e2e reference. Triggers nothing.
Never prints tokens; stores only public run metadata.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
PHASE_DIR = ROOT / ".planning" / "phases" / "04-evidence-driven-optimization"
EVIDENCE = PHASE_DIR / "evidence"


def gh_json(args):
    proc = subprocess.run(["gh"] + args, capture_output=True, text=True, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError("gh failed: " + " ".join(args) + " :: " + (proc.stderr or proc.stdout)[:500])
    return json.loads(proc.stdout)


def _ts(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _dur_seconds(start, end):
    a, b = _ts(start), _ts(end)
    if a is None or b is None:
        return None
    return round((b - a).total_seconds(), 1)


def classify(run):
    name = (run.get("workflowName") or "").lower()
    conclusion = (run.get("conclusion") or "").lower()
    if conclusion not in ("success", ""):
        return "excluded-" + conclusion
    if "keep" in name or "warm" in name:
        return "excluded-keep-warm"
    if run.get("event") == "pull_request":
        return "validate-only"
    return "full-deploy"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json-out", default=str(EVIDENCE / "ci_baseline.json"))
    ap.add_argument("--limit", type=int, default=10)
    args = ap.parse_args()
    fields = "databaseId,workflowName,conclusion,createdAt,updatedAt,headSha,event,status"
    runs = gh_json(["run", "list", "--branch", "main", "--status", "completed", "--limit", str(args.limit), "--json", fields])
    rows = []
    for run in runs:
        rid = run.get("databaseId")
        detail = {}
        jobs = []
        try:
            detail = gh_json(["run", "view", str(rid), "--json", "jobs,createdAt,updatedAt,conclusion"])
            for job in detail.get("jobs") or []:
                jobs.append({
                    "name": job.get("name"),
                    "conclusion": job.get("conclusion"),
                    "startedAt": job.get("startedAt"),
                    "completedAt": job.get("completedAt"),
                    "duration_s": _dur_seconds(job.get("startedAt"), job.get("completedAt")),
                })
        except Exception as exc:
            jobs = [{"error": str(exc)[:300]}]
        first_started = None
        for job in jobs:
            if job.get("startedAt"):
                first_started = job["startedAt"]
                break
        created = run.get("createdAt") or detail.get("createdAt")
        ended = run.get("updatedAt") or detail.get("updatedAt")
        queue_s = _dur_seconds(created, first_started) if first_started else None
        exec_s = _dur_seconds(first_started, ended) if first_started else None
        total_s = _dur_seconds(created, ended)
        rows.append({
            "databaseId": rid,
            "workflowName": run.get("workflowName"),
            "conclusion": run.get("conclusion"),
            "event": run.get("event"),
            "headSha": run.get("headSha"),
            "createdAt": created,
            "firstJobStartedAt": first_started,
            "updatedAt": ended,
            "queue_duration_s": queue_s,
            "execution_duration_s": exec_s,
            "total_duration_s": total_s,
            "run_class": classify(run),
            "jobs": jobs,
        })
    pr_ref = None
    try:
        pr_runs = gh_json(["run", "list", "--event", "pull_request", "--status", "completed", "--limit", "1", "--json", fields])
        if pr_runs:
            pr = pr_runs[0]
            detail = gh_json(["run", "view", str(pr.get("databaseId")), "--json", "jobs,createdAt,updatedAt,conclusion"])
            jobs = []
            for job in detail.get("jobs") or []:
                jobs.append({
                    "name": job.get("name"),
                    "conclusion": job.get("conclusion"),
                    "startedAt": job.get("startedAt"),
                    "completedAt": job.get("completedAt"),
                    "duration_s": _dur_seconds(job.get("startedAt"), job.get("completedAt")),
                })
            first_started = next((j["startedAt"] for j in jobs if j.get("startedAt")), None)
            pr_ref = {
                "databaseId": pr.get("databaseId"),
                "workflowName": pr.get("workflowName"),
                "conclusion": pr.get("conclusion"),
                "createdAt": pr.get("createdAt") or detail.get("createdAt"),
                "firstJobStartedAt": first_started,
                "updatedAt": pr.get("updatedAt") or detail.get("updatedAt"),
                "queue_duration_s": _dur_seconds(pr.get("createdAt") or detail.get("createdAt"), first_started) if first_started else None,
                "total_duration_s": _dur_seconds(pr.get("createdAt") or detail.get("createdAt"), pr.get("updatedAt") or detail.get("updatedAt")),
                "run_class": classify(pr),
                "jobs": jobs,
                "note": "Most recent PR run reference (supplemental; PR runs exercise validate + e2e paths).",
            }
    except Exception as exc:
        pr_ref = {"error": str(exc)[:300]}
    totals = [r["total_duration_s"] for r in rows if r.get("total_duration_s") is not None]
    payload = {
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "method": "gh run list/view read-only; queue = createdAt->first job startedAt; execution = first job startedAt->updatedAt",
        "runs": rows,
        "most_recent_pr_run": pr_ref,
        "summary": {
            "n_runs": len(rows),
            "total_duration_s": totals,
            "note": "Classes: docs-only runs (classifier no-op) still appear as completed CI/CD runs on push; see run_class per row. Cancelled/failed rows are labeled excluded-* and must not be averaged as deploy baselines.",
        },
    }
    out = Path(args.json_out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print("wrote", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
