"""Catalog service — loads the cleaned fragrance SSOT from local JSON.

Single source of truth: ``backend/app/data/scentrix_master_cleaned.json``
(4,559 items). No Neo4j, no async loading, no config dependency.
"""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

_CATALOG_PATH = Path(__file__).resolve().parents[1] / "data" / "scentrix_master_cleaned.json"

_catalog_cache: list[dict[str, Any]] | None = None
_catalog_map_cache: dict[str, dict[str, Any]] | None = None
_catalog_version = 0
_load_lock = threading.Lock()


def get_catalog_version() -> int:
    """Counter that changes whenever the catalog is (re)loaded.

    Callers that cache derived results (filtered/sorted views) include this
    in their cache key so a reload invalidates them automatically.
    """
    return _catalog_version


def _normalize_id(raw_id: str) -> str:
    """Return the canonical ``frag_``-prefixed form of a fragrance ID.

    The catalog and the GraphSAGE node index both key fragrances as
    ``frag_<brand>_<name>_<year>``. Ratings persisted before the prefix
    convention are canonicalised via this helper.
    """
    if not raw_id or not raw_id.strip():
        return raw_id
    if raw_id.startswith("frag_"):
        return raw_id
    return f"frag_{raw_id}"



# --- Phase 4 C3: single-source list coercion + canonical family tables ---

def _as_list(value: Any) -> list[str]:
    """Coerce a notes/accords cell (list or comma-string) to a clean str list."""
    if value is None:
        return []
    if isinstance(value, str):
        raw = [item.strip() for item in value.split(",") if item.strip()]
    else:
        raw = list(value)
    return [str(item).strip() for item in raw if item and str(item).strip()]

# Canonical family slugs (substring-matched against a fragrance's primary accord).
_CANONICAL_FAMILIES = [
    "amber",
    "animalic",
    "aquatic",
    "aromatic",
    "citrus",
    "earthy",
    "floral",
    "fresh",
    "fruity",
    "gourmand",
    "green",
    "leather",
    "musky",
    "oriental",
    "powdery",
    "smoky",
    "spicy",
    "woody",
]

# Lowercased primary-accord labels -> family slug(s). Compound labels resolve to
# both constituent families (e.g. Amber-Oriental counts toward amber AND oriental).
PRIMARY_ACCORD_TO_FAMILY: dict[str, list[str]] = {
    "amber-oriental": ["amber", "oriental"],
    "white-floral": ["floral"],
    "marine-aquatic": ["aquatic"],
    "marin-aquatic": ["aquatic"],
    "earthy-mossy": ["earthy"],
    "warm spicy": ["spicy"],
    "fresh spicy": ["spicy"],
    "soft spicy": ["spicy"],
    "rose": ["floral"],
    "iris": ["floral"],
    "tuberose": ["floral"],
    "violet": ["floral"],
    "jasmine": ["floral"],
    "oud": ["woody"],
    "sandalwood": ["woody"],
    "cedar": ["woody"],
    "vetiver": ["woody"],
    "patchouli": ["woody"],
    "agarwood": ["woody"],
    "lactonic": ["gourmand"],
    "caramel": ["gourmand"],
    "chocolate": ["gourmand"],
    "vanilla": ["gourmand"],
    "sweet": ["gourmand"],
    "almond": ["gourmand"],
    "tropical": ["fruity"],
    "cherry": ["fruity"],
    "coconut": ["fruity"],
    "cacao": ["fruity"],
    "nutty": ["fruity"],
    "coffee": ["fruity"],
    "beeswax": ["fruity"],
    "coca-cola": ["fruity"],
    "lavender": ["aromatic"],
    "herbal": ["aromatic"],
    "aldehydic": ["powdery"],
    "soapy": ["powdery"],
    "talc": ["powdery"],
    "tobacco": ["smoky"],
    "incense": ["smoky"],
    "musk": ["musky"],
    "white musk": ["musky"],
    "clean musk": ["musky"],
    "mineral": ["aquatic"],
    "balsamic": ["oriental"],
    "resin": ["oriental"],
    "cinnamon": ["spicy"],
}


def primary_families_for_label(primary_accord: str) -> list[str]:
    """Map a fragrance's PRIMARY (strongest) accord to family slug(s).

    Exact compound/simple labels come from PRIMARY_ACCORD_TO_FAMILY; otherwise
    the canonical family slugs are substring-matched against the label.
    """
    label = (primary_accord or "").strip().lower()
    if not label:
        return []
    if label in PRIMARY_ACCORD_TO_FAMILY:
        return PRIMARY_ACCORD_TO_FAMILY[label]
    return [slug for slug in _CANONICAL_FAMILIES if slug in label]

def _hydrate(row: dict[str, Any]) -> dict[str, Any]:
    """Add derived lookups and safe numeric coercion to one catalog row."""
    all_notes = (
        (row.get("top_notes") or [])
        + (row.get("middle_notes") or [])
        + (row.get("base_notes") or [])
    )
    row["_notes_set"] = {str(n).lower() for n in all_notes if n}
    row["_accords_set"] = {str(a).lower() for a in (row.get("accords") or []) if a}

    # Phase 4 C3: precompute the exact values _filter_rows used to derive
    # per row, per request (_as_list + .lower() scans). Derived solely from
    # the row fields above via the same _as_list coercion, so filtering
    # semantics are unchanged. Internal keys are never serialized:
    # _row_to_item / popularity projections build explicit key sets.
    top_notes_list = _as_list(row.get("top_notes"))
    middle_notes_list = _as_list(row.get("middle_notes"))
    base_notes_list = _as_list(row.get("base_notes"))
    accords_list = _as_list(row.get("accords"))
    row["_name_lower"] = str(row.get("name", "") or "").lower()
    row["_brand_lower"] = str(row.get("brand", "") or "").lower()
    row["_description_lower"] = str(row.get("description", "") or "").lower()
    row["_top_notes_lower"] = tuple(note.lower() for note in top_notes_list)
    row["_middle_notes_lower"] = tuple(note.lower() for note in middle_notes_list)
    row["_base_notes_lower"] = tuple(note.lower() for note in base_notes_list)
    row["_accords_lower"] = tuple(accord.lower() for accord in accords_list)
    _primary_accord = accords_list[0] if accords_list else ""
    row["_primary_accord_lower"] = _primary_accord.lower()
    row["_primary_families"] = tuple(primary_families_for_label(_primary_accord))

    rating_count = row.get("rating_count")
    row["rating_count"] = int(rating_count) if rating_count is not None else 0
    rating_value = row.get("rating_value")
    row["rating_value"] = float(rating_value) if rating_value is not None else 3.5

    return row


def get_catalog(force_reload: bool = False) -> list[dict[str, Any]]:
    """Return the hydrated catalog, loading from JSON once and caching."""
    global _catalog_cache, _catalog_map_cache, _catalog_version
    if _catalog_cache is not None and not force_reload:
        return _catalog_cache

    with _load_lock:
        if _catalog_cache is not None and not force_reload:
            return _catalog_cache

        if not _CATALOG_PATH.is_file():
            logger.error("Catalog SSOT not found: %s", _CATALOG_PATH)
            _catalog_cache = []
            _catalog_map_cache = {}
            _catalog_version += 1
            return _catalog_cache

        try:
            with open(_CATALOG_PATH, encoding="utf-8") as f:
                rows = json.load(f)
            catalog = [_hydrate(row) for row in rows]
        except Exception as exc:  # pragma: no cover - defensive
            logger.error("Failed to load catalog SSOT: %s", exc)
            catalog = []

        _catalog_cache = catalog
        _catalog_map_cache = {str(item["id"]): item for item in catalog}
        _catalog_version += 1
        logger.info("Loaded %d fragrances from %s", len(catalog), _CATALOG_PATH)
        return _catalog_cache


def get_catalog_map() -> dict[str, dict[str, Any]]:
    """Return {str(id): item} for every catalog item."""
    if _catalog_map_cache is None:
        get_catalog()
    return _catalog_map_cache or {}


def load_recommendation_catalog(force_reload: bool = False) -> list[dict[str, Any]]:
    """Backward-compatible alias for ``get_catalog``."""
    return get_catalog(force_reload=force_reload)
