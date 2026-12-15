#!/usr/bin/env bash
# Regression tests for the Layer 1 classifier (.github/scripts/classify-changes.sh)
# and the diff-base logic in .github/workflows/ci-cd.yml `changes` job.
#
# Run from the repo root:
#   bash .github/scripts/test-classify-changes.sh
#
# Exit code 0 iff every case passes. Covers the full D-05 matrix (PR + push),
# Dockerfile/.dockerignore three-operation rows (D/M/A), renames, deletions,
# empty diff, missing merge base / history (fail closed with blocked_unknown),
# unknown/malformed lines naming offending paths, and static workflow checks.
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

# run_classifier <event> <list-content> ; captures stdout+stderr.
run_classifier() {
  local event="$1" content="$2" tmp rc
  tmp="$(mktemp)"
  printf '%s' "$content" > "$tmp"
  EVENT_NAME="$event" bash "$CLASSIFIER" "$tmp" 2>&1
  rc=$?
  rm -f "$tmp"
  return $rc
}

parse_field() {
  local out="$1" key="$2"
  printf '%s\n' "$out" | sed -n "s/^${key}=//p" | head -1
}

assert_five_outputs() {
  # assert_five_outputs <name> <out> <ebv> <efv> <ebd> <efd> <ebu> [substr...]
  local name="$1" out="$2" ebv="$3" efv="$4" ebd="$5" efd="$6" ebu="$7"
  shift 7
  local bv fv bd fd bu missing_substr=""
  bv="$(parse_field "$out" "backend_validate")"
  fv="$(parse_field "$out" "frontend_validate")"
  bd="$(parse_field "$out" "backend_deploy")"
  fd="$(parse_field "$out" "frontend_deploy")"
  bu="$(parse_field "$out" "blocked_unknown")"

  if [ "$bv" != "$ebv" ] || [ "$fv" != "$efv" ] || \
     [ "$bd" != "$ebd" ] || [ "$fd" != "$efd" ] || \
     [ "$bu" != "$ebu" ]; then
    fail "$name: expected bv=$ebv fv=$efv bd=$ebd fd=$efd bu=$ebu, got bv=$bv fv=$fv bd=$bd fd=$fd bu=$bu"
    return
  fi

  local sub
  for sub in "$@"; do
    if ! printf '%s\n' "$out" | grep -qF -- "$sub"; then
      missing_substr+="$sub "
    fi
  done
  if [ -n "$missing_substr" ]; then
    fail "$name: offending output missing expected substring(s): ${missing_substr}(got: $out)"
    return
  fi

  pass "$name (bv=$bv fv=$fv bd=$bd fd=$fd bu=$bu)"
}

expect() {
  # expect <name> <event> <list-content> <ebv> <efv> <ebd> <efd> <ebu> [substr...]
  local name="$1" event="$2" content="$3" ebv="$4" efv="$5" ebd="$6" efd="$7" ebu="$8"
  shift 8
  local out rc
  out="$(run_classifier "$event" "$content")"
  rc=$?
  if [ "$rc" -ne 0 ]; then
    fail "$name: classifier exited $rc (output: $out)"
    return
  fi
  assert_five_outputs "$name" "$out" "$ebv" "$efv" "$ebd" "$efd" "$ebu" "$@"
}

TAB="$(printf '\t')"

echo "=== Classifier unit cases (pull_request) ==="

# --- Renames via --no-renames status lines (D old + A new) ---
expect "backend->frontend rename (D+A)" "pull_request" \
  "D${TAB}backend/app/x.py
A${TAB}frontend/x.py" "true" "true" "true" "true" "false"

expect "frontend->backend rename (D+A)" "pull_request" \
  "D${TAB}frontend/app/page.tsx
A${TAB}backend/page.py" "true" "true" "true" "true" "false"

expect "same-layer backend rename" "pull_request" \
  "D${TAB}backend/app/x.py
A${TAB}backend/app/y.py" "true" "false" "true" "false" "false"

expect "same-layer frontend rename" "pull_request" \
  "D${TAB}frontend/app/a.tsx
A${TAB}frontend/app/b.tsx" "false" "true" "false" "true" "false"

# --- Renames/copies reported directly as R100/C100 lines (defense in depth) ---
expect "R100 backend->frontend (both paths)" "pull_request" \
  "R100${TAB}backend/app/x.py${TAB}frontend/x.py" "true" "true" "true" "true" "false"

expect "R100 frontend->backend (both paths)" "pull_request" \
  "R100${TAB}frontend/app/a.tsx${TAB}backend/a.py" "true" "true" "true" "true" "false"

expect "R100 same-layer backend" "pull_request" \
  "R100${TAB}backend/app/x.py${TAB}backend/app/y.py" "true" "false" "true" "false" "false"

expect "C100 backend->frontend copy (both paths)" "pull_request" \
  "C100${TAB}backend/app/x.py${TAB}frontend/x.py" "true" "true" "true" "true" "false"

# --- Deletions ---
expect "deleted backend file" "pull_request" \
  "D${TAB}backend/app/old.py" "true" "false" "true" "false" "false"

expect "deleted frontend file" "pull_request" \
  "D${TAB}frontend/app/old.tsx" "false" "true" "false" "true" "false"

# --- Plain modifies / adds ---
expect "backend modify" "pull_request" \
  "M${TAB}backend/app/main.py" "true" "false" "true" "false" "false"

expect "frontend modify (visual spec)" "pull_request" \
  "M${TAB}frontend/tests/visual-regression.spec.ts" "false" "true" "false" "true" "false"

# --- Docs only ---
expect "docs-only (.md and docs/*)" "pull_request" \
  "M${TAB}docs/testing.md
M${TAB}README.md" "false" "false" "false" "false" "false"

expect "docs-only (.mdx)" "pull_request" \
  "A${TAB}guide.mdx" "false" "false" "false" "false" "false"

expect "docs-only (frontend/README.md)" "pull_request" \
  "M${TAB}frontend/README.md" "false" "false" "false" "false" "false"

expect "docs-only (backend/README.md)" "pull_request" \
  "M${TAB}backend/README.md" "false" "false" "false" "false" "false"

expect "docs-only (nested backend & frontend .md/.mdx)" "pull_request" \
  "M${TAB}backend/docs/architecture.md
A${TAB}frontend/src/components/README.mdx
M${TAB}nested/deep/notes.md" "false" "false" "false" "false" "false"

expect "mixed docs (frontend/README.md) + backend code" "pull_request" \
  "M${TAB}frontend/README.md
M${TAB}backend/app/main.py" "true" "false" "true" "false" "false"

expect "mixed docs (backend/README.md) + frontend code" "pull_request" \
  "M${TAB}backend/README.md
M${TAB}frontend/app/page.tsx" "false" "true" "false" "true" "false"

expect "mixed docs (root + nested + layer READMEs) + both layers" "pull_request" \
  "M${TAB}README.md
M${TAB}docs/deployment.md
M${TAB}backend/README.md
M${TAB}frontend/README.md
M${TAB}backend/app/main.py
M${TAB}frontend/app/page.tsx" "true" "true" "true" "true" "false"

# --- Unknown paths fail closed ---
expect "unknown path" "pull_request" \
  "A${TAB}new-area/file.txt" "true" "true" "false" "false" "true" "new-area/file.txt"

expect "sentinel unknown (fail-closed marker)" "pull_request" \
  "__layer1_unknown_path__" "true" "true" "false" "false" "true" "__layer1_unknown_path__"

# --- Malformed input fails closed ---
expect "malformed R line (missing new path)" "pull_request" \
  "R100${TAB}backend/app/x.py" "true" "true" "false" "false" "true" "R100" "backend/app/x.py"

expect "unknown status letter" "pull_request" \
  "Z${TAB}backend/app/x.py" "true" "true" "false" "false" "true" "Z" "backend/app/x.py"

expect "mixed backend + unknown path blocks deploys" "pull_request" \
  "M${TAB}backend/app/main.py
A${TAB}mystery/file.txt" "true" "true" "false" "false" "true" "mystery/file.txt"

echo
echo "=== Push-to-main D-05 matrix ==="

expect "push docs-only" "push" \
  "M${TAB}docs/testing.md
M${TAB}README.md" "false" "false" "false" "false" "false"

expect "push docs-only (frontend/README.md + backend/README.md + nested .mdx)" "push" \
  "M${TAB}frontend/README.md
M${TAB}backend/README.md
A${TAB}nested/guide.mdx" "false" "false" "false" "false" "false"

expect "push mixed docs (frontend/README.md) + backend code" "push" \
  "M${TAB}frontend/README.md
M${TAB}backend/app/main.py" "true" "false" "true" "false" "false"

expect "push mixed docs (backend/README.md) + frontend code" "push" \
  "M${TAB}backend/README.md
M${TAB}frontend/app/page.tsx" "false" "true" "false" "true" "false"

expect "push empty diff" "push" \
  "" "false" "false" "false" "false" "false"

expect "push backend-only" "push" \
  "M${TAB}backend/app/main.py" "true" "false" "true" "false" "false"

expect "push frontend-only" "push" \
  "M${TAB}frontend/app/page.tsx" "false" "true" "false" "true" "false"

expect "push both layers (backend + frontend)" "push" \
  "M${TAB}backend/app/main.py
M${TAB}frontend/app/page.tsx" "true" "true" "true" "true" "false"
expect "push .planning/* paths (non-deploying no-op)" "push" \
  "M${TAB}.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py
M${TAB}.planning/phases/04-evidence-driven-optimization/evidence/backend_baseline.json" "false" "false" "false" "false" "false"

expect "push mixed .planning/* + backend" "push" \
  "M${TAB}backend/app/main.py
M${TAB}.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py" "true" "false" "true" "false" "false"

expect "push mixed .planning/* + frontend" "push" \
  "M${TAB}frontend/app/page.tsx
M${TAB}.planning/phases/04-evidence-driven-optimization/scripts/bench_frontend.mjs" "false" "true" "false" "true" "false"

expect "pull_request .planning/* paths (non-deploying no-op)" "pull_request" \
  "A${TAB}.planning/phases/04-evidence-driven-optimization/scripts/probe_live.py
A${TAB}.planning/phases/04-evidence-driven-optimization/evidence/live_baseline.json" "false" "false" "false" "false" "false"

expect "pull_request mixed .planning/* + backend" "pull_request" \
  "M${TAB}backend/app/main.py
M${TAB}.planning/phases/04-evidence-driven-optimization/scripts/bench_backend.py" "true" "false" "true" "false" "false"

expect "pull_request mixed .planning/* + frontend" "pull_request" \
  "M${TAB}frontend/app/page.tsx
M${TAB}.planning/phases/04-evidence-driven-optimization/scripts/bench_frontend.mjs" "false" "true" "false" "true" "false"


expect "push CI-only (ci-cd.yml)" "push" \
  "M${TAB}.github/workflows/ci-cd.yml" "true" "true" "false" "false" "false"

expect "push CI-only (visual-snapshots.yml)" "push" \
  "M${TAB}.github/workflows/visual-snapshots.yml" "true" "true" "false" "false" "false"

expect "push CI-only (classify-changes.sh)" "push" \
  "M${TAB}.github/scripts/classify-changes.sh" "true" "true" "false" "false" "false"

expect "push shared plumbing (.gitignore)" "push" \
  "M${TAB}.gitignore" "true" "true" "false" "false" "false"

expect "push shared plumbing (.github/scripts/* + .gitignore)" "push" \
  "M${TAB}.github/scripts/check-deps-parity.sh
M${TAB}.gitignore" "true" "true" "false" "false" "false"

expect "push render.yaml-only" "push" \
  "M${TAB}render.yaml" "true" "false" "true" "false" "false"

expect "push unknown-path" "push" \
  "A${TAB}unrecognized/thing.txt" "true" "true" "false" "false" "true" "unrecognized/thing.txt"

expect "push malformed R line" "push" \
  "R100${TAB}backend/app/x.py" "true" "true" "false" "false" "true" "R100" "backend/app/x.py"

expect "push unknown status letter" "push" \
  "Z${TAB}frontend/app/page.tsx" "true" "true" "false" "false" "true" "Z" "frontend/app/page.tsx"

echo
echo "=== Dockerfile & .dockerignore three-operation rows (D / M / A) ==="

expect "D backend/Dockerfile alone (deletion)" "push" \
  "D${TAB}backend/Dockerfile" "true" "false" "false" "false" "false"

expect "D .dockerignore alone (deletion)" "push" \
  "D${TAB}.dockerignore" "true" "true" "false" "false" "false"

expect "D backend/Dockerfile + .dockerignore combined (deletion)" "push" \
  "D${TAB}backend/Dockerfile
D${TAB}.dockerignore" "true" "true" "false" "false" "false"

expect "M backend/Dockerfile (modification)" "push" \
  "M${TAB}backend/Dockerfile" "true" "false" "false" "false" "false"

expect "M .dockerignore (modification)" "push" \
  "M${TAB}.dockerignore" "true" "true" "false" "false" "false"

expect "A backend/Dockerfile (restoration)" "push" \
  "A${TAB}backend/Dockerfile" "true" "false" "false" "false" "false"

expect "A .dockerignore (restoration)" "push" \
  "A${TAB}.dockerignore" "true" "true" "false" "false" "false"

expect "A backend/Dockerfile + .dockerignore combined (rollback restore)" "push" \
  "A${TAB}backend/Dockerfile
A${TAB}.dockerignore" "true" "true" "false" "false" "false"

echo
echo "=== GITHUB_OUTPUT contract check ==="

GHOUT="$(mktemp)"
GHLIST="$(mktemp)"
printf 'A%sbad-dir/foo.txt\n' "$TAB" > "$GHLIST"
EVENT_NAME=push GITHUB_OUTPUT="$GHOUT" bash "$CLASSIFIER" "$GHLIST" >/dev/null 2>&1
GHOUT_CONTENT="$(cat "$GHOUT")"
rm -f "$GHOUT" "$GHLIST"
assert_five_outputs "GITHUB_OUTPUT writes all five keys + unknown_paths" "$GHOUT_CONTENT" \
  "true" "true" "false" "false" "true" "unknown_paths=bad-dir/foo.txt"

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
CL_OUT="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" 2>&1)"
assert_five_outputs "diverging PR: merge-base diff classifies backend-only (main-side frontend change excluded)" \
  "$CL_OUT" "true" "false" "true" "false" "false"

# Case: real rename in git (backend -> frontend) on a branch off merge base.
git -C "$TMPREPO" checkout -qb rename-branch "$MERGE_BASE_EXPECTED"
git -C "$TMPREPO" mv backend/app/main.py frontend/app/moved.py
git -C "$TMPREPO" commit -qm "rename backend->frontend"
RENAME_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"
OUT="$(diff_list "$MERGE_BASE_EXPECTED" "$RENAME_HEAD")"
printf '%s\n' "$OUT" > "$TMPREPO/list.txt"
CL_OUT="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" 2>&1)"
assert_five_outputs "git backend->frontend rename (no-renames D+A) triggers both layers" \
  "$CL_OUT" "true" "true" "true" "true" "false"

# Case: deleted files on a branch.
git -C "$TMPREPO" checkout -qb delete-branch "$MERGE_BASE_EXPECTED"
git -C "$TMPREPO" rm -q backend/app/main.py frontend/app/page.tsx
git -C "$TMPREPO" commit -qm "delete both"
DELETE_HEAD="$(git -C "$TMPREPO" rev-parse HEAD)"
OUT="$(diff_list "$MERGE_BASE_EXPECTED" "$DELETE_HEAD")"
printf '%s\n' "$OUT" > "$TMPREPO/list.txt"
CL_OUT="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" 2>&1)"
assert_five_outputs "deleted backend+frontend files trigger both layers" \
  "$CL_OUT" "true" "true" "true" "true" "false"

# Case: missing merge base / unrelated histories => workflow must fail closed.
# Verify the git commands the workflow relies on behave as expected, and
# that the classifier treats the fail-closed sentinel as blocked_unknown=true.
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
CL_OUT="$(EVENT_NAME=pull_request bash "$CLASSIFIER" "$TMPREPO/list.txt" 2>&1)"
assert_five_outputs "missing merge-base sentinel classifies both validate, deploy neither, blocked_unknown=true" \
  "$CL_OUT" "true" "true" "false" "false" "true" "__layer1_unknown_path__"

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