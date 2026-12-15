"""Isolated C3/C4 microbenchmark (Phase 4 Stage B evidence addendum, Q4).

Reproducible replacement for the Stage B temp microbench scripts, which were
not retained. Measures, in-process, on the current code:
  - routers.catalog._filter_rows on the canonical hydrated catalog
  - PopularityService.get_top on the canonical catalog
with median-of-N timing. To reproduce the BEFORE numbers, run this script at
the pre-Stage-B commit (8864370^) in a clean checkout; do not overwrite any
historical evidence JSON. Output is printed JSON to stdout; redirect to a
new evidence file if recording a run.

Env (match Stage A/B conditions):
  PYTHONHASHSEED=0
  DATABASE_URL=sqlite:///<repo>/backend/.parity-tmp-run.db
  PYTHONPATH=backend (when run from repo root)
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", "backend"))

from app.routers.catalog import _filter_rows  # noqa: E402
from app.services.catalog import get_catalog  # noqa: E402
from app.services.popularity import PopularityService  # noqa: E402


def _median_ms(fn, n: int) -> float:
    fn()  # warm-up (also primes the C4 cache on first call)
    samples = []
    for _ in range(n):
        t0 = time.perf_counter()
        fn()
        samples.append((time.perf_counter() - t0) * 1000.0)
    return round(statistics.median(samples), 3)


def main() -> int:
    catalog = get_catalog()
    cases = {
        "filter_family_amber": {
            "q": None, "brand": None, "family": "amber", "accord": None,
        },
        "filter_q_oud": {
            "q": "oud", "brand": None, "family": None, "accord": None,
        },
        "filter_brand_byredo_q_vanilla": {
            "q": "vanilla", "brand": "byredo", "family": None, "accord": None,
        },
        "filter_no_filters": {
            "q": None, "brand": None, "family": None, "accord": None,
        },
    }
    out = {"catalog_rows": len(catalog), "hashseed": os.environ.get("PYTHONHASHSEED")}
    for name, kwargs in cases.items():
        out[name + "_median_ms"] = _median_ms(
            lambda kw=kwargs: _filter_rows(catalog, **kw), 80
        )
    out["popularity_get_top12_median_ms"] = _median_ms(
        lambda: PopularityService.get_top(catalog, 12), 80
    )
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
