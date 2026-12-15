#!/usr/bin/env bash
# Layer 1 path classification for .github/workflows/ci-cd.yml.
#
# Usage: classify-changes.sh <changed-files-list>
#   Reads one repo-relative path per line; writes outputs to $GITHUB_OUTPUT
#   (no-op locally) and echoes them to stdout:
#     backend_validate=true|false
#     frontend_validate=true|false
#     backend_deploy=true|false
#     frontend_deploy=true|false
#     blocked_unknown=true|false
#   Also writes unknown_paths=<comma-separated offending paths/lines> to
#   $GITHUB_OUTPUT (empty when blocked_unknown=false) and logs offending paths
#   to stderr (and stdout) when blocked_unknown=true. If UNKNOWN_PATHS_FILE is
#   set, writes one offending entry per line (or truncates when none).
#
# Input formats (one path per line):
#   - plain path                              (legacy / fail-closed sentinel)
#   - "<status>\t<old-path>\t<new-path>"      (git diff --name-status;
#     for R/C lines BOTH paths are classified, so a cross-layer rename
#     triggers both layers; for D lines the deleted path is classified. With
#     --no-renames a rename arrives as D old + A new, classifying both sides.)
#   - "A\t<path>", "M\t<path>", "D\t<path>"   (single-path status lines)
#
# Rules (D-05 matrix; applied uniformly regardless of event name):
#   docs/**, *.md, *.mdx, .planning/*   -> neither validate nor deploy (precedes
#                                          app-dir rules so backend/frontend
#                                          Markdown docs stay docs-only)
#   backend/Dockerfile                  -> backend_validate=true, deploy neither (D-08)
#   .dockerignore                       -> validate both, deploy neither (D-08)
#   backend/**, render.yaml             -> validate + deploy backend (D-06)
#   frontend/** (incl. tests/)          -> validate + deploy frontend
#   .github/workflows/*,
#   .github/scripts/*, .gitignore       -> validate both, deploy neither
#   empty change list                   -> all five flags false
#   anything else (unknown/new area)    -> validate both, deploy neither,
#                                          blocked_unknown=true (fail closed)
#
# Fail-closed contract:
#   - Unknown/unparseable input lines set backend_validate=true,
#     frontend_validate=true, backend_deploy=false, frontend_deploy=false,
#     blocked_unknown=true, and record the offending path or raw line.
#   - Missing/unreadable list file => non-zero exit (caller treats as error).
#   - EVENT_NAME never forces validation or deploy overrides.
set -euo pipefail

LIST_FILE="${1:?usage: classify-changes.sh <changed-files-list>}"

backend_validate=false
frontend_validate=false
backend_deploy=false
frontend_deploy=false
blocked_unknown=false
declare -a offending_paths=()

classify_path() {
  local path="$1"
  case "$path" in
    backend/Dockerfile)
      # Must precede backend/*: Dockerfile changes/deletions/restorations
      # validate backend only and never trigger a production deploy (D-08).
      backend_validate=true ;;
    .dockerignore)
      # Root .dockerignore is shared build context: validate both, deploy neither (D-08).
      backend_validate=true
      frontend_validate=true ;;
    docs/*|*.md|*.mdx|.planning/*)
      # Docs rule precedes backend/* and frontend/* so Markdown files inside
      # backend/ or frontend/ (e.g. frontend/README.md) remain docs-only.
      # .planning/* added for Phase 04 baseline artifacts (non-Markdown scripts,
      # evidence JSON) — non-deploying, non-blocking, no-op for CI.
      : ;; # docs-only: neither validate nor deploy
    backend/*|backend|render.yaml)
      backend_validate=true
      backend_deploy=true ;;
    frontend/*|frontend)
      frontend_validate=true
      frontend_deploy=true ;;
    .github/workflows/*|.github/scripts/*|.gitignore)
      # CI/repo plumbing validates both layers without triggering deploys.
      backend_validate=true
      frontend_validate=true ;;
    *)
      # Unknown or newly-introduced areas fail closed and block deploys.
      backend_validate=true
      frontend_validate=true
      blocked_unknown=true
      offending_paths+=("$path") ;;
  esac
}

# Fail closed on any malformed or unknown status line and record it.
classify_unknown_line() {
  local raw="${1:-<empty>}"
  backend_validate=true
  frontend_validate=true
  blocked_unknown=true
  offending_paths+=("$raw")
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
        # both layers. A missing field is malformed => fail closed.
        if [ -n "${field1:-}" ] && [ -n "${field2:-}" ]; then
          classify_path "$field1"
          classify_path "$field2"
        else
          classify_unknown_line "$line"
        fi
        ;;
      A*|M*|D*|T*|U*|X*|B*)
        # Add/modify/delete/typechange: single path. Deleted files are
        # classified by their (now-absent) path, same as any other change.
        if [ -n "${field1:-}" ]; then
          classify_path "$field1"
        else
          classify_unknown_line "$line"
        fi
        ;;
      *)
        # Unknown status letter: do not trust it; fail closed.
        classify_unknown_line "$line"
        ;;
    esac
  else
    # Plain path line (backward compatible / fail-closed sentinel).
    classify_path "$line"
  fi
done < "$LIST_FILE"

if [ "$blocked_unknown" = "true" ]; then
  backend_deploy=false
  frontend_deploy=false
fi

unknown_paths_joined=""
if [ "${#offending_paths[@]}" -gt 0 ]; then
  unknown_paths_joined="${offending_paths[0]}"
  for p in "${offending_paths[@]:1}"; do
    unknown_paths_joined+=", $p"
  done
fi

echo "backend_validate=$backend_validate"
echo "frontend_validate=$frontend_validate"
echo "backend_deploy=$backend_deploy"
echo "frontend_deploy=$frontend_deploy"
echo "blocked_unknown=$blocked_unknown"

if [ "$blocked_unknown" = "true" ]; then
  echo "unknown_paths=$unknown_paths_joined"
  echo "::error::Blocked unknown/malformed paths: $unknown_paths_joined" >&2
fi

if [ -n "${UNKNOWN_PATHS_FILE:-}" ]; then
  if [ "$blocked_unknown" = "true" ]; then
    printf '%s\n' "${offending_paths[@]}" > "$UNKNOWN_PATHS_FILE"
  else
    : > "$UNKNOWN_PATHS_FILE"
  fi
fi

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  {
    echo "backend_validate=$backend_validate"
    echo "frontend_validate=$frontend_validate"
    echo "backend_deploy=$backend_deploy"
    echo "frontend_deploy=$frontend_deploy"
    echo "blocked_unknown=$blocked_unknown"
    echo "unknown_paths=$unknown_paths_joined"
  } >> "$GITHUB_OUTPUT"
fi