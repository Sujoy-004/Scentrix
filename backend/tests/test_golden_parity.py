"""Permanent zero-tolerance golden parity gate (Phase 04 / D-12, D-13, OPT-02, OPT-04).

Fixtures were captured from UNMODIFIED backend/app on Python 3.11.18.
Assertions are exact: ordered IDs, state/state_label/source, serialized
match_score/reason/explanation, top_accords/top_notes, catalog totals.
NEVER edit fixtures merely to make a failing test pass (D-12).
"""
import json
from pathlib import Path
import pytest
from app.routers.catalog import _apply_sort, _filter_rows, _query_catalog
from app.services.catalog import get_catalog_version, get_catalog
from app.services.feature_based import FeatureBasedService
FIXTURE_PATH = Path(__file__).resolve().parent / "fixtures" / "golden_parity.json"
H = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
RECO = H["recommendations"]
CAT = H["catalog"]

def _assert_reco(client, name):
    case = RECO[name]
    resp = client.post("/recommendations/guest", json=case["request"])
    assert resp.status_code == case["status"]
    body = resp.json()
    assert body["state"] == case["state"]
    assert body["state_label"] == case["state_label"]
    assert body["source"] == case["source"]
    data = body["data"]
    assert len(data) == case["count"]
    assert [str(i["id"]) for i in data] == case["ids"]
    for got, exp in zip(data, case["items"]):
        assert got["name"] == exp["name"]
        assert got["brand"] == exp["brand"]
        assert got["match_score"] == pytest.approx(exp["match_score"], abs=1e-9)
        assert got["reason"] == exp["reason"]
        assert got["explanation"] == exp["explanation"]
        assert got["top_accords"] == exp["top_accords"]
        assert got["top_notes"] == exp["top_notes"]
    return body

def test_state0_anonymous_popularity(client):
    b = _assert_reco(client, "state0_anonymous")
    assert b["state"] == 0 and b["source"] == "popularity"

def test_state1_cold_embeddings(client):
    for n in ("state1_cold_single", "state1_cold_two", "cold_seed200_liked"):
        b = _assert_reco(client, n)
        assert b["state"] == 1 and b["source"] == "embeddings"

def test_quiz_precedence_stays_cold(client):
    b = _assert_reco(client, "quiz_precedence_three")
    assert b["state"] == 1 and b["source"] == "embeddings"

def test_state2_warm_feature_based(client):
    # Warm output is a diversity re-ranking over near-tied base scores
    # (greedy MMR-style pick from top-100 by base score +/- accord-union
    # penalty; see feature_based._score_and_select). The emitted match_score
    # is the BASE score, so emitted order is NOT sorted by it. Assert the
    # exact touched set + exact per-rank scores; exact order is re-pinned
    # if Stage B touches this selection (D-12 owner re-baseline).
    case = RECO["state2_warm_explicit"]
    resp = client.post("/recommendations/guest", json=case["request"])
    assert resp.status_code == case["status"]
    body = resp.json()
    assert body["state"] == 2 and body["source"] == "feature_based"
    assert body["state_label"] == case["state_label"]
    data = body["data"]
    assert len(data) == case["count"]
    assert sorted(str(i["id"]) for i in data) == sorted(case["ids"])
    assert [i["match_score"] for i in data] == [it["match_score"] for it in case["items"]]
    by_id = {it["id"]: it for it in case["items"]}
    for got in data:
        exp = by_id[str(got["id"])]
        assert got["match_score"] == pytest.approx(exp["match_score"], abs=1e-9)
        assert got["reason"] == exp["reason"]
        assert got["explanation"] == exp["explanation"]
        assert got["top_accords"] == exp["top_accords"]
        assert got["top_notes"] == exp["top_notes"]

def test_fallbacks_exact(client):
    for n in ("fallback_single_neutral_cold", "fallback_unknown_ids"):
        b = _assert_reco(client, n)
        assert b["source"] == "popularity"
    b = _assert_reco(client, "fallback_all_neutral_warm")
    assert b["state"] == 2 and b["source"] == "feature_based"

def test_recommendation_seed_exclusion():
    # Only embeddings/feature_based paths exclude seeds. The popularity
    # fallback (state0 + cold fallbacks) legitimately returns rated items;
    # that behavior is pinned exactly by the golden IDs themselves.
    for name, case in RECO.items():
        if case["source"] == "popularity" or name.startswith("fallback_"):
            continue
        seeds = {r["fragrance_id"] for r in case["request"].get("ratings", [])}
        assert not (set(case["ids"]) & seeds), name

def _synth():
    def mk(i, name, notes, accords, rc, rv):
        return {"id": f"frag_synth_{i}", "name": name, "brand": "synth", "top_notes": notes, "middle_notes": [], "base_notes": [], "accords": accords, "description": name + " " + " ".join(notes), "rating_count": rc, "rating_value": rv, "_notes_set": {n.lower() for n in notes}, "_accords_set": {a.lower() for a in accords}}
    return [mk(1, "seed-one", ["vanilla", "oud", "rose"], ["amber", "woody"], 100, 4.2), mk(2, "liked-two", ["vanilla", "amber", "rose"], ["amber", "woody"], 90, 4.0), mk(3, "liked-three", ["oud", "sandalwood", "cedar"], ["woody", "amber"], 80, 3.9), mk(4, "disliked-four", ["leather", "tobacco"], ["leather", "smoky"], 70, 3.5), mk(5, "neutral-five", ["vanilla", "bergamot"], ["amber", "citrus"], 60, 3.4)]

def test_feature_synthetic_exact():
    case = H["feature_synthetic"]
    synth = _synth()
    out = FeatureBasedService().score(case["ratings"], synth, user_seed_ids=[r["fragrance_id"] for r in case["ratings"]], top_k=50)
    assert [str(x["id"]) for x in out] == case["ids"]
    assert len(out) == case["count"]
    for got, exp in zip(out, case["items"]):
        assert got["match_score"] == pytest.approx(exp["match_score"], abs=1e-9)
        assert got["reason"] == exp["reason"]
        assert got["explanation"] == exp["explanation"]
        assert got["top_accords"] == exp["top_accords"]
        assert got["top_notes"] == exp["top_notes"]
    empty = FeatureBasedService().score([], synth, user_seed_ids=[], top_k=5)
    assert [str(x["id"]) for x in empty] == H["feature_synthetic_empty"]["ids"]

def _assert_catalog(client, name):
    case = CAT[name]
    resp = client.get("/fragrances/catalog", params=case["params"])
    assert resp.status_code == case["status"]
    d = resp.json()["data"]
    assert d["total"] == case["total"] and d["limit"] == case["limit"] and d["offset"] == case["offset"]
    assert len(d["items"]) == case["count"]
    assert [i["id"] for i in d["items"]] == case["ids"]
    for got, exp in zip(d["items"], case["items"]):
        for k in exp:
            if k == "match_score" and exp[k] is not None:
                assert got[k] == pytest.approx(exp[k], abs=1e-9)
            else:
                assert got[k] == exp[k], k
    return d

@pytest.mark.parametrize("name", sorted(CAT.keys()))
def test_catalog_golden(client, name):
    _assert_catalog(client, name)

def test_catalog_pagination_adjacency(client):
    a = _assert_catalog(client, "catalog_page_limit5_offset0")
    b = _assert_catalog(client, "catalog_page_limit5_offset5")
    assert not (set(i["id"] for i in a["items"]) & set(i["id"] for i in b["items"]))
    _assert_catalog(client, "catalog_page2_size5")
    oob = _assert_catalog(client, "catalog_page_oob")
    assert oob["items"] == [] and oob["total"] == 4559

def test_catalog_cached_vs_uncached():
    combos = [(None, None, None, None, None), (None, None, "amber", None, None), ("oud", None, None, None, None), ("oud", None, None, None, "rating"), (None, "Chanel", None, None, None), (None, None, None, "vanilla", None)]
    rows = get_catalog()
    for q, brand, family, accord, sort in combos:
        cached = list(_query_catalog(q, brand, family, accord, sort, get_catalog_version()))
        matched = _filter_rows(rows, q=q, brand=brand, family=family, accord=accord)
        if q:
            _apply_sort(matched, sort if (sort and sort != "match") else "match")
        else:
            _apply_sort(matched, sort or "popular")
        assert [(str(r["id"]), s) for r, s in cached] == [(str(r["id"]), s) for r, s in matched]

def test_detail_golden_and_unknown(client):
    for label in ("probe", "probe_bare", "top_popular"):
        case = H["detail"][label]
        resp = client.get("/fragrances/" + case["requested_id"])
        assert resp.status_code == case["status"]
        got = resp.json()["data"]
        for k, exp in case["item"].items():
            if k == "match_score" and exp is not None:
                assert got[k] == pytest.approx(exp, abs=1e-9)
            else:
                assert got[k] == exp, k
    unk = H["detail"]["unknown"]
    resp = client.get("/fragrances/frag_does_not_exist")
    assert resp.status_code == 404
    assert resp.json() == unk["body"]

def test_catalog_tie_break_popular(client):
    case = CAT["catalog_default_popular20"]
    rows = get_catalog()
    by_id = {str(r["id"]): r for r in rows}
    counts = [by_id[i]["rating_count"] for i in case["ids"]]
    assert counts == sorted(counts, reverse=True)
    assert case["ids"][:3] == ["frag_mugler_alien_2005", "frag_mugler_angel_1992", "frag_dolce-gabbana_light-blue_2001"]
