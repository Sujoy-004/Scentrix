# Focused local regression tests for the CORS preflight header check
# in .github/workflows/ci-cd.yml (smoke job, "CORS preflight from Workers origin").
#
# HTTP response headers from `curl -D -` use CRLF (\r\n) line endings.
# The workflow must normalize CRLF/LF line endings, parse the header name
# case-insensitively, and compare the Access-Control-Allow-Origin value
# against FRONTEND_URL using exact string equality (no regex dot wildcards).
# This script extracts the exact python3 -c expression from ci-cd.yml
# so the test cannot drift from CI.
#
# Run from repo root:  python scripts/test_cors_preflight_parsing.py
# Exits 0 only if every case passes.

import os
import pathlib
import re
import subprocess
import sys

WORKFLOW = pathlib.Path(__file__).resolve().parent.parent / ".github" / "workflows" / "ci-cd.yml"
FRONTEND_URL = "https://scentrix.iamsujoy004.workers.dev"


def extract_expression() -> str:
    text = WORKFLOW.read_text(encoding="utf-8")
    m = re.search(
        r"printf '%s\\n' \"\$out\" \| python3 -c '(.*?)' \|\|",
        text,
    )
    if not m:
        raise SystemExit("FAIL: could not find CORS python3 expression in ci-cd.yml")
    return m.group(1)


def run_expression(expr: str, raw_headers: str, frontend_url: str = FRONTEND_URL) -> bool:
    env = os.environ.copy()
    env["FRONTEND_URL"] = frontend_url
    proc = subprocess.run(
        [sys.executable, "-c", expr],
        input=raw_headers.encode("utf-8"),
        capture_output=True,
        check=False,
        env=env,
        timeout=30,
    )
    return proc.returncode == 0


def build_headers(allow_origin_lines: list[str], sep: str) -> str:
    lines = [
        "HTTP/2 200 ",
        "date: Mon, 14 Dec 2026 06:17:00 GMT",
        "content-type: text/plain; charset=utf-8",
        "access-control-allow-credentials: true",
        "access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY",
        *allow_origin_lines,
        "access-control-max-age: 600",
        "vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers",
        "",
    ]
    return sep.join(lines)


CASES: list[tuple[str, str, bool]] = [
    (
        "LF headers with exact expected origin",
        build_headers([f"access-control-allow-origin: {FRONTEND_URL}"], "\n"),
        True,
    ),
    (
        "CRLF headers with exact expected origin (actual curl HTTP/2 output)",
        build_headers([f"access-control-allow-origin: {FRONTEND_URL}"], "\r\n"),
        True,
    ),
    (
        "CRLF headers with mixed-case header name and OWS",
        build_headers([f"Access-Control-Allow-Origin:   {FRONTEND_URL}  "], "\r\n"),
        True,
    ),
    (
        "LF headers with mismatched origin",
        build_headers(["access-control-allow-origin: https://evil.example.com"], "\n"),
        False,
    ),
    (
        "CRLF headers with mismatched origin",
        build_headers(["access-control-allow-origin: https://evil.example.com"], "\r\n"),
        False,
    ),
    (
        "CRLF headers with dot-spoof origin (dots must not act as regex wildcards)",
        build_headers(["access-control-allow-origin: https://scentrixXiamsujoy004XworkersXdev"], "\r\n"),
        False,
    ),
    (
        "CRLF headers with trailing-slash or suffix mismatch",
        build_headers([f"access-control-allow-origin: {FRONTEND_URL}/"], "\r\n"),
        False,
    ),
    (
        "CRLF headers with wildcard *",
        build_headers(["access-control-allow-origin: *"], "\r\n"),
        False,
    ),
    (
        "CRLF headers missing Access-Control-Allow-Origin",
        build_headers([], "\r\n"),
        False,
    ),
    (
        "CRLF headers with duplicate Access-Control-Allow-Origin headers",
        build_headers(
            [
                f"access-control-allow-origin: {FRONTEND_URL}",
                "access-control-allow-origin: https://evil.example.com",
            ],
            "\r\n",
        ),
        False,
    ),
]


def main() -> int:
    expr = extract_expression()
    print(f"workflow expression: {expr}")
    failures = 0
    for name, raw_headers, expected in CASES:
        got = run_expression(expr, raw_headers)
        ok = got == expected
        print(f"{'PASS' if ok else 'FAIL'}: {name}: got={got} expected={expected}")
        failures += 0 if ok else 1
    print(f"\n{len(CASES) - failures}/{len(CASES)} cases passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
