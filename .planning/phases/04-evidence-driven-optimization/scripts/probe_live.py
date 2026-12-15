#!/usr/bin/env python3
"""Conservative read-only live baseline (Phase 04 / 04-01, D-04).

Low-frequency (>=1s pacing, N<=3 sequential samples), strictly read-only:
GET /health, GET /fragrances/catalog, GET /fragrances/{id}, stateless
POST /recommendations/guest (State 0/1/2), and frontend GET page loads.
NEVER calls /fragrances/quiz/session/start or any DB-mutating endpoint.
NEVER load-tests, restarts, or redeploys. Never logs credentials.
Stdlib urllib only; no third-party live-dependency imports.
"""
from __future__ import annotations

import argparse
import json
import statistics
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
PHASE_DIR = ROOT / ".planning" / "phases" / "04-evidence-driven-optimization"
EVIDENCE = PHASE_DIR / "evidence"
API_BASE = "https://scentrix-api.onrender.com"
FRONT_BASE = "https://scentrix.iamsujoy004.workers.dev"
PROBE_ID = "frag_elizabeth-arden_provocative-woman_2004"
TOP_ID = "frag_mugler_alien_2005"
STATE2 = {
    "ratings": [
        {"fragrance_id": TOP_ID, "rating": 9.0, "top_notes": ["vanilla", "oud"], "accords": ["amber"]},
        {"fragrance_id": "frag_dior_sauvage_2015", "rating": 2.0, "top_notes": ["leather"], "accords": ["woody"]},
        {"fragrance_id": TOP_ID, "rating": 8.0, "top_notes": ["rose"], "accords": ["floral"]},
    ],
    "quiz_submitted": False,
}


def _pct(values, p):
    if not values:
        return 0.0
    s = sorted(values)
    k = (len(s) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(s) - 1)
    return s[f] if f == c else s[f] + (s[c] - s[f]) * (k - f)


def _stats(values):
    return {
        "n": len(values),
        "median_ms": round(statistics.median(values), 1) if values else None,
        "p95_ms": round(_pct(values, 95), 1) if values else None,
        "samples_ms": [round(v, 1) for v in values],
    }


def _one(url, payload=None, timeout=60):
    t0 = time.perf_counter()
    try:
        if payload is None:
            req = urllib.request.Request(url, method="GET", headers={"User-Agent": "scentrix-stageA-probe/1.0"})
        else:
            data = json.dumps(payload).encode()
            req = urllib.request.Request(url, data=data, method="POST", headers={"Content-Type": "application/json", "User-Agent": "scentrix-stageA-probe/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
            return {
                "status": resp.status,
                "ms": round((time.perf_counter() - t0) * 1000.0, 1),
                "bytes": len(body),
                "content_type": resp.headers.get("Content-Type"),
                "cache_control": resp.headers.get("Cache-Control"),
            }
    except urllib.error.HTTPError as exc:
        return {"status": exc.code, "ms": round((time.perf_counter() - t0) * 1000.0, 1), "error": str(exc)[:200]}
    except Exception as exc:
        return {"status": None, "ms": round((time.perf_counter() - t0) * 1000.0, 1), "error": (type(exc).__name__ + ": " + str(exc))[:300]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json-out", default=str(EVIDENCE / "live_baseline.json"))
    ap.add_argument("--n", type=int, default=3)
    ap.add_argument("--pacing-s", type=float, default=1.25)
    args = ap.parse_args()
    n = max(1, min(5, args.n))
    targets = [
        ("api_health", API_BASE + "/health", None),
        ("api_catalog20", API_BASE + "/fragrances/catalog?limit=20&offset=0", None),
        ("api_detail_probe", API_BASE + "/fragrances/" + PROBE_ID, None),
        ("api_reco_state0", API_BASE + "/recommendations/guest", {"ratings": [], "quiz_submitted": False}),
        ("api_reco_state1", API_BASE + "/recommendations/guest", {"ratings": [{"fragrance_id": TOP_ID, "rating": 9.0, "top_notes": [], "accords": []}], "quiz_submitted": False}),
        ("api_reco_state2", API_BASE + "/recommendations/guest", STATE2),
        ("front_home", FRONT_BASE + "/", None),
        ("front_families", FRONT_BASE + "/families", None),
        ("front_family_amber", FRONT_BASE + "/families/amber", None),
        ("front_recommendations", FRONT_BASE + "/recommendations", None),
        ("front_detail_probe", FRONT_BASE + "/fragrances/" + PROBE_ID, None),
    ]
    results = {}
    for label, url, payload in targets:
        samples = []
        last = None
        for i in range(n):
            last = _one(url, payload)
            if last.get("status") is not None:
                samples.append(last["ms"])
            if i < n - 1:
                time.sleep(args.pacing_s)
        results[label] = {
            "url": url,
            "method": "POST" if payload is not None else "GET",
            "stats": _stats(samples),
            "last": {k: v for k, v in (last or {}).items() if k != "ms"},
            "first_sample_note": "Sample 0 may be a cold-woken Render instance; median across N with >=1s pacing is the recorded warm observation separate from first-sample cold-wake latency.",
        }
        print(label, results[label]["stats"])
        time.sleep(args.pacing_s)
    payload = {
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "api_base": API_BASE,
        "frontend_base": FRONT_BASE,
        "method": "Sequential urllib GET/stateless POST, N=%d, pacing >=%.2fs. No quiz/session/start, no load test, no restart/redeploy." % (n, args.pacing_s),
        "keep_warm_context": "keep-warm.yml cron */16 * * * * pings Render health; Render free tier sleeps after idle, so first-sample latency may include wake time. Recorded separately via first_sample_note; medians reflect warm observations.",
        "targets": results,
    }
    out = Path(args.json_out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print("wrote", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
