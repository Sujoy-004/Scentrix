#!/usr/bin/env bash
# Regression tests for the Layer 1 classifier (.github/scripts/classify-changes.sh)
# and the diff-base logic in .github/workflows/ci-cd.yml `changes` job.
#
# Run from the repo root:
#   bash .github/scripts/test-classify-changes.sh
#
# Exit code 0 iff every case passes. Cases cover: diverging PR merge base,
# renames in both directions + same-layer, deletions, missing merge base /
# history (fail closed), unknown paths, docs-only, and push-to-main.
set -uo pipefail

REPO_ROOT="${REPO_ROOT:-$(pwd)}"
CLASSIFIER="${REPO_ROOT}/.github/scripts/classify-changes.sh"
WORKFLOW="${REPO_ROOT}/.github/workflows/ci-cd.yml"

[ -f "$CLASSIFIER" ] || { echo "FAIL: classifier not found at $CLASSIFIER" >&2; exit 1; }
[ -f "$WORKFLOW" ] || { echo "FAIL: workflow not found at $WORKFLOW" >&2; exit 1; }

PASS=0; FAIL=0
declare -a FAILURES=()

pass() { PASS=$((PASS+1)); echo "PASS: $1"; }
fail() { FAIL=$((FAIL+1)); FAILURES+=("$1"); echo "FAIL: $1"; }

# run_classifier <event> <list-content> ; echoes "backend=<b> frontend=<f>"
run_classifier() {
  local event="$1" content="$2" tmp
  tmp="$(mktemp)"
  printf '%s' "$content" > "$tmp"
  EVENT_NAME="$event" bash "$CLASSIFIER" "$tmp" 2>/dev/null
  local rc=$?
  rm -f "$tmp"
  return $rc
}

expect() {
  # expect <name> <event> <list-content> <expected-backend> <expected-frontend>
  local name="$1" event="$2" content="$3" eb="$4" ef="$5" out b f
  out="$(run_classifier "$event" "$content")"
  b="$(printf '%s\n' "$out" | sed -n 's/^backend=//p' | head -1)"
  f="$(printf '%s\n' "$out" | sed -n 's/^frontend=//p' | head -1)"
  if [ "$b" = "$eb" ] && [ "$f" = "$ef" ]; then
    pass "$name (backend=$b frontend=$f)"
  else
    fail "$name: expected backend=$eb frontend=$ef, got backend=$b frontend=$f"
  fi
}

TAB="$(printf '\t')"

echo "=== Classifier unit cases ==="

# --- Renames via --no-renames status lines (D old + A new) ---
expect "backend->frontend rename (D+A)" "pull_request" \
  "D${TAB}backend/app/x.py
A${TAB}frontend/x.py" "true" "true"

expect "frontend->backend rename (D+A)" "pull_request" \
  "D${TAB}frontend/app/page.tsx
A${TAB}backend/page.py" "true" "true"

expect "same-layer backend rename" "pull_request" \
  "D${TAB}backend/app/x.py
A${TAB}backend/app/y.py" "true" "false"

expect "same-layer frontend rename" "pull_request" \
  "D${TAB}frontend/app/a.tsx
A${TAB}frontend/app/b.tsx" "false" "true"

# --- Renames reported directly as R100 lines (defense in depth) ---
expect "R100 backend->frontend (both paths)" "pull_request" \
  "R100${TAB}backend/app/x.py${TAB}frontend/x.py" "true" "true"

expect "R100 frontend->backend (both paths)" "pull_request" \
  "R100${TAB}frontend/app/a.tsx${TAB}backend/a.py" "true" "true"

expect "R100 same-layer backend" "pull_request" \
  "R100${TAB}backend/app/x.py${TAB}backend/app/y.py" "true" "false"

# --- Deletions ---
expect "deleted backend file" "pull_request" \
  "D${TAB}backend/app/old.py" "true" "false"

expect "deleted frontend file" "pull_request" \
  "D${TAB}frontend/app/old.tsx" "false" "true"

# --- Plain modifies / adds ---
expect "backend modify" "pull_request" \
  "M${TAB}backend/app/main.py" "true" "false"

expect "frontend modify (visual spec)" "pull_request" \
  "M${TAB}frontend/tests/visual-regression.spec.ts" "false" "true"

# --- Docs only ---
expect "docs-only" "pull_request" \
  "M${TAB}docs/testing.md
M${TAB}README.md" "false" "false"

# --- Unknown paths fail closed ---
expect "unknown path" "pull_request" \
  "A${TAB}new-area/file.txt" "true" "true"

expect "sentinel unknown (fail-closed marker)" "pull_request" \
  "__layer1_unknown_path__" "true" "true"

# --- Malformed input fails closed ---
expect "malformed R line (missing new path)" "pull_request" \
  "R100${TAB}backend/app/x.py" "true" "true"

expect "unknown status letter" "pull_request" \
  "Z${TAB}backend/app/x.py" "true" "true"

# --- Push to main forces both ---
expect "push with docs-only diff" "push" \
  "M${TAB}docs/testing.md" "true" "true"

expect "push with empty diff" "push" \
  "" "true" "true"

expect "push with backend-only diff" "push" \
  "M${TAB}backend/app/main.py" "true" "true"

echo
echo "=== Workflow diff-base cases (throwaway git repo) ==="

TMPREPO="$(mktemp -d)"
cleanup() { rm -rf "$TMPREPO"; }
trap cleanup EXIT

git -C "$TMPREPO" init -q -b main
git -C "$TMPREPO" config user.email "test@example.invalid"
git -C "$TMPREPO" config user.name "Layer1 Test"
mkdir -p "$TMPREPO/backend/app" "$TMPREPO/frontend/app" "$TMPREPO/docs"
printf 'x\n' > "$TMPREPO/backend/app/main.py"
printf 'x\n' > "$TMPREPO/frontend/app/page.tsx"
printf 'x\n' > "$TMPREPO/docs/testing.md"
git -C "$TMPREPO" add -A
git -C "$TMPREPO" commit -qm "base"

# Diverging PR branch: base advances on main after branching.
git -C "$TMPREPO" checkout -qb feature
printf 'y\n' >> "$TMPREPO/backend/app/main.py"
git -C "$TMPREPO" commit -qam "backend change on feature"
FEATURE_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"
git -C "$TMPREPO" checkout -q main
printf 'z\n' >> "$TMPREPO/frontend/app/page.tsx"
git -C "$TMPREPO" commit -qam "frontend change on main (diverged)"
MAIN_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"

MERGE_BASE_EXPECTED="$(git -C "$TMPREPO" rev-parse "$(git -C "$TMPREPO" merge-base "$MAIN_HEAD" "$FEATURE_HEAD")")"

# Extract the classifier invocation inputs via the same git command the
# workflow uses, then classify.
diff_list() {
  # diff_list <base-sha> <head-sha>
  git -C "$TMPREPO" diff --no-renames --name-status "$1" "$2"
}

# Case: diverging PR — only the feature-side backend change counts.
OUT="$(diff_list "$MERGE_BASE_EXPECTED" "$FEATURE_HEAD")"
printf '%s\n' "$OUT" > "$TMPREPO/list.txt"
B="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^backend=//p')"
F="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^frontend=//p')"
if [ "$B" = "true" ] && [ "$F" = "false" ]; then
  pass "diverging PR: merge-base diff classifies backend-only (main-side frontend change excluded)"
else
  fail "diverging PR: expected backend=true frontend=false, got backend=$B frontend=$F"
fi

# Case: real rename in git (backend -> frontend) on a branch off merge base.
git -C "$TMPREPO" checkout -qb rename-branch "$MERGE_BASE_EXPECTED"
git -C "$TMPREPO" mv backend/app/main.py frontend/app/moved.py
git -C "$TMPREPO" commit -qm "rename backend->frontend"
RENAME_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"
OUT="$(diff_list "$MERGE_BASE_EXPECTED" "$RENAME_HEAD")"
printf '%s\n' "$OUT" > "$TMPREPO/list.txt"
B="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^backend=//p')"
F="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^frontend=//p')"
if [ "$B" = "true" ] && [ "$F" = "true" ]; then
  pass "git backend->frontend rename (no-renames D+A) triggers both layers"
else
  fail "git backend->frontend rename: expected both true, got backend=$B frontend=$F"
fi

# Case: deleted files on a branch.
git -C "$TMPREPO" checkout -qb delete-branch "$MERGE_BASE_EXPECTED"
git -C "$TMPREPO" rm -q backend/app/main.py frontend/app/page.tsx
git -C "$TMPREPO" commit -qm "delete both"
DELETE_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"
OUT="$(diff_list "$MERGE_BASE_EXPECTED" "$DELETE_HEAD")"
printf '%s\n' "$OUT" > "$TMPREPO/list.txt"
B="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^backend=//p')"
F="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^frontend=//p')"
if [ "$B" = "true" ] && [ "$F" = "true" ]; then
  pass "deleted backend+frontend files trigger both layers"
else
  fail "deleted files: expected both true, got backend=$B frontend=$F"
fi

# Case: missing merge base / unrelated histories => workflow must fail closed.
# Verify the git commands the workflow relies on behave as expected, and
# that the classifier treats the fail-closed sentinel as both-layers.
git -C "$TMPREPO" checkout -q --orphan orphan-branch
git -C "$TMPREPO" rm -q -rf . >/dev/null 2>&1 || true
printf 'orphan\n' > "$TMPREPO/orphan.txt"
git -C "$TMPREPO" add -A
git -C "$TMPREPO" commit -qm "orphan root"
ORPHAN_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"
if git -C "$TMPREPO" merge-base "$MAIN_HEAD" "$ORPHAN_HEAD" >/dev/null 2>&1; then
  fail "unrelated histories unexpectedly produced a merge base"
else
  pass "unrelated histories: git merge-base fails (workflow fail-closed path taken)"
fi
printf '__layer1_unknown_path__\n' > "$TMPREPO/list.txt"
B="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^backend=//p')"
F="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" | sed -n 's/^frontend=//p')"
if [ "$B" = "true" ] && [ "$F" = "true" ]; then
  pass "missing merge-base sentinel classifies both layers (fail closed)"
else
  fail "missing merge-base sentinel: expected both true, got backend=$B frontend=$F"
fi

# Missing commit check mirrors `git cat-file -e` used by the workflow.
if git -C "$TMPREPO" cat-file -e "0000000000000000000000000000000000000000^{commit}" 2>/dev/null; then
  fail "all-zero SHA unexpectedly resolves as a commit"
else
  pass "missing base SHA: git cat-file -e fails (workflow fail-closed path taken)"
fi

echo
echo "=== Static workflow checks ==="
if grep -q 'HEAD~1' "$WORKFLOW"; then
  fail "workflow still references HEAD~1 fallback"
else
  pass "workflow has no HEAD~1 fallback"
fi
if grep -q 'git merge-base' "$WORKFLOW"; then
  pass "workflow computes git merge-base for PRs"
else
  fail "workflow does not compute git merge-base"
fi
if grep -q -- '--no-renames --name-status' "$WORKFLOW"; then
  pass "workflow uses --no-renames --name-status (renames = D + A)"
else
  fail "workflow does not use --no-renames --name-status"
fi
if grep -q '__layer1_unknown_path__' "$WORKFLOW"; then
  pass "workflow emits fail-closed sentinel on git errors"
else
  fail "workflow lacks fail-closed sentinel"
fi

echo
echo "RESULT: $PASS passed, $FAIL failed"
if [ "$FAIL" -gt 0 ]; then
  printf 'Failures:\n'
  printf '  - %s\n' "${FAILURES[@]}"
  exit 1
fi
exit 0
