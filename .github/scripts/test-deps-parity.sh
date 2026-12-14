#!/usr/bin/env bash
# Regression tests for .github/scripts/check-deps-parity.sh (D-10, D-11).
#
# Run from the repo root (Git Bash on Windows or bash on Linux):
#   bash .github/scripts/test-deps-parity.sh
#
# Exit code 0 iff every fixture scenario passes (plus live repo deps-only parity
# and non-failing observation of the pre-Task-6 visual-snapshots.yml pin drift).
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
REPO_ROOT="${REPO_ROOT:-$DEFAULT_REPO_ROOT}"
CHECK_SCRIPT="${REPO_ROOT}/.github/scripts/check-deps-parity.sh"

[ -f "$CHECK_SCRIPT" ] || { echo "FAIL: check-deps-parity.sh not found at $CHECK_SCRIPT" >&2; exit 1; }

TMP_ROOT="$(mktemp -d)"
trap 'rm -rf "$TMP_ROOT"' EXIT

PASS=0
FAIL=0
declare -a FAILURES=()

pass() {
  PASS=$((PASS + 1))
  echo "PASS: $1"
}

fail() {
  FAIL=$((FAIL + 1))
  FAILURES+=("$1")
  echo "FAIL: $1"
}

make_fixture() {
  local name="$1"
  local dir="$TMP_ROOT/$name"
  mkdir -p "$dir"
  printf '%s' "$dir"
}

write_matching_pins() {
  local dir="$1"
  cat > "$dir/render.yaml" <<'EOF'
services:
  - type: web
    envVars:
      - key: PYTHON_VERSION
        value: "3.11.18"
EOF
  cat > "$dir/ci-cd.yml" <<'EOF'
jobs:
  backend:
    steps:
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11.18"
  e2e:
    steps:
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11.18"
EOF
  cat > "$dir/visual-snapshots.yml" <<'EOF'
jobs:
  generate:
    steps:
      - uses: actions/setup-python@v5
        with:
          # python-version: "3.10" (commented line must be ignored)
          python-version: "3.11.18"
EOF
}

run_check() {
  local dir="$1"
  shift || true
  bash "$CHECK_SCRIPT" \
    --pyproject "$dir/pyproject.toml" \
    --requirements "$dir/requirements.txt" \
    --render-yaml "$dir/render.yaml" \
    --workflow "$dir/ci-cd.yml" \
    --workflow "$dir/visual-snapshots.yml" \
    "$@" 2>&1
}

expect_pass() {
  local label="$1"
  local dir="$2"
  shift 2 || true
  local out rc
  out="$(run_check "$dir" "$@")"
  rc=$?
  if [ "$rc" -eq 0 ]; then
    pass "$label"
  else
    fail "$label (expected exit 0, got $rc): $out"
  fi
}

expect_fail_containing() {
  local label="$1"
  local dir="$2"
  shift 2
  local out rc missing=()
  out="$(run_check "$dir")"
  rc=$?
  if [ "$rc" -eq 0 ]; then
    fail "$label (expected non-zero exit, got 0): $out"
    return
  fi
  for needle in "$@"; do
    if ! printf '%s\n' "$out" | grep -Fq "$needle"; then
      missing+=("$needle")
    fi
  done
  if [ "${#missing[@]}" -eq 0 ]; then
    pass "$label"
  else
    fail "$label (output missing ${missing[*]}): $out"
  fi
}

echo "=== Dependency parity + Python pin fixture tests ==="

# 1. Identical runtime deps + matching pins -> PASS
d="$(make_fixture 01-identical)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "fastapi>=0.104.1",
    "uvicorn[standard]>=0.24.0",
    "numpy>=1.26.4,<2",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
# Serving runtime requirements
fastapi>=0.104.1
uvicorn[standard]>=0.24.0  # inline comment
numpy>=1.26.4,<2
EOF
expect_pass "identical runtime deps + matching pins" "$d"

# 2. Current repo pyproject.toml vs requirements.txt (with matching fixture pins) -> PASS
d="$(make_fixture 02-repo-baseline-deps)"
write_matching_pins "$d"
cp "$REPO_ROOT/backend/pyproject.toml" "$d/pyproject.toml"
cp "$REPO_ROOT/backend/requirements.txt" "$d/requirements.txt"
expect_pass "current repo 12 runtime deps match (with matching fixture pins)" "$d"

# 2b. Direct --deps-only against live repo files -> PASS
out_live_deps="$(bash "$CHECK_SCRIPT" --deps-only 2>&1)"
rc_live_deps=$?
if [ "$rc_live_deps" -eq 0 ]; then
  pass "live repo --deps-only parity passes"
else
  fail "live repo --deps-only parity failed (rc=$rc_live_deps): $out_live_deps"
fi

# 3. Dep added only to pyproject.toml -> FAIL naming package
d="$(make_fixture 03-only-pyproject)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "fastapi>=0.104.1",
    "httpx2>=2.0,<3",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
fastapi>=0.104.1
EOF
expect_fail_containing "dep added only to pyproject.toml fails naming package" "$d" "httpx2" "requirements.txt"

# 4. Dep added only to requirements.txt -> FAIL naming package
d="$(make_fixture 04-only-requirements)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "fastapi>=0.104.1",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
fastapi>=0.104.1
redis>=5.0.0
EOF
expect_fail_containing "dep added only to requirements.txt fails naming package" "$d" "redis" "pyproject.toml"

# 5. Dev-only / ml-only extra added to [project.optional-dependencies] -> PASS
d="$(make_fixture 05-optional-deps-excluded)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "fastapi>=0.104.1",
]

[project.optional-dependencies]
dev = ["pytest>=7.4.3", "ruff>=0.1.8"]
ml = ["torch>=2.0", "pandas>=2.0"]
EOF
cat > "$d/requirements.txt" <<'EOF'
fastapi>=0.104.1
EOF
expect_pass "dev/ml optional-dependencies excluded from parity" "$d"

# 6. Extras mismatch: uvicorn[standard]>=0.24.0 vs uvicorn>=0.24.0 -> FAIL naming both sides
d="$(make_fixture 06-extras-mismatch-uvicorn)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "uvicorn[standard]>=0.24.0",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
uvicorn>=0.24.0
EOF
expect_fail_containing "extras mismatch uvicorn[standard] vs uvicorn fails naming both sides" "$d" \
  "uvicorn[standard]" "uvicorn"

# 6b. Extras mismatch: pydantic[email]>=2.0 vs pydantic>=2.0 -> FAIL naming both sides
d="$(make_fixture 06b-extras-mismatch-pydantic)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "pydantic[email]>=2.0",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
pydantic>=2.0
EOF
expect_fail_containing "extras mismatch pydantic[email] vs pydantic fails naming both sides" "$d" \
  "pydantic[email]" "pydantic"

# 7. Extras match: uvicorn[standard]>=0.24.0 vs uvicorn[standard]>=0.24.0 -> PASS
d="$(make_fixture 07-extras-match)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "uvicorn[standard]>=0.24.0",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
uvicorn[standard]>=0.24.0
EOF
expect_pass "extras match uvicorn[standard] passes" "$d"

# 8. python-jose[cryptography]>=3.3.0 present only in pyproject -> FAIL naming python-jose / python-jose[cryptography]
d="$(make_fixture 08-python-jose-missing)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "fastapi>=0.104.1",
    "python-jose[cryptography]>=3.3.0",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
fastapi>=0.104.1
EOF
expect_fail_containing "python-jose[cryptography] only in pyproject fails naming it" "$d" \
  "python-jose" "python-jose[cryptography]"

# 9. Specifier mismatch: fastapi>=0.104.1 vs fastapi==0.104.1 -> FAIL naming fastapi
d="$(make_fixture 09-specifier-mismatch)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "fastapi>=0.104.1",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
fastapi==0.104.1
EOF
expect_fail_containing "specifier mismatch fastapi>=0.104.1 vs fastapi==0.104.1 fails naming fastapi" "$d" \
  "fastapi" ">=0.104.1" "==0.104.1"

# 10. PEP 503 name normalization + specifier whitespace normalization -> PASS
d="$(make_fixture 10-pep503-and-ws)"
write_matching_pins "$d"
cat > "$d/pyproject.toml" <<'EOF'
[project]
name = "test-backend"
version = "0.0.1"
dependencies = [
    "Python_Multipart >= 0.0.6",
    "numpy>=1.26.4, <2",
]
EOF
cat > "$d/requirements.txt" <<'EOF'
python-multipart>=0.0.6
numpy>=1.26.4,<2
EOF
expect_pass "PEP 503 name normalization and specifier whitespace normalization pass" "$d"

# 11. Env var override path mode -> PASS
d="$(make_fixture 11-env-overrides)"
write_matching_pins "$d"
cp "$REPO_ROOT/backend/pyproject.toml" "$d/pyproject.toml"
cp "$REPO_ROOT/backend/requirements.txt" "$d/requirements.txt"
out_env="$(
  PYPROJECT_PATH="$d/pyproject.toml" \
  REQ_PATH="$d/requirements.txt" \
  RENDER_YAML_PATH="$d/render.yaml" \
  WORKFLOW_PATHS="$d/ci-cd.yml $d/visual-snapshots.yml" \
  bash "$CHECK_SCRIPT" 2>&1
)"
rc_env=$?
if [ "$rc_env" -eq 0 ]; then
  pass "environment variable overrides work"
else
  fail "environment variable overrides failed (rc=$rc_env): $out_env"
fi

# 12. Pin drift fixture: workflow python-version: "3.11" vs render.yaml "3.11.18" -> FAIL naming file, 3.11, and 3.11.18
d="$(make_fixture 12-pin-drift)"
write_matching_pins "$d"
cp "$REPO_ROOT/backend/pyproject.toml" "$d/pyproject.toml"
cp "$REPO_ROOT/backend/requirements.txt" "$d/requirements.txt"
cat > "$d/visual-snapshots.yml" <<'EOF'
jobs:
  generate:
    steps:
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
EOF
expect_fail_containing "pin drift fixture fails naming drifted file, 3.11, and 3.11.18" "$d" \
  "visual-snapshots.yml" "3.11" "3.11.18"

echo ""
echo "=== Live unmodified repo check (informational pre-Task-6) ==="
out_repo="$(bash "$CHECK_SCRIPT" 2>&1)"
rc_repo=$?
if [ "$rc_repo" -eq 0 ]; then
  echo "INFO: live repo full check (deps + pins) passed (rc=0)"
  echo "$out_repo"
elif [ "$(printf '%s\n' "$out_repo" | grep -c '^FAIL:')" -eq 1 ] && \
     printf '%s\n' "$out_repo" | grep -Fq "OK: dependency parity verified" && \
     printf '%s\n' "$out_repo" | grep -Fq "visual-snapshots.yml" && \
     printf '%s\n' "$out_repo" | grep -Fq "found '3.11', expected '3.11.18'"; then
  echo "INFO: live repo deps parity PASSED; expected pre-Task-6 pin drift reported on visual-snapshots.yml ('3.11' vs '3.11.18'):"
  echo "$out_repo"
else
  fail "live repo check failed unexpectedly (rc=$rc_repo): $out_repo"
fi

echo ""
echo "=== Summary: $PASS passed, $FAIL failed ==="
if [ "$FAIL" -ne 0 ]; then
  printf 'Failed cases:\n'
  printf '  - %s\n' "${FAILURES[@]}"
  exit 1
fi
exit 0
