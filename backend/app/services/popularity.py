"""Popularity-based recommendation service extracted from HybridRecommender.

Provides PopularityService.get_top() that replicates the exact cold-start
popularity fallback logic from hybrid_search.py:get_recommendations().
"""

import logging
from typing import Any

from app.services.catalog import get_catalog, get_catalog_version

logger = logging.getLogger(__name__)

# C4 (Phase 4 / 04-02): cache of the popularity-sorted canonical catalog.
# Stores (catalog_ref, version, length, sorted_items) so the strong catalog
# reference keeps id(catalog) stable and object identity can be verified
# with an 'is' check. Only the canonical get_catalog() list is ever cached;
# custom or synthetic catalogs always take the plain sorted() path below.
_popularity_sort_cache: tuple[list[dict[str, Any]], int, int, list[dict[str, Any]]] | None = None


def _sorted_by_popularity(catalog: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Return catalog rows by rating_count descending (stable sort).

    Canonical-catalog results are cached by (identity, version, length);
    every other list is sorted fresh. The cached list holds row references
    only; get_top() still builds fresh output dicts per call.
    """
    global _popularity_sort_cache
    canonical = get_catalog()
    if catalog is canonical:
        version = get_catalog_version()
        cache = _popularity_sort_cache
        if (
            cache is not None
            and cache[0] is catalog
            and id(cache[0]) == id(catalog)
            and cache[1] == version
            and cache[2] == len(catalog)
        ):
            return cache[3]
        sorted_items = sorted(catalog, key=lambda x: x.get("rating_count", 0), reverse=True)
        _popularity_sort_cache = (catalog, version, len(catalog), sorted_items)
        return sorted_items
    return sorted(catalog, key=lambda x: x.get("rating_count", 0), reverse=True)



class PopularityService:
    """Pure popularity-based ranking using rating_count.

    Produces identical output to ``HybridRecommender``'s cold-start
    popularity fallback (hybrid_search.py lines 363-377 and 569-580).
    """

    @staticmethod
    def get_top(
        catalog: list[dict[str, Any]] | None = None,
        count: int = 12,
    ) -> list[dict[str, Any]]:
        """Return the top *count* items sorted by ``rating_count`` descending.

        Output format (identical to hybrid_search.py popularity fallback):
          id, name, brand, match_score=50.0, reason="Popular Choice",
          top_accords[:3], top_notes[:3]
        """
        if catalog is None:
            catalog = get_catalog()
        if not catalog:
            return []

        return [
            {
                "id": item["id"],
                "name": item["name"],
                "brand": item["brand"],
                "match_score": 50.0,
                "reason": "Popular Choice",
                "explanation": "The most-loved scents in the catalog right now.",
                "top_accords": item.get("accords", [])[:3],
                "top_notes": item.get("top_notes", [])[:3],
            }
            for item in _sorted_by_popularity(catalog)[:count]
        ]
