#!/usr/bin/env bash
# Layer 1 path classification for .github/workflows/ci-cd.yml.
#
# Usage: classify-changes.sh <changed-files-list>
#   Reads one repo-relative path per line; writes `backend=`/`frontend=`
#   to $GITHUB_OUTPUT (no-op locally) and echoes them to stdout.
#
# Input formats (one path per line):
#   - plain path                              (legacy; workflow no longer emits this)
#   - "<status>\t<old-path>\t<new-path>"      (git diff --name-status;
#     for R/C lines BOTH paths are classified, so a cross-layer rename
#     triggers both validation jobs; for D lines the deleted path is
#     classified. With --no-renames a rename arrives as D old + A new,
#     which likewise classifies both sides.)
#   - "A\t<path>", "M\t<path>", "D\t<path>"   (single-path status lines)
#   - "D\t<path>\t<other>" is NOT emitted by the workflow; handled below.
#
# Rules (keep in sync with docs/testing.md "CI reality check"):
#   backend/**, render.yaml            -> backend
#   frontend/** (incl. tests/)        -> frontend
#   shared paths                       -> BOTH layers
#   docs-only (.md files, docs/**)     -> neither layer
#   anything else (unknown/new area)   -> BOTH (fail closed, never skip)
# Pushes to main force both layers in the workflow (EVENT_NAME=push), so
# deploy validation cannot be skipped around path filters.
#
# Fail-closed contract:
#   - Unknown/unparseable input lines classify as BOTH layers (never skipped).
#   - Missing/unreadable list file => caller treats as error (see workflow).
#   - This script never writes `false` for a layer it could not evaluate.
set -euo pipefail

LIST_FILE="${1:?usage: classify-changes.sh <changed-files-list>}"
EVENT_NAME="${EVENT_NAME:-}"

backend=false
frontend=false

# Branch/deploy events always validate both layers.
if [ "$EVENT_NAME" = "push" ]; then
  backend=true
  frontend=true
fi

classify_path() {
  local path="$1"
  case "$path" in
    backend/*|backend|render.yaml)
      backend=true ;;
    frontend/*|frontend)
      frontend=true ;;
    .github/workflows/ci-cd.yml|.github/workflows/keep-warm.yml|\
    .github/scripts/*|.gitignore|.dockerignore)
      # CI/deploy/build plumbing affects both layers' validation.
      backend=true
      frontend=true ;;
    docs/*|*.md|*.mdx)
      : ;; # docs-only: neither layer
    *)
      # Unknown or newly-introduced areas fail closed.
      backend=true
      frontend=true ;;
  esac
}

# Emit both layers for any line we cannot parse (fail closed, never skip).
classify_unknown_line() {
  backend=true
  frontend=true
}

while IFS= read -r line || [ -n "$line" ]; do
  # Strip a trailing CR (CRLF lists produced on Windows).
  line="${line%$'\r'}"
  [ -n "$line" ] || continue

  if [[ "$line" == *$'\t'* ]]; then
    # Status line: "<status>\t<old>\t<new>" or "<status>\t<path>".
    IFS=$'\t' read -r status field1 field2 <<< "$line"
    case "$status" in
      R*|C*)
        # Rename/copy: classify BOTH paths so a cross-layer move triggers
        # both validation jobs. A missing field is malformed => fail closed.
        if [ -n "${field1:-}" ] && [ -n "${field2:-}" ]; then
          classify_path "$field1"
          classify_path "$field2"
        else
          classify_unknown_line
        fi
        ;;
      A*|M*|D*|T*|U*|X*|B*)
        # Add/modify/delete/typechange: single path. Deleted files are
        # classified by their (now-absent) path, same as any other change.
        if [ -n "${field1:-}" ]; then
          classify_path "$field1"
        else
          classify_unknown_line
        fi
        ;;
      *)
        # Unknown status letter: do not trust it; classify every field.
        classify_unknown_line
        ;;
    esac
  else
    # Plain path line (backward compatible).
    classify_path "$line"
  fi
done < "$LIST_FILE"

echo "backend=$backend"
echo "frontend=$frontend"

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  {
    echo "backend=$backend"
    echo "frontend=$frontend"
  } >> "$GITHUB_OUTPUT"
fi
