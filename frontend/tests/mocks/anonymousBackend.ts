import { type Page } from '@playwright/test';

/**
 * Canonical API origin for browser-level mocks.
 *
 * The app under test reads NEXT_PUBLIC_API_URL at dev-server start; CI sets
 * both NEXT_PUBLIC_API_URL and E2E_API_URL to the isolated local backend
 * (http://localhost:8001). Local fallback matches src/lib/api.ts default.
 * Scoping page.route() to this origin guarantees Next.js page navigations
 * (localhost:3000) are never intercepted and mocks can never match
 * production traffic.
 */
export const API_ORIGIN = (
  process.env.E2E_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:8001'
).replace(/\/+$/, '');

export const MOCK_QUIZ_START = {
  status: 'success',
  data: {
    session_id: 'sess-demo-1',
    seed_questions: [
      {
        fragrance_id: 'frag_quiz_a',
        name: 'Neroli Solstice',
        brand: 'Artisan Selection',
        top_notes: ['Bergamot', 'Neroli'],
        accords: ['citrus', 'floral'],
      },
      {
        fragrance_id: 'frag_quiz_b',
        name: 'Amber Dusk',
        brand: 'Maison Noir',
        top_notes: ['Amber', 'Vanilla'],
        accords: ['amber', 'sweet'],
      },
    ],
    rules: {
      min_core_questions: 2,
      max_total_questions: 4,
      medium_extension: 1,
      low_extension: 1,
      confidence_threshold: 0.72,
    },
  },
};

export const MOCK_RECOMMENDATIONS_DATA = [
  { id: 'frag_rec_a', name: 'Tutti Twilly d Hermes', brand: 'Hermes', family: 'floral', rating: 4.2, match_score: 86, top_notes: ['Orange', 'Ginger'], top_accords: ['floral', 'spicy'], image_url: '/assets/family/floral.webp' },
  { id: 'frag_rec_b', name: 'Chic Blossom', brand: 'Chic', family: 'floral', rating: 3.8, match_score: 74, top_notes: ['Rose', 'Peony'], top_accords: ['floral', 'powdery'], image_url: '/assets/family/floral.webp' },
  { id: 'frag_rec_c', name: 'Celebre Ice', brand: 'Celebre', family: 'marine', rating: 4.6, match_score: 69, top_notes: ['Sea Salt', 'Mint'], top_accords: ['marine', 'fresh'], image_url: '/assets/family/aquatic.webp' },
];

/**
 * Extra catalog-only item so family-filtered routes (e.g. /families/amber)
 * render a non-empty grid instead of the "No fragrances found" state.
 * Kept out of MOCK_RECOMMENDATIONS_DATA so guest-recommendation counts
 * asserted by anonymous-flow.spec.ts stay at 3.
 */
export const MOCK_FAMILY_CATALOG_EXTRA = {
  id: 'frag_family_amber',
  name: 'Amber Noir',
  brand: 'Maison Noir',
  family: 'amber',
  rating: 4.4,
  match_score: 81,
  top_notes: ['Tonka Bean', 'Vanilla'],
  top_accords: ['amber', 'sweet'],
  image_url: '/assets/family/amber.webp',
};

export const MOCK_RECOMMENDATIONS = {
  status: 'success',
  data: MOCK_RECOMMENDATIONS_DATA,
  state: 2,
  state_label: 'warm',
};

export interface CapturedRequests {
  startRequests: number;
  answerRequests: { fragranceId: string; body: any }[];
  evaluateRequests: string[];
  finalizeRequests: string[];
  guestRequests: { body: any }[];
  guestRequestUrls: string[];
}

export function mockAnonymousBackend(page: Page): CapturedRequests {
  const captured: CapturedRequests = {
    startRequests: 0,
    answerRequests: [],
    evaluateRequests: [],
    finalizeRequests: [],
    guestRequests: [],
    guestRequestUrls: [],
  };
  const json = (body: unknown) => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

  page.route(API_ORIGIN + '/fragrances/quiz/session/start', (route) => {
    captured.startRequests += 1;
    route.fulfill(json(MOCK_QUIZ_START));
  });
  page.route(API_ORIGIN + '/fragrances/quiz/session/*/answer', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').slice(-2)[0] ?? '';
    captured.answerRequests.push({ fragranceId: id, body: route.request().postDataJSON() ?? {} });
    route.fulfill(json({ status: 'success', data: { accepted: true } }));
  });
  page.route(API_ORIGIN + '/fragrances/quiz/session/*/evaluate', (route) => {
    captured.evaluateRequests.push(route.request().url());
    route.fulfill(json({
      status: 'success',
      data: {
        confidence_score: 0.8,
        confidence_band: 'high',
        extension_required: false,
        additional_questions_target: 0,
        stop_reason: 'confidence_reached',
      },
    }));
  });
  page.route(API_ORIGIN + '/fragrances/quiz/session/*/guest-finalize', (route) => {
    captured.finalizeRequests.push(route.request().url());
    route.fulfill(json({ status: 'success', data: { accepted: true } }));
  });
  page.route(API_ORIGIN + '/fragrances/quiz/session/*/next-questions*', (route) => {
    route.fulfill(json({ status: 'success', data: { questions: [] } }));
  });
  page.route(API_ORIGIN + '/recommendations/guest', (route) => {
    captured.guestRequests.push({ body: route.request().postDataJSON() ?? {} });
    captured.guestRequestUrls.push(route.request().url());
    route.fulfill(json(MOCK_RECOMMENDATIONS));
  });
  page.route(API_ORIGIN + '/fragrances/frag_rec_*', (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    const id = path.split('/').pop() ?? '';
    const match = MOCK_RECOMMENDATIONS_DATA.find((r) => r.id === id);
    if (match) {
      route.fulfill(json({
        status: 'success',
        data: {
          ...match,
          year: 2023,
          concentration: 'EDP',
          gender_label: 'Unisex',
          description: 'A demo fragrance used by the anonymous-flow test.',
          middle_notes: ['Iris', 'Vetiver'],
          base_notes: ['Musk'],
          accords: match.top_accords,
        },
      }));
    } else {
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ status: 'error', detail: 'Fragrance not found' }) });
    }
  });
  page.route(API_ORIGIN + '/fragrances/catalog*', (route) => {
    const url = new URL(route.request().url());
    const family = url.searchParams.get('family');
    if (family) {
      const items = [MOCK_FAMILY_CATALOG_EXTRA, ...MOCK_RECOMMENDATIONS_DATA].filter(
        (item) => item.family === family || item.top_accords.includes(family),
      );
      route.fulfill(json({
        status: 'success',
        data: { items, total: items.length, limit: 200, offset: 0 },
      }));
      return;
    }
    route.fulfill(json({
      status: 'success',
      data: { items: MOCK_RECOMMENDATIONS_DATA, total: 3, limit: 20, offset: 0 },
    }));
  });

  return captured;
}
