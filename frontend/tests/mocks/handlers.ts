import { http, HttpResponse } from 'msw';
import { API_ORIGIN, MOCK_FAMILY_CATALOG_EXTRA, MOCK_RECOMMENDATIONS, MOCK_RECOMMENDATIONS_DATA } from './anonymousBackend';

/**
 * MSW handlers mirroring the current serving-backend contract
 * (see frontend/src/lib/api.ts). Authentication/profile/wishlist handlers
 * were removed with those product surfaces. Page-level tests prefer
 * mockAnonymousBackend() (page.route); these handlers remain for any
 * MSW-based test harness.
 */
export const handlers = [
  http.get(API_ORIGIN + '/fragrances/catalog', ({ request }) => {
    const family = new URL(request.url).searchParams.get('family');
    if (family) {
      const items = [MOCK_FAMILY_CATALOG_EXTRA, ...MOCK_RECOMMENDATIONS_DATA].filter(
        (item) => item.family === family || item.top_accords.includes(family),
      );
      return HttpResponse.json({
        status: 'success',
        data: { items, total: items.length, limit: 200, offset: 0 },
      });
    }
    return HttpResponse.json({
      status: 'success',
      data: { items: MOCK_RECOMMENDATIONS_DATA, total: 3, limit: 20, offset: 0 },
    });
  }),
  http.get(API_ORIGIN + '/fragrances/:id', ({ params }) => {
    const fragrance = MOCK_RECOMMENDATIONS_DATA.find((f) => f.id === params.id);
    if (!fragrance) {
      return HttpResponse.json({ status: 'error', detail: 'Fragrance not found' }, { status: 404 });
    }
    return HttpResponse.json({
      status: 'success',
      data: {
        ...fragrance,
        year: 2023,
        concentration: 'EDP',
        gender_label: 'Unisex',
        middle_notes: ['Iris', 'Vetiver'],
        base_notes: ['Musk'],
        accords: fragrance.top_accords,
      },
    });
  }),
  http.post(API_ORIGIN + '/recommendations/guest', () => {
    return HttpResponse.json(MOCK_RECOMMENDATIONS);
  }),
];
