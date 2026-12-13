import { test, expect } from '@playwright/test';
import { API_ORIGIN, MOCK_QUIZ_START, MOCK_RECOMMENDATIONS_DATA, mockAnonymousBackend } from '../mocks/anonymousBackend';

/**
 * Anonymous demo flow — guardrails for the current Scentrix product.
 *
 * Asserts:
 *  - no public route redirects to a login/auth route (login surface removed)
 *  - recommended-fragrance cards navigate to a real /fragrances/<id> detail page
 *  - the rating control submits the ACTUAL selected value (Dislike=3,
 *    Neutral=5, Love=9) on the signed 1-10 scale, never a hardcoded value
 *  - detail pages degrade gracefully on unknown ids
 *  - the quiz slider communicates the 1-4 / 5 / 6-10 zones
 *
 * All mocks are scoped to API_ORIGIN (E2E_API_URL / NEXT_PUBLIC_API_URL,
 * fallback http://localhost:8001) — see tests/mocks/anonymousBackend.ts.
 * This file previously hardcoded http://localhost:8000 while CI serves
 * the isolated backend on :8001, so its routes never matched there.
 */
test.describe('anonymous demo flow', () => {
  test.setTimeout(150_000);

  test('home, quiz, families and recommendations never redirect to auth', async ({ page }) => {
    mockAnonymousBackend(page);
    for (const route of ['/', '/quiz', '/families', '/recommendations']) {
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBeLessThan(400);
      expect(page.url()).not.toContain('/auth/login');
      expect(page.url()).not.toContain('/login');
    }
  });

  // Merged from api-integration.spec.ts (deleted): proves the recommendations
  // page requests data at the serving origin, not a fallback. The page never
  // requests /fragrances/catalog — with anonymous ratings it POSTs
  // /recommendations/guest and renders the response — so wait for that guest
  // request via the captured requests mockAnonymousBackend returns.
  test('guest request hits the serving path and renders mocked items', async ({ page }) => {
    const captured = mockAnonymousBackend(page);
    await page.goto('/recommendations', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => captured.guestRequests.length, { timeout: 60_000, message: 'no guest recommendations request observed' }).toBeGreaterThan(0);
    await expect.poll(() => captured.guestRequestUrls.some((u) => u.includes('/recommendations/guest')), { timeout: 10_000 }).toBe(true);
    expect(captured.guestRequestUrls.every((u) => u.startsWith(API_ORIGIN))).toBe(true);
    await expect(page.getByText(MOCK_RECOMMENDATIONS_DATA[0].name).first()).toBeVisible({ timeout: 15000 });
  });

  test('fragrance cards navigate to the detail page', async ({ page }) => {
    mockAnonymousBackend(page);
    await page.goto('/recommendations', { waitUntil: 'domcontentloaded' });
    const card = page.getByText(MOCK_RECOMMENDATIONS_DATA[0].name).first();
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.waitForURL(/\/fragrances\/frag_rec_a$/, { timeout: 15000 });
    await expect(page.getByRole('heading', { name: MOCK_RECOMMENDATIONS_DATA[0].name })).toBeVisible();
  });

  test('rating control submits the actual selected value (3 / 5 / 9), never a hardcoded 8', async ({ page }) => {
    const captured = mockAnonymousBackend(page);
    await page.goto('/recommendations', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(MOCK_RECOMMENDATIONS_DATA[0].name).first()).toBeVisible({ timeout: 15000 });

    const closeBanner = page.locator('#cookie-accept-all');
    if (await closeBanner.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeBanner.click();
    }

    // Each rating refetches and remounts the card list, so dispatch clicks
    // on the current first matching control via locator.evaluate().
    const waitForGuestRatings = (n: number) =>
      expect
        .poll(() => captured.guestRequests[captured.guestRequests.length - 1]?.body?.ratings?.length ?? 0, { timeout: 15000 })
        .toBe(n);

    await page.getByRole('button', { name: /^Dislike/ }).first().evaluate((btn) => (btn as HTMLButtonElement).click());
    await waitForGuestRatings(1);

    await page.getByRole('button', { name: /^Neutral/ }).first().evaluate((btn) => (btn as HTMLButtonElement).click());
    await waitForGuestRatings(2);

    await page.getByRole('button', { name: /^Love/ }).first().evaluate((btn) => (btn as HTMLButtonElement).click());
    await waitForGuestRatings(3);

    const ratings = captured.guestRequests[captured.guestRequests.length - 1].body.ratings as { fragrance_id: string; rating: number }[];
    const byId = Object.fromEntries(ratings.map((r) => [r.fragrance_id, r.rating]));
    expect(byId).toMatchObject({ frag_rec_a: 3, frag_rec_b: 5, frag_rec_c: 9 });
    expect(Object.values(byId)).not.toContain(8);
  });

  test('unknown fragrance ids render a graceful not-found state', async ({ page }) => {
    // mockAnonymousBackend 404s every non-frag_rec_* detail id.
    mockAnonymousBackend(page);
    await page.goto('/fragrances/does-not-exist', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Fragrance not found/i })).toBeVisible({ timeout: 15000 });
  });

  test('quiz slider communicates the 1-4 / 5 / 6-10 zones', async ({ page }) => {
    mockAnonymousBackend(page);
    await page.goto('/quiz', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('1–4 Dislike')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('5 Neutral')).toBeVisible();
    await expect(page.getByText('6–10 Like')).toBeVisible();
    const slider = page.locator('input[type="range"]').first();
    await expect(slider).toHaveValue('5');
  });

  // The quiz session protocol itself (start/answer/evaluate/finalize),
  // exercised against the mocked serving API at the configured origin.
  test('quiz protocol posts answers and finalizes through the serving contract', async ({ page }) => {
    const captured = mockAnonymousBackend(page);
    await page.goto('/quiz', { waitUntil: 'domcontentloaded' });

    // Session start must reach the configured origin (never production).
    await expect
      .poll(() => captured.startRequests, { timeout: 20000 })
      .toBeGreaterThan(0);

    const slider = page.locator('.elite-rating-range');
    await expect(slider).toBeVisible({ timeout: 20000 });
    const stepCount = page.locator('.step-count');
    const cardTitle = page.locator('h2.frag-name-title');
    const confirmBtn = page.getByRole('button', { name: /Confirm Dimension/i });

    const expectedQuestions = MOCK_QUIZ_START.data.seed_questions;
    for (let i = 0; i < expectedQuestions.length; i++) {
      await expect(stepCount).toContainText(`${i + 1} / ${expectedQuestions.length}`, { timeout: 15000 });
      await expect(cardTitle).toHaveText(expectedQuestions[i].name, { timeout: 15000 });
      await expect(confirmBtn).toBeEnabled({ timeout: 15000 });

      await slider.fill('7');
      await confirmBtn.click();
      await expect
        .poll(() => captured.answerRequests.length, { timeout: 15000 })
        .toBeGreaterThan(i);
    }

    // Last core answer triggers evaluate -> finalize -> success CTA.
    await expect
      .poll(() => captured.evaluateRequests.length, { timeout: 15000 })
      .toBeGreaterThan(0);
    await expect
      .poll(() => captured.finalizeRequests.length, { timeout: 15000 })
      .toBeGreaterThan(0);
    await expect(page.getByRole('button', { name: /View Your Recommendations/i })).toBeVisible({ timeout: 15000 });

    // Every captured quiz call stayed on the configured origin.
    for (const url of [...captured.evaluateRequests, ...captured.finalizeRequests]) {
      expect(url.startsWith(API_ORIGIN)).toBe(true);
    }
  });

  test('rapid double-click on Confirm Dimension submits Question 1 once and completes quiz', async ({ page }) => {
    const captured = mockAnonymousBackend(page);
    await page.goto('/quiz', { waitUntil: 'domcontentloaded' });

    await expect
      .poll(() => captured.startRequests, { timeout: 20000 })
      .toBeGreaterThan(0);

    const slider = page.locator('.elite-rating-range');
    const stepCount = page.locator('.step-count');
    const cardTitle = page.locator('h2.frag-name-title');
    const confirmBtn = page.getByRole('button', { name: /Confirm Dimension/i });
    const expectedQuestions = MOCK_QUIZ_START.data.seed_questions;

    // 1-2. Wait until Question 1 and Confirm Dimension are fully ready.
    await expect(slider).toBeVisible({ timeout: 20000 });
    await expect(stepCount).toContainText(`1 / ${expectedQuestions.length}`, { timeout: 15000 });
    await expect(cardTitle).toHaveText(expectedQuestions[0].name, { timeout: 15000 });
    await expect(confirmBtn).toBeVisible({ timeout: 15000 });
    await expect(confirmBtn).toBeEnabled({ timeout: 15000 });

    // 3. Fire two clicks synchronously in the same event cycle before React
    // commits disabled={isTransitioning}, reproducing the pre-lock race.
    await slider.fill('7');
    await confirmBtn.evaluate((btn) => {
      const button = btn as HTMLButtonElement;
      button.click();
      button.click();
    });

    // 4-5. Question 2 renders normally without "Neural link lost", and only
    // Question 1's single answer submission was sent.
    await expect(stepCount).toContainText(`2 / ${expectedQuestions.length}`, { timeout: 15000 });
    await expect(cardTitle).toHaveText(expectedQuestions[1].name, { timeout: 15000 });
    await expect(confirmBtn).toBeEnabled({ timeout: 15000 });
    await expect(page.getByText(/Neural link lost/i)).toHaveCount(0);
    await expect
      .poll(() => captured.answerRequests.length, { timeout: 15000 })
      .toBe(1);
    expect(captured.answerRequests.map((req) => req.body?.fragrance_id)).toEqual([
      expectedQuestions[0].fragrance_id,
    ]);
    expect(captured.evaluateRequests).toHaveLength(0);

    // 6. Complete Question 2 normally.
    await slider.fill('8');
    await confirmBtn.click();

    // 7. Verify answer count, evaluation, finalization, and /recommendations navigation.
    await expect
      .poll(() => captured.answerRequests.length, { timeout: 15000 })
      .toBe(expectedQuestions.length);
    expect(captured.answerRequests.map((req) => req.body?.fragrance_id)).toEqual(
      expectedQuestions.map((q) => q.fragrance_id),
    );
    await expect
      .poll(() => captured.evaluateRequests.length, { timeout: 15000 })
      .toBeGreaterThan(0);
    await expect
      .poll(() => captured.finalizeRequests.length, { timeout: 15000 })
      .toBe(1);
    for (const url of [...captured.evaluateRequests, ...captured.finalizeRequests]) {
      expect(url.startsWith(API_ORIGIN)).toBe(true);
    }

    const ctaButton = page.getByRole('button', { name: /View Your Recommendations/i });
    await expect(ctaButton).toBeVisible({ timeout: 15000 });
    await ctaButton.scrollIntoViewIfNeeded();
    const closeBanner = page.locator('#cookie-accept-all');
    if (await closeBanner.isVisible().catch(() => false)) {
      await closeBanner.click();
    }
    await ctaButton.click();

    await page.waitForURL(/\/recommendations/, { timeout: 15000 });
    await expect
      .poll(() => captured.guestRequests.length, { timeout: 15000 })
      .toBeGreaterThan(0);
    await expect(page.getByText(MOCK_RECOMMENDATIONS_DATA[0].name).first()).toBeVisible({ timeout: 15000 });
  });
});
