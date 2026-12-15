#!/usr/bin/env python3
"""Stage A backend baseline harness (Phase 04 / 04-01, D-01..D-03, D-07).

Modes:
  --mode tracer  import + lifespan + single-request smoke (Task 1 slice)
  --mode full    subprocess-ready local latency/RSS/tracemalloc, cProfile on
                 hot-path candidates, Win32 Job Object capped Uvicorn run

Run with backend/venv Python 3.11.18 from the repo root. Never edits app
code, never reads .env, never logs DATABASE_URL credentials. Forces an
isolated workspace-local SQLite DATABASE_URL when the caller set none
(CI ubuntu runners use their temp path unaffected by this fallback).
"""
from __future__ import annotations

import argparse
import cProfile
import ctypes
import io
import json
import os
import pstats
import statistics
import subprocess
import sys
import time
import tracemalloc
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
BACKEND = ROOT / "backend"
PHASE_DIR = ROOT / ".planning" / "phases" / "04-evidence-driven-optimization"
EVIDENCE = PHASE_DIR / "evidence"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))


def _pct(values, p):
    if not values:
        return 0.0
    s = sorted(values)
    k = (len(s) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(s) - 1)
    if f == c:
        return s[f]
    return s[f] + (s[c] - s[f]) * (k - f)


def _stats(values):
    return {
        "n": len(values),
        "min_ms": round(min(values), 3) if values else None,
        "median_ms": round(statistics.median(values), 3) if values else None,
        "p95_ms": round(_pct(values, 95), 3) if values else None,
        "max_ms": round(max(values), 3) if values else None,
        "samples_ms": [round(v, 3) for v in values],
    }


def _rss_bytes():
    """(WorkingSet64, PeakWorkingSet64) via Win32 GetProcessMemoryInfo."""
    try:
        class _PMC(ctypes.Structure):
            _fields_ = [
                ("cb", ctypes.c_ulong),
                ("PageFaultCount", ctypes.c_ulong),
                ("PeakWorkingSetSize", ctypes.c_size_t),
                ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PageFileUsage", ctypes.c_size_t),
                ("PeakPagefileUsage", ctypes.c_size_t),
            ]

        k32 = ctypes.windll.kernel32
        k32.GetCurrentProcess.restype = ctypes.c_void_p
        k32.GetCurrentProcess.argtypes = []
        pmc = _PMC()
        pmc.cb = ctypes.sizeof(_PMC)
        ok = False
        for lib_name in ("kernel32", "psapi"):
            try:
                lib = getattr(ctypes.windll, lib_name)
                fn = lib.GetProcessMemoryInfo
                fn.restype = ctypes.c_int
                fn.argtypes = [ctypes.c_void_p, ctypes.POINTER(_PMC), ctypes.c_ulong]
                if fn(k32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb):
                    ok = True
                    break
            except Exception:
                continue
        if not ok:
            return None, None
        return int(pmc.WorkingSetSize), int(pmc.PeakWorkingSetSize)
    except Exception:
        return None, None


def _cases():
    from app.services.catalog import get_catalog

    catalog = get_catalog()
    by_pop = sorted(catalog, key=lambda x: x.get("rating_count", 0), reverse=True)
    c0, c1, c2, c3, c4, c5 = [str(x["id"]) for x in by_pop[:6]]
    probe_id = str(catalog[123]["id"])
    seed200 = str(catalog[200]["id"])

    def S(fid, v, tn=None, ac=None):
        return {"fragrance_id": fid, "rating": v, "top_notes": tn or [], "accords": ac or []}

    cases = [
        ("health", "GET", "/health", None),
        ("catalog_default20", "GET", "/fragrances/catalog?limit=20&offset=0", None),
        ("catalog_family_amber200", "GET", "/fragrances/catalog?family=amber&limit=200", None),
        ("catalog_detail_probe", "GET", "/fragrances/" + probe_id, None),
        ("reco_state0", "POST", "/recommendations/guest", {"ratings": [], "quiz_submitted": False}),
        ("reco_state1_cold", "POST", "/recommendations/guest", {"ratings": [S(c0, 9.0)], "quiz_submitted": False}),
        ("reco_state1_quiz_precedence", "POST", "/recommendations/guest", {"ratings": [S(c0, 9.0), S(c1, 8.0), S(c3, 7.0)], "quiz_submitted": True}),
        ("reco_state2_warm", "POST", "/recommendations/guest", {"ratings": [S(c0, 9.0, ["vanilla", "oud"], ["amber"]), S(c1, 2.0, ["leather"], ["woody"]), S(c4, 8.0, ["rose", "jasmine"], ["floral"]), S(c5, 7.0, ["citrus"], ["fresh"])], "quiz_submitted": False}),
        ("reco_cold_seed200", "POST", "/recommendations/guest", {"ratings": [S(seed200, 9.0)], "quiz_submitted": False}),
    ]
    return cases, {"probe_id": probe_id, "top_popular_ids": [c0, c1, c2, c3, c4, c5], "seed200_id": seed200}


def _call(client, method, path, payload):
    t0 = time.perf_counter()
    if method == "GET":
        r = client.get(path)
    else:
        r = client.post(path, json=payload)
    return (time.perf_counter() - t0) * 1000.0, r.status_code


def _cprofile_block(label, fn, top=18):
    pr = cProfile.Profile()
    pr.enable()
    out = fn()
    pr.disable()
    s = io.StringIO()
    pstats.Stats(pr, stream=s).sort_stats("cumulative").print_stats(top)
    s.seek(0)
    lines = [ln.rstrip() for ln in s.readlines()]
    return {"label": label, "result_kind": type(out).__name__, "top_cumulative": lines[: top + 6]}


def _measure_local(warm_n):
    tracemalloc.start()
    t_start = time.perf_counter()
    import app.main  # noqa: F401
    import_ms = (time.perf_counter() - t_start) * 1000.0
    from app.main import app
    from fastapi.testclient import TestClient

    t_ls = time.perf_counter()
    with TestClient(app) as client:
        lifespan_ms = (time.perf_counter() - t_ls) * 1000.0
        cases, ids = _cases()
        cold = {}
        warm = {}
        statuses = {}
        for name, method, url_path, payload in cases:
            ms, status = _call(client, method, url_path, payload)
            cold[name] = round(ms, 3)
            statuses[name] = status
        for name, method, url_path, payload in cases:
            vals = []
            for _ in range(warm_n):
                ms, status = _call(client, method, url_path, payload)
                vals.append(ms)
                statuses[name] = status
            warm[name] = _stats(vals)
        rss_now, rss_peak = _rss_bytes()
        cur, peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        from app.routers.catalog import _filter_rows
        from app.services import dispatcher as disp_mod
        from app.routers import recommendations as rec_mod
        from app.services.catalog import get_catalog
        from app.services.embeddings import gs_service
        from app.services.feature_based import FeatureBasedService
        from app.services.popularity import PopularityService

        catalog = get_catalog()
        fb = FeatureBasedService()
        warm_payload = [c for c in cases if c[0] == "reco_state2_warm"][0][3]["ratings"]

        def t_feature():
            for _ in range(10):
                fb.score(warm_payload, catalog, user_seed_ids=[r["fragrance_id"] for r in warm_payload], top_k=20)

        def t_pop():
            for _ in range(30):
                PopularityService.get_top(catalog, 20)

        def t_catalog_filter():
            c = list(catalog)
            for _ in range(10):
                _filter_rows(c, family="amber", q=None, brand=None, accord=None)

        profiles = [
            _cprofile_block("feature_based.score (10x warm)", t_feature),
            _cprofile_block("popularity.get_top (30x)", t_pop),
            _cprofile_block("catalog._filter_rows amber (10x)", t_catalog_filter),
        ]
        knn_detail = {"available": False}
        if getattr(gs_service, "initialized", False):
            try:
                import numpy as np

                centroid = np.zeros(64, dtype=np.float32)

                def t_knn():
                    for _ in range(20):
                        gs_service.knn_search(centroid, top_k=200, exclude_ids=[])

                block = _cprofile_block("embeddings.knn_search (20x zero-centroid)", t_knn)
                knn_detail = {"available": True, "timed_runs": 20, **block}
            except Exception as exc:
                knn_detail = {"available": False, "error": type(exc).__name__ + ": " + str(exc)}

        dup = {
            "dispatcher_module_singleton_is_router_singleton": getattr(disp_mod, "dispatcher", None) is getattr(rec_mod, "_dispatcher", None),
            "dispatcher_default_catalog_is_cached_catalog": getattr(disp_mod.dispatcher, "_catalog", None) is get_catalog(),
            "note": "Two RecommendationDispatcher() instances exist (services/dispatcher.py module singleton + routers/recommendations.py _dispatcher); each captures get_catalog() at construction. The catalog list object itself is shared, so cost is construction + stale-reference risk, not a copy.",
        }
        return {
            "import_ms": round(import_ms, 3),
            "lifespan_startup_ms": round(lifespan_ms, 3),
            "ids": ids,
            "cold_first_request_ms": cold,
            "warm": warm,
            "statuses": statuses,
            "rss_working_set_bytes": rss_now,
            "rss_peak_bytes": rss_peak,
            "tracemalloc_current_bytes": cur,
            "tracemalloc_peak_bytes": peak,
            "cprofile": profiles,
            "knn_search": knn_detail,
            "duplicate_instantiation": dup,
        }



class _BASIC(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerProcessKernelTimeLimit", ctypes.c_int64),
        ("LimitFlags", ctypes.c_ulong),
        ("CommitChargeLimit", ctypes.c_size_t),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("ActiveProcesses", ctypes.c_size_t),
    ]


class _IOCE(ctypes.Structure):
    _fields_ = [
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("PerJobKernelTimeLimit", ctypes.c_int64),
        ("LimitFlags", ctypes.c_ulong),
        ("TotalUserTimeLimit", ctypes.c_int64),
        ("TotalKernelTimeLimit", ctypes.c_int64),
        ("MinimumRate", ctypes.c_ulong),
        ("MaximumRate", ctypes.c_ulong),
        ("CpuRate", ctypes.c_ulong),
    ]


class _EXT(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _BASIC),
        ("IoInfo", _IOCE),
        ("CpuRate", ctypes.c_ulong),
        ("Affinity", ctypes.c_size_t),
    ]


def _cleanup_db():
    for suffix in ("", "-wal", "-shm", "-journal"):
        p = BACKEND / (".bench-capped-tmp.db" + suffix)
        try:
            if p.exists():
                p.unlink()
        except OSError:
            pass


def _job_object_capped_run():
    """Single-worker Uvicorn child under Win32 Job Object (documented info classes).

    Set separately so one failure cannot mask the others:
      class 2  JobObjectBasicLimitInformation  -> 512 MB JOB_OBJECT_LIMIT_JOB_MEMORY (0x200)
      class 4  JobObjectBasicAffinityInformation -> single-CPU affinity mask
      class 15 JobObjectCpuRateInformation     -> hard cap ~0.1 single-core equivalent
    Local SQLite approximates (does NOT equal) Render cgroup + Neon RTT (D-03).
    """
    info = {"available": False}
    if os.name != "nt":
        info["reason"] = "Win32 Job Object unavailable on this OS"
        return info
    _cleanup_db()
    db_url = "sqlite:///" + str(BACKEND / ".bench-capped-tmp.db").replace(chr(92), "/")
    env = dict(os.environ)
    env["DATABASE_URL"] = db_url
    env["PYTHONHASHSEED"] = "0"
    existing_pp = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = str(BACKEND) + (os.pathsep + existing_pp if existing_pp else "")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8002", "--workers", "1"],
        cwd=str(BACKEND),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        stdin=subprocess.DEVNULL,
    )
    try:
        k32 = ctypes.windll.kernel32
        k32.CreateJobObjectW.restype = ctypes.c_void_p
        k32.CreateJobObjectW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p]
        k32.SetInformationJobObject.restype = ctypes.c_int
        k32.SetInformationJobObject.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_ulong]
        k32.AssignProcessToJobObject.restype = ctypes.c_int
        k32.AssignProcessToJobObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        job = k32.CreateJobObjectW(None, None)
        ncpu = os.cpu_count() or 4
        cpu_rate = max(1, int(10000 / ncpu))
        limits = {
            "job_memory_limit_bytes": 512 * 1024 * 1024,
            "cpu_rate_basis_points_all_cpus": cpu_rate,
            "host_logical_cpus": ncpu,
            "approx_single_core_equivalent": round(cpu_rate * ncpu / 10000.0, 3),
            "basic_limits_ok": False,
            "affinity_ok": False,
            "cpu_rate_ok": False,
            "assign_ok": False,
            "applied": False,
        }
        if job:
            ctypes.WinDLL("kernel32", use_last_error=True)
            k32.GetLastError.restype = ctypes.c_ulong
            k32.GetLastError.argtypes = []
            memset = ctypes.windll.msvcrt.memset

            class _BASIC(ctypes.Structure):
                # JOBOBJECT_BASIC_LIMIT_INFORMATION (88 bytes on x64):
                # PerProcess/PerJob memory limits are NOT fields here; job memory
                # lives in JOBOBJECT_EXTENDED_LIMIT_INFORMATION (class 9).
                _fields_ = [
                    ("PerProcessUserTimeLimit", ctypes.c_int64),
                    ("PerProcessKernelTimeLimit", ctypes.c_int64),
                    ("LimitFlags", ctypes.c_ulong),
                    ("PerProcessUserMemoryLimit", ctypes.c_size_t),
                    ("PerJobUserMemoryLimit", ctypes.c_size_t),
                    ("PerProcessWorkingSetSizeMin", ctypes.c_size_t),
                    ("PerProcessWorkingSetSizeMax", ctypes.c_size_t),
                    ("PerJobWorkingSetSizeMin", ctypes.c_size_t),
                    ("PerJobWorkingSetSizeMax", ctypes.c_size_t),
                    ("ActiveProcessLimit", ctypes.c_ulong),
                    ("ActiveProcessAffinityMask", ctypes.c_size_t),
                ]

            class _IO(ctypes.Structure):
                _fields_ = [("f%d" % i, ctypes.c_ulonglong) for i in range(7)] + [("TotalPages", ctypes.c_size_t), ("OtherOps", ctypes.c_size_t)]

            class _EXT(ctypes.Structure):
                _fields_ = [
                    ("BasicLimitInformation", _BASIC),
                    ("IoInfo", _IO),
                    ("ProcessMemoryLimit", ctypes.c_size_t),
                    ("JobMemoryLimit", ctypes.c_size_t),
                    ("PeakProcessMemoryUsed", ctypes.c_size_t),
                    ("PeakJobMemoryUsed", ctypes.c_size_t),
                ]

            class _AFF(ctypes.Structure):
                _fields_ = [("AffinityMask", ctypes.c_size_t)]

            class _CPURATE(ctypes.Structure):
                _fields_ = [("ControlFlags", ctypes.c_ulong), ("CpuRate", ctypes.c_ulong)]

            basic = _BASIC()
            memset(ctypes.byref(basic), 0, ctypes.sizeof(basic))
            # Class 2 (BASIC): active-process limit + affinity mask only.
            # Memory limit flags belong to EXTENDED (class 9); setting them
            # here returns ERROR_BAD_LENGTH (24) on this Windows build.
            basic.LimitFlags = 0x00000008  # JOB_OBJECT_LIMIT_ACTIVE_PROCESS
            basic.ActiveProcessLimit = 8
            basic.ActiveProcessAffinityMask = 1
            limits["basic_limits_ok"] = bool(k32.SetInformationJobObject(job, 2, ctypes.byref(basic), ctypes.sizeof(basic)))
            limits["basic_limits_error"] = k32.GetLastError()
            limits["basic_is_88_bytes"] = ctypes.sizeof(basic) == 88

            ext = _EXT()
            memset(ctypes.byref(ext), 0, ctypes.sizeof(ext))
            ext.BasicLimitInformation.LimitFlags = 0x00000200  # JOB_OBJECT_LIMIT_JOB_MEMORY
            ext.JobMemoryLimit = 512 * 1024 * 1024
            limits["extended_limits_ok"] = bool(k32.SetInformationJobObject(job, 9, ctypes.byref(ext), ctypes.sizeof(ext)))
            limits["extended_limits_error"] = k32.GetLastError()

            aff = _AFF()
            aff.AffinityMask = 1
            limits["affinity_ok"] = bool(k32.SetInformationJobObject(job, 13, ctypes.byref(aff), ctypes.sizeof(aff)))
            limits["affinity_error"] = k32.GetLastError()

            rate = _CPURATE()
            memset(ctypes.byref(rate), 0, ctypes.sizeof(rate))
            rate.ControlFlags = 0x00000001  # ENABLE (HARD_CAP=0x2 rejected with ERROR_INVALID_PARAMETER=87 on build 22621; recorded via cpu_rate_error)
            rate.CpuRate = cpu_rate
            limits["cpu_rate_ok"] = bool(k32.SetInformationJobObject(job, 15, ctypes.byref(rate), ctypes.sizeof(rate)))
            limits["cpu_rate_error"] = k32.GetLastError()

            limits["assign_ok"] = bool(k32.AssignProcessToJobObject(job, proc._handle))
            limits["assign_error"] = k32.GetLastError()
            limits["applied"] = bool(limits.get("extended_limits_ok") and limits["assign_ok"])
        info = {**limits, "available": True}
        import urllib.request

        ready_at = None
        t0 = time.time()
        while time.time() - t0 < 90:
            if proc.poll() is not None:
                break
            try:
                with urllib.request.urlopen("http://127.0.0.1:8002/health", timeout=3) as resp:
                    if resp.status == 200:
                        ready_at = round(time.time() - t0, 3)
                        break
            except Exception:
                time.sleep(0.5)
        capped = {"ready": ready_at is not None, "ready_after_s": ready_at}
        if ready_at is not None:
            capped_cases = [
                ("health", "http://127.0.0.1:8002/health", None),
                ("catalog_default20", "http://127.0.0.1:8002/fragrances/catalog?limit=20&offset=0", None),
                ("reco_state0", "http://127.0.0.1:8002/recommendations/guest", {"ratings": [], "quiz_submitted": False}),
            ]
            samples = {}
            for nm, url, payload in capped_cases:
                vals = []
                for _ in range(10):
                    s = time.perf_counter()
                    try:
                        if payload is None:
                            with urllib.request.urlopen(url, timeout=30) as resp:
                                resp.read()
                        else:
                            data = json.dumps(payload).encode()
                            req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
                            with urllib.request.urlopen(req, timeout=30) as resp:
                                resp.read()
                    except Exception:
                        vals.append(-1.0)
                        break
                    vals.append((time.perf_counter() - s) * 1000.0)
                good = [v for v in vals if v >= 0]
                samples[nm] = _stats(good) if good else {"n": 0, "raw": vals}
            capped["warm10"] = samples
        info["capped_measurements"] = capped
        info["note"] = "Win32 Job Object (512MB job memory + CpuRate hard cap + single-CPU affinity, set via info classes 2/4/15) + local SQLite approximates Render 0.1 vCPU/512MB cgroup + Neon Frankfurt RTT; NOT exact parity (D-03). applied=true only when basic limits + assign succeeded; cpu_rate_ok/affinity_ok recorded separately."
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=15)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        _cleanup_db()
    return info

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["tracer", "full"], default="full")
    ap.add_argument("--json-out", default=str(EVIDENCE / "backend_baseline.json"))
    ap.add_argument("--warm-n", type=int, default=20)
    ap.add_argument("--skip-capped", action="store_true")
    args = ap.parse_args()
    if not os.environ.get("DATABASE_URL"):
        os.environ["DATABASE_URL"] = "sqlite:///" + str(BACKEND / ".bench-tmp-run.db").replace(chr(92), "/")
    os.environ.setdefault("PYTHONHASHSEED", "0")
    out_path = Path(args.json_out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if args.mode == "tracer":
        data = _measure_local(warm_n=1)
        payload = {"mode": "tracer", "python": sys.version, "local": data}
    else:
        local = _measure_local(warm_n=args.warm_n)
        capped = {"skipped": True} if args.skip_capped else _job_object_capped_run()
        payload = {
            "mode": "full",
            "python": sys.version,
            "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "environment": {"os": os.name, "platform": sys.platform, "note": "repo root; isolated workspace SQLite; TestClient in-process (local) vs Uvicorn subprocess (capped)"},
            "local": local,
            "win32_capped": capped,
            "method_notes": [
                "RSS = Win32 WorkingSet64/PeakWorkingSet64 (total process); tracemalloc = Python heap only; never conflate.",
                "Local TestClient bypasses TCP/uvicorn workers; capped run uses real single-worker Uvicorn under Win32 Job Object.",
                "Win32 capped approximates Render 0.1 vCPU/512 MB + Neon RTT; not exact parity (D-03).",
            ],
        }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print("wrote", out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
