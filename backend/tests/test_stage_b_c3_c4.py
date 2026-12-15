"""Stage B C3/C4 tests for Phase 4.

C4: popularity sorted-order cache must return byte-identical output to the
original full-sort implementation (stable tie-break included) for the
canonical catalog, and must never serve custom/synthetic catalogs.
C3 tests are appended in Task 2; this file starts with the C4 tracer tests.
"""

from app.routers.catalog import _filter_rows, _row_to_item
from app.services import popularity as popularity_module
from app.services.catalog import _as_list, get_catalog, get_catalog_version
from app.services.popularity import PopularityService


def _reference_top(catalog, count):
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
        for item in sorted(catalog, key=lambda x: x.get("rating_count", 0), reverse=True)[:count]
    ]


def test_c4_canonical_output_matches_reference_sort():
    catalog = get_catalog()
    assert PopularityService.get_top(catalog, count=12) == _reference_top(catalog, 12)
    assert PopularityService.get_top(count=12) == _reference_top(catalog, 12)
    assert PopularityService.get_top(catalog, count=50) == _reference_top(catalog, 50)


def test_c4_repeated_calls_preserve_exact_id_order_and_ties():
    catalog = get_catalog()
    first = [item["id"] for item in PopularityService.get_top(catalog, count=100)]
    for _ in range(3):
        again = [item["id"] for item in PopularityService.get_top(catalog, count=100)]
        assert again == first
    by_id = {item["id"]: item for item in catalog}
    counts = [by_id[item_id]["rating_count"] for item_id in first]
    assert counts == sorted(counts, reverse=True)


def test_c4_output_dicts_are_fresh_copies_not_cache_aliases():
    catalog = get_catalog()
    first = PopularityService.get_top(catalog, count=5)
    first[0]["top_accords"].append("POISON")
    first[0]["id"] = "POISON"
    second = PopularityService.get_top(catalog, count=5)
    assert second == _reference_top(catalog, 5)
    assert "POISON" not in second[0]["top_accords"]


def test_c4_synthetic_catalog_never_served_from_cache():
    catalog = get_catalog()
    synthetic = [dict(item) for item in reversed(catalog[:50])]
    expected = _reference_top(synthetic, 10)
    assert PopularityService.get_top(synthetic, count=10) == expected
    synthetic[0]["rating_count"] = 10**9
    synthetic[0]["id"] = "synthetic-top"
    bumped = PopularityService.get_top(synthetic, count=10)
    assert bumped == _reference_top(synthetic, 10)
    assert bumped[0]["id"] == "synthetic-top"
    assert PopularityService.get_top(catalog, count=12) == _reference_top(catalog, 12)


def test_c4_cache_keyed_by_identity_version_and_length(monkeypatch):
    catalog = get_catalog()
    PopularityService.get_top(catalog, count=12)
    cache = popularity_module._popularity_sort_cache
    assert cache is not None
    assert cache[0] is catalog
    assert cache[1] == get_catalog_version()
    assert cache[2] == len(catalog)
    PopularityService.get_top(catalog, count=20)
    assert popularity_module._popularity_sort_cache is cache
    monkeypatch.setattr(popularity_module, "get_catalog_version", lambda: -999)
    PopularityService.get_top(catalog, count=12)
    refreshed = popularity_module._popularity_sort_cache
    assert refreshed is not cache
    assert refreshed[1] == -999
    assert refreshed[3] == cache[3]


def test_c4_empty_catalog_returns_empty():
    assert PopularityService.get_top([], count=12) == []



def _reference_filter(rows, *, q, brand, family, accord):
    """Original _filter_rows algorithm, verbatim logic, as oracle."""
    from app.routers.catalog import _matches_text, _primary_families
    query_norm = (q or "").strip().lower()
    brand_norm = (brand or "").strip().lower()
    family_norm = (family or "").strip().lower()
    accord_norm = (accord or "").strip().lower()
    results = []
    for row in rows:
        name = str(row.get("name", "") or "")
        brand_name = str(row.get("brand", "") or "")
        description = str(row.get("description", "") or "")
        top_notes = _as_list(row.get("top_notes"))
        middle_notes = _as_list(row.get("middle_notes"))
        base_notes = _as_list(row.get("base_notes"))
        accords = _as_list(row.get("accords"))
        if brand_norm and not _matches_text(brand_name, brand_norm):
            continue
        if family_norm:
            primary = accords[0] if accords else ""
            if family_norm not in _primary_families(primary):
                continue
        if accord_norm:
            if not any(accord_norm in a.lower() for a in accords):
                continue
        if not query_norm:
            results.append((row, 0.0))
            continue
        haystack = [name.lower(), brand_name.lower(), description.lower()]
        haystack.extend(n.lower() for n in top_notes)
        haystack.extend(n.lower() for n in middle_notes)
        haystack.extend(n.lower() for n in base_notes)
        haystack.extend(a.lower() for a in accords)
        query_terms = query_norm.split()
        if not query_terms:
            continue
        match_count = sum(1 for term in query_terms if any(term in chunk for chunk in haystack))
        if match_count == 0:
            continue
        match_score = round((match_count / len(query_terms)) * 100.0, 1)
        results.append((row, match_score))
    return results


def _pairs(result):
    return [(row["id"], score) for row, score in result]


def test_c3_all_4559_rows_match_original_algorithm():
    catalog = get_catalog()
    assert len(catalog) == 4559
    cases = [
        {"q": None, "brand": None, "family": "amber", "accord": None},
        {"q": None, "brand": None, "family": "woody", "accord": None},
        {"q": None, "brand": None, "family": None, "accord": "woody"},
        {"q": "oud", "brand": None, "family": None, "accord": None},
        {"q": "vanilla", "brand": "byredo", "family": None, "accord": None},
        {"q": None, "brand": None, "family": None, "accord": None},
        {"q": "amber oriental", "brand": None, "family": "oriental", "accord": None},
        {"q": "zzz-no-match", "brand": None, "family": None, "accord": None},
    ]
    for case in cases:
        assert _pairs(_filter_rows(catalog, **case)) == _pairs(_reference_filter(catalog, **case)), case


def test_c3_synthetic_unhydrated_rows_fallback_equivalence():
    synthetic = [
        {"id": "syn-1", "name": "Amber Night", "brand": "TestBrand", "description": "warm amber desc", "top_notes": "Bergamot, Lavender", "middle_notes": ["Oud"], "base_notes": "Vanilla, Musk", "accords": "Amber-Oriental, woody"},
        {"id": "syn-2", "name": "Citrus", "brand": "Other", "description": None, "top_notes": None, "middle_notes": [], "base_notes": ["Cedar"], "accords": ["Marine-Aquatic"]},
        {"id": "syn-3", "name": "Plain", "brand": "", "description": "", "top_notes": [], "middle_notes": None, "base_notes": "", "accords": None},
    ]
    cases = [
        {"q": None, "brand": None, "family": "amber", "accord": None},
        {"q": None, "brand": None, "family": None, "accord": "woody"},
        {"q": "oud vanilla", "brand": None, "family": None, "accord": None},
        {"q": None, "brand": "testbrand", "family": None, "accord": None},
        {"q": None, "brand": None, "family": None, "accord": None},
        {"q": "marine", "brand": None, "family": None, "accord": None},
    ]
    for case in cases:
        assert _pairs(_filter_rows(synthetic, **case)) == _pairs(_reference_filter(synthetic, **case)), case


def test_c3_precomputed_fields_present_and_identical():
    catalog = get_catalog()
    for row in catalog:
        assert row["_name_lower"] == str(row.get("name", "") or "").lower()
        assert row["_brand_lower"] == str(row.get("brand", "") or "").lower()
        assert row["_description_lower"] == str(row.get("description", "") or "").lower()
        assert row["_top_notes_lower"] == tuple(n.lower() for n in _as_list(row.get("top_notes")))
        assert row["_middle_notes_lower"] == tuple(n.lower() for n in _as_list(row.get("middle_notes")))
        assert row["_base_notes_lower"] == tuple(n.lower() for n in _as_list(row.get("base_notes")))
        assert row["_accords_lower"] == tuple(a.lower() for a in _as_list(row.get("accords")))
        _acc = _as_list(row.get("accords"))
        from app.routers.catalog import _primary_families
        assert list(row["_primary_families"]) == _primary_families(_acc[0] if _acc else "")


def test_c3_internal_fields_never_leak_into_serialized_responses():
    catalog = get_catalog()
    item = _row_to_item(catalog[0])
    leaked = [k for k in item if k.startswith("_")]
    assert leaked == [], leaked
    assert set(item.keys()) == {"id", "name", "brand", "family", "year", "concentration", "gender_label", "description", "top_notes", "middle_notes", "base_notes", "accords", "top_accords", "rating", "rating_count", "rating_value", "image_url", "match_score"}


def test_c3_mixed_hydrated_and_synthetic_rows():
    catalog = get_catalog()
    synthetic = [{"id": "syn-x", "name": "Oud Royal", "brand": "Mystery", "description": "oud desc", "top_notes": "Oud, Amber", "middle_notes": None, "base_notes": [], "accords": "Oud, woody"}]
    mixed = [catalog[0], synthetic[0], catalog[1]]
    case = {"q": "oud", "brand": None, "family": None, "accord": None}
    assert _pairs(_filter_rows(mixed, **case)) == _pairs(_reference_filter(mixed, **case))
    case2 = {"q": None, "brand": None, "family": "woody", "accord": None}
    assert _pairs(_filter_rows(mixed, **case2)) == _pairs(_reference_filter(mixed, **case2))
