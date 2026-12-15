# Capture unmodified golden parity fixtures (Stage A, Phase 04 / D-12, D-13).
# Run with backend\\venv Python 3.11.18 and an isolated temp DATABASE_URL.
# NEVER edit backend/app/ to make this pass; NEVER hand-edit fixtures to pass.
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
BACKEND = ROOT / 'backend'
sys.path.insert(0, str(BACKEND))
FIXTURE = BACKEND / 'tests' / 'fixtures' / 'golden_parity.json'

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.catalog import get_catalog  # noqa: E402


def reco_item(r):
    return {
        'id': str(r.get('id')),
        'name': r.get('name'), 'brand': r.get('brand'),
        'match_score': r.get('match_score'), 'reason': r.get('reason'),
        'explanation': r.get('explanation'),
        'top_accords': r.get('top_accords'), 'top_notes': r.get('top_notes'),
    }


def cat_item(i):
    return {
        'id': i.get('id'), 'name': i.get('name'), 'brand': i.get('brand'),
        'family': i.get('family'), 'year': i.get('year'),
        'concentration': i.get('concentration'), 'gender_label': i.get('gender_label'),
        'description': i.get('description'),
        'top_notes': i.get('top_notes'), 'middle_notes': i.get('middle_notes'),
        'base_notes': i.get('base_notes'), 'accords': i.get('accords'),
        'top_accords': i.get('top_accords'), 'rating': i.get('rating'),
        'rating_count': i.get('rating_count'), 'rating_value': i.get('rating_value'),
        'image_url': i.get('image_url'), 'match_score': i.get('match_score'),
    }


def main():
    catalog = get_catalog()
    by_pop = sorted(catalog, key=lambda x: x.get('rating_count', 0), reverse=True)
    top_ids = [str(x['id']) for x in by_pop[:6]]
    c0, c1, c2, c3, c4, c5 = top_ids
    seed200 = str(catalog[200]['id'])
    probe_id = str(catalog[123]['id'])
    S = lambda fid, v, tn=None, ac=None: {'fragrance_id': fid, 'rating': v, 'top_notes': tn or [], 'accords': ac or []}
    reco_cases = {
        'state0_anonymous': dict(ratings=[], quiz_submitted=False),
        'state1_cold_single': dict(ratings=[S(c0, 9.0)], quiz_submitted=False),
        'state1_cold_two': dict(ratings=[S(c0, 9.0), S(c1, 7.0)], quiz_submitted=False),
        'quiz_precedence_three': dict(ratings=[S(c0, 9.0), S(c1, 8.0), S(c3, 7.0)], quiz_submitted=True),
        'state2_warm_explicit': dict(ratings=[S(c0, 9.0, ['vanilla', 'oud'], ['amber']), S(c1, 2.0, ['leather'], ['woody']), S(top_ids[4], 8.0, ['rose', 'jasmine'], ['floral']), S(top_ids[5], 7.0, ['citrus'], ['fresh'])], quiz_submitted=False),
        'fallback_single_neutral_cold': dict(ratings=[S(c0, 5.0)], quiz_submitted=False),
        'fallback_all_neutral_warm': dict(ratings=[S(c0, 5.0), S(c1, 5.0), S(top_ids[4], 5.0)], quiz_submitted=False),
        'fallback_unknown_ids': dict(ratings=[S('frag_does_not_exist', 8.0), S('frag_does_not_exist_2', 7.0)], quiz_submitted=False),
        'cold_seed200_liked': dict(ratings=[S(seed200, 9.0)], quiz_submitted=False),
    }
    cat_cases = {
        'catalog_default_popular20': dict(params={}),
        'catalog_sort_name': dict(params={'sort': 'name', 'limit': 20}),
        'catalog_sort_rating': dict(params={'sort': 'rating', 'limit': 20}),
        'catalog_sort_newest': dict(params={'sort': 'newest', 'limit': 20}),
        'catalog_sort_match_q_oud': dict(params={'q': 'oud', 'sort': 'match', 'limit': 20}),
        'catalog_family_amber': dict(params={'family': 'amber', 'limit': 20}),
        'catalog_accord_vanilla': dict(params={'accord': 'vanilla', 'limit': 20}),
        'catalog_brand_chanel': dict(params={'brand': 'Chanel', 'limit': 20}),
        'catalog_q_oud_sort_rating': dict(params={'q': 'oud', 'sort': 'rating', 'limit': 20}),
        'catalog_empty_q': dict(params={'q': 'zzznonexistentfragrancezzz', 'limit': 20}),
        'catalog_page_limit5_offset0': dict(params={'limit': 5, 'offset': 0}),
        'catalog_page_limit5_offset5': dict(params={'limit': 5, 'offset': 5}),
        'catalog_page2_size5': dict(params={'page': 2, 'page_size': 5}),
        'catalog_page_oob': dict(params={'limit': 5, 'offset': 999999}),
    }
    fixture = {
        '_meta': {'phase': 4, 'plan': '04-01', 'captured_from': 'unmodified backend/app on Python 3.11.18', 'note': 'ZERO tolerance: never edit to make tests pass (D-12/D-13). Regenerate only by intentional owner-approved re-baseline.'},
        'seeds': {'top_popular_ids': top_ids, 'catalog_200_id': seed200, 'probe_id': probe_id},
        'recommendations': {}, 'catalog': {}, 'detail': {},
    }
    with TestClient(app) as client:
        for name, payload in reco_cases.items():
            resp = client.post('/recommendations/guest', json=payload)
            body = resp.json() if resp.headers.get('content-type', '').startswith('application/json') else {'raw': resp.text}
            data = body.get('data') if isinstance(body, dict) else None
            fixture['recommendations'][name] = {
                'request': payload, 'status': resp.status_code,
                'state': body.get('state') if isinstance(body, dict) else None,
                'state_label': body.get('state_label') if isinstance(body, dict) else None,
                'source': body.get('source') if isinstance(body, dict) else None,
                'count': len(data) if isinstance(data, list) else None,
                'ids': [str(r.get('id')) for r in data] if isinstance(data, list) else None,
                'items': [reco_item(r) for r in data] if isinstance(data, list) else None,
            }
            print(name, resp.status_code, fixture['recommendations'][name]['state'], fixture['recommendations'][name]['source'], fixture['recommendations'][name]['count'])
        for name, cfg in cat_cases.items():
            resp = client.get('/fragrances/catalog', params=cfg['params'])
            body = resp.json()
            d = body.get('data', {})
            items = d.get('items', [])
            fixture['catalog'][name] = {
                'params': cfg['params'], 'status': resp.status_code,
                'total': d.get('total'), 'limit': d.get('limit'), 'offset': d.get('offset'),
                'count': len(items), 'ids': [i.get('id') for i in items],
                'items': [cat_item(i) for i in items],
            }
            print(name, resp.status_code, d.get('total'), len(items))
        for label, fid in [('probe', probe_id), ('probe_bare', probe_id.replace('frag_', '', 1)), ('top_popular', c0)]:
            resp = client.get('/fragrances/' + fid)
            body = resp.json() if resp.headers.get('content-type', '').startswith('application/json') else {}
            fixture['detail'][label] = {'requested_id': fid, 'status': resp.status_code, 'item': cat_item(body['data']) if isinstance(body, dict) and isinstance(body.get('data'), dict) else None}
            print('detail', label, resp.status_code)
        resp = client.get('/fragrances/frag_does_not_exist')
        fixture['detail']['unknown'] = {'requested_id': 'frag_does_not_exist', 'status': resp.status_code, 'body': resp.json()}
        print('detail unknown', resp.status_code)
    # synthetic feature_based score with custom catalog (Task 2 fallback)
    from app.services.feature_based import FeatureBasedService  # noqa: E402
    def mk(i, name, brand, notes, accords, rc, rv):
        return {'id': f'frag_synth_{i}', 'name': name, 'brand': brand, 'top_notes': notes, 'middle_notes': [], 'base_notes': [], 'accords': accords, 'description': name + ' ' + ' '.join(notes), 'rating_count': rc, 'rating_value': rv, '_notes_set': {n.lower() for n in notes}, '_accords_set': {a.lower() for a in accords}}
    synth = [
        mk(1, 'seed-one', 'synth', ['vanilla', 'oud', 'rose'], ['amber', 'woody'], 100, 4.2),
        mk(2, 'liked-two', 'synth', ['vanilla', 'amber', 'rose'], ['amber', 'woody'], 90, 4.0),
        mk(3, 'liked-three', 'synth', ['oud', 'sandalwood', 'cedar'], ['woody', 'amber'], 80, 3.9),
        mk(4, 'disliked-four', 'synth', ['leather', 'tobacco'], ['leather', 'smoky'], 70, 3.5),
        mk(5, 'neutral-five', 'synth', ['vanilla', 'bergamot'], ['amber', 'citrus'], 60, 3.4),
    ]
    svc = FeatureBasedService()
    synth_ratings = [{'fragrance_id': 'frag_synth_1', 'rating': 9.0, 'top_notes': ['vanilla'], 'accords': ['amber']}, {'fragrance_id': 'frag_synth_4', 'rating': 2.0, 'top_notes': ['leather'], 'accords': ['leather']}]
    synth_out = svc.score(synth_ratings, synth, user_seed_ids=['frag_synth_1', 'frag_synth_4'], top_k=50)
    fixture['feature_synthetic'] = {'ratings': synth_ratings, 'catalog_ids': [x['id'] for x in synth], 'count': len(synth_out), 'ids': [str(x.get('id')) for x in synth_out], 'items': [reco_item(x) for x in synth_out]}
    print('feature_synthetic', len(synth_out), fixture['feature_synthetic']['ids'])
    empty_out = svc.score([], synth, user_seed_ids=[], top_k=5)
    fixture['feature_synthetic_empty'] = {'count': len(empty_out), 'ids': [str(x.get('id')) for x in empty_out], 'items': [reco_item(x) for x in empty_out]}
    print('feature_synthetic_empty', len(empty_out), fixture['feature_synthetic_empty']['ids'])
    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE.write_text(json.dumps(fixture, indent=2, ensure_ascii=False), encoding='utf-8')
    print('WROTE', FIXTURE, FIXTURE.stat().st_size)


if __name__ == '__main__':
    main()

