import { test, expect, type Page } from '@playwright/test';
import { API_ORIGIN } from '../mocks/anonymousBackend';

/**
 * Phase 11 â€” Quiz to Recommendations pipeline (current anonymous contract).
 *
 * Flow under test (StandardQuiz.tsx): answer questions -> last answer calls
 * evaluate -> guestFinalize -> success phase renders the
 * "View Your Recommendations" CTA -> clicking it navigates to
 * /recommendations, which POSTs /recommendations/guest.
 *
 * Requests go to the configured API origin only: in CI that is the isolated
 * local backend (E2E_API_URL=http://localhost:8001, throwaway SQLite), so
 * this test can never mutate production data. route.fetch() forwards to
 * that local backend while capturing evidence. The serving backend may run
 * without optional ML dependencies, so no specific recommendation
 * 'source' (e.g. GraphSAGE) is asserted â€” the contract asserted is the
 * response shape the frontend actually consumes.
 */


async function acceptCookiesIfVisible(page: Page) {
  const acceptBtn = page.locator('#cookie-accept-all');
  if (await acceptBtn.isVisible().catch(() => false)) {
    await acceptBtn.click();
  }
}

test.describe('Phase 11 â€” Quiz-to-Recommendations Pipeline E2E Verification', () => {
  test('quiz completion evaluates, finalizes, CTA navigates, guest recommendations return serving-contract data', async ({ page }, testInfo) => {
    test.setTimeout(180_000);

    const captured: {
      evaluateUrls: string[];
      finalizeUrls: string[];
      guestBodies: any[];
      guestResponses: any[];
      guestRequestUrls: string[];
    } = { evaluateUrls: [], finalizeUrls: [], guestBodies: [], guestResponses: [], guestRequestUrls: [] };

    await page.route(API_ORIGIN + '/recommendations/guest', async (route) => {
      if (route.request().method() === 'POST') {
        captured.guestRequestUrls.push(route.request().url());
        captured.guestBodies.push(route.request().postDataJSON());
        const response = await route.fetch();
        const body = await response.text();
        let parsed: any = null;
        try { parsed = JSON.parse(body); } catch { parsed = null; }
        captured.guestResponses.push(parsed);
        await route.fulfill({ response, body });
      } else {
        await route.continue();
      }
    });
    await page.route(API_ORIGIN + '/fragrances/quiz/session/*/evaluate', async (route) => {
      captured.evaluateUrls.push(route.request().url());
      await route.continue();
    });
    await page.route(API_ORIGIN + '/fragrances/quiz/session/*/guest-finalize', async (route) => {
      captured.finalizeUrls.push(route.request().url());
      await route.continue();
    });

    // 1. Quiz loads.
    await page.goto('/quiz', { waitUntil: 'domcontentloaded' });
    await acceptCookiesIfVisible(page);
    await expect(page.locator('.quiz-card')).toBeVisible({ timeout: 30000 });

    // 2. Answer questions until the success phase offers the CTA.
    //    Question count is server-driven (adaptive protocol); loop on the
    //    CTA instead of assuming a fixed number. An extension prompt, if
    //    shown, is declined via its real "See Results" control.
    const cta = page.getByRole('button', { name: /View Your Recommendations/i });
    const decline = page.getByRole('button', { name: /See Results/i });
    const slider = page.locator('.elite-rating-range');
    const stepCount = page.locator('.step-count');
    const cardTitle = page.locator('h2.frag-name-title');
    const confirmBtn = page.getByRole('button', { name: /Confirm Dimension/i });
    // Synchronize on actual step/card identity and button enabled state instead
    // of slider disappearance (AnimatePresence keeps a slider in the DOM across
    // exit->enter within one frame).
    const deadline = Date.now() + 120_000;
    let answered = 0;
    while (Date.now() < deadline && answered < 24) {
      if (await cta.isVisible().catch(() => false)) break;
      if (await decline.isVisible().catch(() => false)) {
        await acceptCookiesIfVisible(page);
        await decline.click();
        continue;
      }
      if (!(await slider.isVisible().catch(() => false))) {
        await page.waitForTimeout(250);
        continue;
      }
      const prevStep = (await stepCount.textContent().catch(() => ''))?.trim() ?? '';
      const prevTitle = (await cardTitle.textContent().catch(() => ''))?.trim() ?? '';
      try {
        await slider.fill('7', { timeout: 5000 });
      } catch {
        continue; // success phase unmounted the slider mid-fill; loop re-checks CTA
      }
      await acceptCookiesIfVisible(page);
      await confirmBtn.click({ timeout: 10000 });
      answered++;
      const clickedAt = Date.now();
      await expect
        .poll(
          async () => {
            if (await cta.isVisible().catch(() => false)) return 'cta';
            if (await decline.isVisible().catch(() => false)) return 'decline';
            // Bail out immediately when the card unmounts during loading/success so
            // textContent() never blocks 30s waiting for a detached step counter.
            if (!(await stepCount.isVisible().catch(() => false))) return null;
            const curStep = (await stepCount.textContent({ timeout: 250 }).catch(() => ''))?.trim() ?? '';
            const curTitle = (await cardTitle.textContent({ timeout: 250 }).catch(() => ''))?.trim() ?? '';
            const enabled = await confirmBtn.isEnabled({ timeout: 250 }).catch(() => false);
            if (!enabled || !curStep || curStep === prevStep) return null;
            if ((curTitle && curTitle !== prevTitle) || Date.now() - clickedAt >= 800) {
              return 'next-card';
            }
            return null;
          },
          { timeout: 15_000, message: `Quiz did not advance past "${prevStep}" (${prevTitle})` },
        )
        .not.toBeNull();
    }
    console.log(`Quiz driving done: answered=${answered}`);
    await expect(cta).toBeVisible({ timeout: 30000 });
    console.log('Success phase CTA visible after quiz completion');

    // 3. Evaluation + guest finalization actually happened, on-origin.
    await expect.poll(() => captured.evaluateUrls.length, { timeout: 15000 }).toBeGreaterThan(0);
    await expect.poll(() => captured.finalizeUrls.length, { timeout: 15000 }).toBeGreaterThan(0);
    for (const u of [...captured.evaluateUrls, ...captured.finalizeUrls]) {
      expect(u.startsWith(API_ORIGIN)).toBe(true);
    }

    // 4. Click the CTA: navigation to /recommendations is explicit. The
    //    cookie banner mounts only after a scroll (Playwright scrolls the
    //    CTA into view) and then intercepts the click, so dismiss it first.
    await acceptCookiesIfVisible(page);
    await cta.click();
    await page.waitForURL(/\/recommendations$/, { timeout: 30000 });
    console.log('Navigated to recommendations after CTA click:', page.url());

    // 5. Guest recommendations request fires with the computed profile.
    await expect.poll(() => captured.guestBodies.length, { timeout: 30000 }).toBeGreaterThan(0);
    for (const u of captured.guestRequestUrls) {
      expect(u.startsWith(API_ORIGIN)).toBe(true);
    }
    const body = captured.guestBodies[captured.guestBodies.length - 1];
    expect(Array.isArray(body.ratings)).toBe(true);
    expect(body.ratings.length).toBeGreaterThan(0);
    for (const r of body.ratings) {
      expect(typeof r.fragrance_id).toBe('string');
      expect(r.rating).toBeGreaterThanOrEqual(1);
      expect(r.rating).toBeLessThanOrEqual(10);
    }
    expect(body.quiz_confidence).toBeTruthy();
    expect(Object.keys(body.quiz_confidence).length).toBeGreaterThan(0);
    for (const v of Object.values(body.quiz_confidence) as number[]) {
      expect(typeof v).toBe('number');
      expect(Number.isFinite(v)).toBe(true);
    }

    // 6. Serving-contract response: { status, data: [...] } with the fields
    //    the recommendations page consumes. Source/engine is deliberately
    //    not asserted (ML is optional in the serving backend).
    await expect.poll(() => captured.guestResponses.filter(Boolean).length, { timeout: 15000 }).toBeGreaterThan(0);
    const resp = captured.guestResponses.find((r) => r && Array.isArray(r.data) && r.data.length > 0);
    expect(resp, 'guest recommendations response with non-empty data[]').toBeTruthy();
    for (const item of resp.data) {
      expect(typeof item.id).toBe('string');
      expect(typeof item.name).toBe('string');
      if (item.match_score !== undefined) {
        expect(item.match_score).toBeGreaterThanOrEqual(0);
        expect(item.match_score).toBeLessThanOrEqual(100);
      }
    }

    // 7. Recommendations render in the page (no vacuous body check).
    await expect(page.locator('.fragrance-card-elite, article').first()).toBeVisible({ timeout: 30000 });

    await page.screenshot({ path: await testInfo.outputPath('quiz_to_recommendations.png'), fullPage: true });
    console.log('Phase 11 evidence:', JSON.stringify({
      evaluate: captured.evaluateUrls.length,
      finalize: captured.finalizeUrls.length,
      guestRequests: captured.guestBodies.length,
      firstRec: resp.data[0],
    }, null, 2));
  });
});
