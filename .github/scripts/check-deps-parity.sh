#!/usr/bin/env bash
# Dependency parity and Python pin assertion for Scentrix CI/CD.
#
# Checks:
#   1. Runtime dependency parity (D-10): backend/pyproject.toml [project].dependencies
#      matches backend/requirements.txt (name PEP-503 normalized, extras preserved in
#      identity, specifier whitespace-normalized). [project.optional-dependencies]
#      (dev, ml, etc.) are excluded. Never modifies either file.
#   2. Python pin consistency (D-11): every `python-version:` pin across the
#      workflow files equals `PYTHON_VERSION` in render.yaml.
#
# Usage:
#   check-deps-parity.sh [options]
#
# Options:
#   --pyproject <path>      Override pyproject.toml path (env: PYPROJECT_PATH)
#   --requirements <path>   Override requirements.txt path (env: REQ_PATH)
#   --render-yaml <path>    Override render.yaml path (env: RENDER_YAML_PATH)
#   --workflow <path>       Override workflow file (repeatable; env: WORKFLOW_PATHS or WORKFLOW_FILES)
#   --deps-only             Run dependency parity check only
#   --pins-only             Run Python pin assertion only
#   -h, --help              Show this help text
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
REPO_ROOT="${REPO_ROOT:-$DEFAULT_REPO_ROOT}"

PYPROJECT_PATH="${PYPROJECT_PATH:-$REPO_ROOT/backend/pyproject.toml}"
REQ_PATH="${REQ_PATH:-$REPO_ROOT/backend/requirements.txt}"
RENDER_YAML_PATH="${RENDER_YAML_PATH:-$REPO_ROOT/render.yaml}"

RUN_DEPS=1
RUN_PINS=1
CLI_WORKFLOWS=()

usage() {
  sed -n '2,22p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --pyproject)
      [ $# -ge 2 ] || { echo "ERROR: --pyproject requires a path" >&2; exit 2; }
      PYPROJECT_PATH="$2"
      shift 2
      ;;
    --requirements)
      [ $# -ge 2 ] || { echo "ERROR: --requirements requires a path" >&2; exit 2; }
      REQ_PATH="$2"
      shift 2
      ;;
    --render-yaml)
      [ $# -ge 2 ] || { echo "ERROR: --render-yaml requires a path" >&2; exit 2; }
      RENDER_YAML_PATH="$2"
      shift 2
      ;;
    --workflow)
      [ $# -ge 2 ] || { echo "ERROR: --workflow requires a path" >&2; exit 2; }
      CLI_WORKFLOWS+=("$2")
      shift 2
      ;;
    --deps-only)
      RUN_PINS=0
      shift
      ;;
    --pins-only)
      RUN_DEPS=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

WORKFLOW_LIST=()
if [ "${#CLI_WORKFLOWS[@]}" -gt 0 ]; then
  WORKFLOW_LIST=("${CLI_WORKFLOWS[@]}")
elif [ -n "${WORKFLOW_PATHS:-}" ]; then
  while IFS= read -r wf; do
    [ -n "$wf" ] && WORKFLOW_LIST+=("$wf")
  done < <(printf '%s\n' "$WORKFLOW_PATHS" | tr ' ' '\n')
elif [ -n "${WORKFLOW_FILES:-}" ]; then
  while IFS= read -r wf; do
    [ -n "$wf" ] && WORKFLOW_LIST+=("$wf")
  done < <(printf '%s\n' "$WORKFLOW_FILES" | tr ' ' '\n')
else
  WORKFLOW_LIST=(
    "$REPO_ROOT/.github/workflows/ci-cd.yml"
    "$REPO_ROOT/.github/workflows/visual-snapshots.yml"
  )
fi

# Detect a working Python 3.11+ interpreter with stdlib tomllib.
# Note: on Windows Git Bash, `command -v python3` can match the Microsoft Store
# stub (exit 49), so probe execution rather than existence alone.
PYTHON_BIN=""
for cand in "${PYTHON_BIN_OVERRIDE:-}" python3 python python3.13 python3.12 python3.11; do
  [ -n "$cand" ] || continue
  if command -v "$cand" >/dev/null 2>&1; then
    if "$cand" -c 'import sys, tomllib; sys.exit(0 if sys.version_info >= (3, 11) else 1)' >/dev/null 2>&1; then
      PYTHON_BIN="$cand"
      break
    fi
  fi
done

if [ -z "$PYTHON_BIN" ]; then
  echo "ERROR: Python >= 3.11 (with stdlib tomllib) not found in PATH" >&2
  exit 1
fi

IS_WIN32=0
if "$PYTHON_BIN" -c 'import sys; sys.exit(0 if sys.platform == "win32" else 1)' >/dev/null 2>&1; then
  IS_WIN32=1
fi

to_python_path() {
  local p="$1"
  if [ "$IS_WIN32" -eq 1 ] && command -v cygpath >/dev/null 2>&1; then
    cygpath -m "$p"
  else
    printf '%s' "$p"
  fi
}

PYPROJECT_PY="$(to_python_path "$PYPROJECT_PATH")"
REQ_PY="$(to_python_path "$REQ_PATH")"
RENDER_YAML_PY="$(to_python_path "$RENDER_YAML_PATH")"

WORKFLOW_ARGS=()
for wf in "${WORKFLOW_LIST[@]}"; do
  WORKFLOW_ARGS+=("$(to_python_path "$wf")")
done

"$PYTHON_BIN" - "$RUN_DEPS" "$RUN_PINS" "$PYPROJECT_PY" "$REQ_PY" "$RENDER_YAML_PY" "${WORKFLOW_ARGS[@]}" <<'PYEOF'
import re
import sys
import tomllib
from pathlib import Path

run_deps = sys.argv[1] == "1"
run_pins = sys.argv[2] == "1"
pyproject_path = Path(sys.argv[3])
req_path = Path(sys.argv[4])
render_yaml_path = Path(sys.argv[5])
workflow_paths = [Path(p) for p in sys.argv[6:]]

REQ_RE = re.compile(
    r"^\s*"
    r"(?P<name>[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)"
    r"\s*(?:\[(?P<extras>[^\]]*)\])?"
    r"\s*(?P<rest>.*)$"
)


def normalize_name(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def normalize_specifier(rest: str) -> str:
    if not rest:
        return ""
    spec_part, *marker_parts = rest.split(";", 1)
    spec_norm = re.sub(r"\s+", "", spec_part)
    if marker_parts:
        marker_norm = re.sub(r"\s+", "", marker_parts[0])
        return f"{spec_norm};{marker_norm}"
    return spec_norm


def parse_requirement(raw: str, source: str, location: str) -> tuple[str, frozenset[str], str, str]:
    m = REQ_RE.match(raw)
    if not m:
        raise ValueError(f"Unparseable requirement in {source} ({location}): {raw!r}")
    raw_name = m.group("name")
    extras_raw = m.group("extras")
    rest = m.group("rest").strip()

    extras: frozenset[str] = frozenset()
    if extras_raw is not None:
        extras = frozenset(e.strip() for e in extras_raw.split(",") if e.strip())

    return normalize_name(raw_name), extras, normalize_specifier(rest), raw.strip()


def format_entry(name: str, extras: frozenset[str], spec: str, raw: str) -> str:
    extras_txt = f"[{','.join(sorted(extras))}]" if extras else ""
    return f"'{raw}' (normalized: {name}{extras_txt}{spec})"


def check_dependency_parity() -> list[str]:
    errors: list[str] = []
    if not pyproject_path.is_file():
        return [f"Missing pyproject.toml: {pyproject_path}"]
    if not req_path.is_file():
        return [f"Missing requirements.txt: {req_path}"]

    with pyproject_path.open("rb") as f:
        data = tomllib.load(f)

    project = data.get("project")
    if not isinstance(project, dict) or "dependencies" not in project:
        return [f"Missing [project].dependencies in {pyproject_path}"]

    raw_pyproject_deps = project["dependencies"]
    if not isinstance(raw_pyproject_deps, list):
        return [f"[project].dependencies must be an array in {pyproject_path}"]

    pyproject_by_name: dict[str, list[tuple[frozenset[str], str, str]]] = {}
    for idx, entry in enumerate(raw_pyproject_deps, start=1):
        if not isinstance(entry, str) or not entry.strip():
            errors.append(f"Invalid dependency entry #{idx} in {pyproject_path}: {entry!r}")
            continue
        try:
            norm_name, extras, spec, raw = parse_requirement(entry, str(pyproject_path), f"entry #{idx}")
        except ValueError as exc:
            errors.append(str(exc))
            continue
        pyproject_by_name.setdefault(norm_name, []).append((extras, spec, raw))

    req_by_name: dict[str, list[tuple[frozenset[str], str, str]]] = {}
    for lineno, raw_line in enumerate(req_path.read_text(encoding="utf-8").splitlines(), start=1):
        cleaned = re.split(r"(?:^|\s)#", raw_line, maxsplit=1)[0].strip()
        if not cleaned:
            continue
        if cleaned.startswith("-"):
            errors.append(f"Unsupported pip option/flag in {req_path}:{lineno}: {cleaned!r}")
            continue
        try:
            norm_name, extras, spec, raw = parse_requirement(cleaned, str(req_path), f"line {lineno}")
        except ValueError as exc:
            errors.append(str(exc))
            continue
        req_by_name.setdefault(norm_name, []).append((extras, spec, raw))

    all_names = sorted(set(pyproject_by_name) | set(req_by_name))
    for name in all_names:
        py_entries = pyproject_by_name.get(name, [])
        rq_entries = req_by_name.get(name, [])

        if py_entries and not rq_entries:
            for extras, spec, raw in py_entries:
                errors.append(
                    f"Missing from requirements.txt: {format_entry(name, extras, spec, raw)}"
                )
            continue

        if rq_entries and not py_entries:
            for extras, spec, raw in rq_entries:
                errors.append(
                    f"Missing from pyproject.toml: {format_entry(name, extras, spec, raw)}"
                )
            continue

        if len(py_entries) == 1 and len(rq_entries) == 1:
            py_extras, py_spec, py_raw = py_entries[0]
            rq_extras, rq_spec, rq_raw = rq_entries[0]
            if py_extras != rq_extras and py_spec != rq_spec:
                errors.append(
                    f"Extras and specifier mismatch for {name}: "
                    f"pyproject.toml has {format_entry(name, py_extras, py_spec, py_raw)}, "
                    f"requirements.txt has {format_entry(name, rq_extras, rq_spec, rq_raw)}"
                )
            elif py_extras != rq_extras:
                errors.append(
                    f"Extras mismatch for {name}: "
                    f"pyproject.toml has {format_entry(name, py_extras, py_spec, py_raw)}, "
                    f"requirements.txt has {format_entry(name, rq_extras, rq_spec, rq_raw)}"
                )
            elif py_spec != rq_spec:
                errors.append(
                    f"Specifier mismatch for {name}: "
                    f"pyproject.toml has {format_entry(name, py_extras, py_spec, py_raw)}, "
                    f"requirements.txt has {format_entry(name, rq_extras, rq_spec, rq_raw)}"
                )
            continue

        py_keys = {(e, s): r for e, s, r in py_entries}
        rq_keys = {(e, s): r for e, s, r in rq_entries}
        for key in sorted(set(py_keys) - set(rq_keys), key=lambda k: (sorted(k[0]), k[1])):
            errors.append(
                f"Mismatch for {name} (only in pyproject.toml): "
                f"{format_entry(name, key[0], key[1], py_keys[key])}"
            )
        for key in sorted(set(rq_keys) - set(py_keys), key=lambda k: (sorted(k[0]), k[1])):
            errors.append(
                f"Mismatch for {name} (only in requirements.txt): "
                f"{format_entry(name, key[0], key[1], rq_keys[key])}"
            )

    if not errors:
        total = sum(len(v) for v in pyproject_by_name.values())
        print(f"OK: dependency parity verified ({total} runtime dependencies match)")
    return errors


def strip_yaml_scalar(raw_val: str) -> str:
    val = raw_val.strip()
    if not val:
        return ""
    if val[0] in ("'", '"'):
        quote = val[0]
        end = val.find(quote, 1)
        if end != -1:
            return val[1:end].strip()
    val = re.split(r"\s+#", val, maxsplit=1)[0].strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
        val = val[1:-1].strip()
    return val


def read_render_python_version(path: Path) -> str:
    if not path.is_file():
        raise ValueError(f"Missing render.yaml: {path}")

    lines = path.read_text(encoding="utf-8").splitlines()
    in_python_var = False
    key_indent = -1

    for raw_line in lines:
        stripped = raw_line.lstrip()
        if not stripped or stripped.startswith("#"):
            continue
        indent = len(raw_line) - len(stripped)

        if re.match(r"^(?:-\s+)?key\s*:\s*(['\"]?)PYTHON_VERSION\1\s*(?:#.*)?$", stripped):
            in_python_var = True
            key_indent = indent
            continue

        if in_python_var:
            if stripped.startswith("- ") and indent <= key_indent:
                in_python_var = False
            elif indent < key_indent:
                in_python_var = False
            else:
                m_val = re.match(r"^value\s*:\s*(.+)$", stripped)
                if m_val:
                    ver = strip_yaml_scalar(m_val.group(1))
                    if ver:
                        return ver
                    raise ValueError(f"Empty PYTHON_VERSION value in {path}")

    raise ValueError(f"PYTHON_VERSION not found in {path}")


def check_python_pins() -> list[str]:
    errors: list[str] = []
    try:
        expected_version = read_render_python_version(render_yaml_path)
    except ValueError as exc:
        return [str(exc)]

    if not workflow_paths:
        return ["No workflow files specified for Python pin check"]

    total_pins = 0
    for wf_path in workflow_paths:
        if not wf_path.is_file():
            errors.append(f"Missing workflow file: {wf_path}")
            continue

        file_pins = 0
        for lineno, raw_line in enumerate(wf_path.read_text(encoding="utf-8").splitlines(), start=1):
            stripped = raw_line.lstrip()
            if not stripped or stripped.startswith("#"):
                continue
            m = re.match(r"^(?:-\s+)?python-version\s*:\s*(.*)$", stripped)
            if not m:
                continue
            file_pins += 1
            total_pins += 1
            actual = strip_yaml_scalar(m.group(1))
            if actual != expected_version:
                errors.append(
                    f"Python pin drift in {wf_path}:{lineno}: "
                    f"found '{actual}', expected '{expected_version}' (from {render_yaml_path})"
                )

        if file_pins == 0:
            errors.append(f"No python-version pin found in {wf_path}")

    if total_pins == 0 and not errors:
        errors.append("No python-version pins found in any workflow file")

    if not errors:
        print(
            f"OK: Python pin parity verified ({total_pins} workflow pin(s) match "
            f"render.yaml PYTHON_VERSION='{expected_version}')"
        )
    return errors


all_errors: list[str] = []
if run_deps:
    all_errors.extend(check_dependency_parity())
if run_pins:
    all_errors.extend(check_python_pins())

if all_errors:
    for err in all_errors:
        print(f"FAIL: {err}", file=sys.stderr)
    sys.exit(1)
PYEOF
