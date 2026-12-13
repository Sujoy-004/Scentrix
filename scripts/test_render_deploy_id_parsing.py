# Focused local validation for the Render Deploy Hook response parsing
# in .github/workflows/ci-cd.yml (deploy-backend job, HTTP 200 branch).
#
# Render's Deploy Hook returns {"deploy":{"id":"dep-..."}} (nested), while
# older/flat shapes return {"id":"dep-..."}. The workflow must accept both,
# prefer the nested id, and fail closed (empty) on malformed/missing ids.
# This script extracts the exact python3 -c expression from the workflow
# and runs it against fixture payloads, so the test cannot drift from CI.
#
# Run from repo root:  python scripts/test_render_deploy_id_parsing.py
# Exits 0 only if every case passes.

import json
import pathlib
import re
import subprocess
import sys
import tempfile


WORKFLOW = pathlib.Path(__file__).resolve().parent.parent / ".github" / "workflows" / "ci-cd.yml"


def extract_expression() -> str:
    text = WORKFLOW.read_text(encoding="utf-8")
    m = re.search(r"deploy_id=\"\$\(python3 -c '(.*?)' 2>/dev/null", text)
    if not m:
        raise SystemExit("FAIL: could not find deploy_id python expression in ci-cd.yml")
    return m.group(1)


def run_expression(expr: str, payload: object) -> str:
    with tempfile.TemporaryDirectory() as tmp:
        trigger = pathlib.Path(tmp) / "render-trigger.json"
        trigger.write_text(json.dumps(payload), encoding="utf-8")
        local_expr = expr.replace("/tmp/render-trigger.json", trigger.as_posix())
        proc = subprocess.run(
            [sys.executable, "-c", local_expr],
            capture_output=True, text=True, timeout=30,
        )
        if proc.returncode != 0:
            return ""
        return proc.stdout.strip()


CASES = [
    ("nested deploy.id (actual Render shape)", {"deploy": {"id": "dep-dcfeev2vcj2c73cut93g"}}, "dep-dcfeev2vcj2c73cut93g"),
    ("flat top-level id (compat)", {"id": "dep-flat123"}, "dep-flat123"),
    ("nested preferred over flat", {"deploy": {"id": "dep-nested"}, "id": "dep-flat"}, "dep-nested"),
    ("empty nested falls back to flat", {"deploy": {"id": ""}, "id": "dep-flat"}, "dep-flat"),
    ("missing id fails closed", {"deploy": {}}, ""),
    ("empty object fails closed", {}, ""),
    ("deploy is not an object", {"deploy": "dep-nope", "id": "dep-flat"}, "dep-flat"),
    ("non-string id fails closed", {"deploy": {"id": 12345}}, ""),
    ("null id fails closed", {"deploy": {"id": None}}, ""),
]


def main() -> int:
    expr = extract_expression()
    print(f"workflow expression: {expr}")
    failures = 0
    for name, payload, expected in CASES:
        got = run_expression(expr, payload)
        ok = got == expected
        print(f"{'PASS' if ok else 'FAIL'}: {name}: got={got!r} expected={expected!r}")
        failures += 0 if ok else 1
    with tempfile.TemporaryDirectory() as tmp:
        bad = pathlib.Path(tmp) / "render-trigger.json"
        bad.write_text("{not json", encoding="utf-8")
        local_expr = expr.replace("/tmp/render-trigger.json", bad.as_posix())
        proc = subprocess.run([sys.executable, "-c", local_expr], capture_output=True, text=True, timeout=30)
        ok = proc.returncode != 0 or proc.stdout.strip() == ""
        print(f"{'PASS' if ok else 'FAIL'}: malformed JSON fails closed")
        failures += 0 if ok else 1
    print(f"\n{len(CASES) + 1 - failures}/{len(CASES) + 1} cases passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
