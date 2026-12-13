import { test, expect } from '@playwright/test';

/**
 * Landing buttons against the current navigation contract
 * (Navbar Discover/Quiz/Families, Hero Start Discovery / Browse Library /
 * Browse Popular Picks, families Explore More, final CTA Start Your
 * Protocol). Fixed waits replaced with auto-waiting assertions.
 */
test.describe('landing page buttons', () => {
  const cases: { name: string; btn: string; path: string; nav?: boolean }[] = [
    // Navbar cases are scoped to <nav>: a bare /Discover/i search matches the
    // hero "Start Discovery" button first and would navigate to /quiz.
    { name: 'navbar Discover', btn: 'Discover', path: '/recommendations', nav: true },
    { name: 'navbar Quiz', btn: 'Quiz', path: '/quiz', nav: true },
    { name: 'navbar Families', btn: 'Families', path: '/families', nav: true },
    { name: 'hero Start Discovery', btn: 'Start Discovery', path: '/quiz' },
    { name: 'hero Browse Library', btn: 'Browse Library', path: '/families' },
    { name: 'hero Browse Popular Picks', btn: 'Browse Popular Picks', path: '/recommendations' },
    { name: 'families Explore More', btn: 'Explore More', path: '/families' },
    { name: 'final CTA Start Your Protocol', btn: 'Start Your Protocol', path: '/quiz' },
  ];

  for (const c of cases) {
    test(c.name + ' navigates to ' + c.path, async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      const btn = (c.nav ? page.locator('nav').getByRole('button', { name: new RegExp('^' + c.btn + '$', 'i') }) : page.getByRole('button', { name: new RegExp(c.btn, 'i') })).first();
      await btn.scrollIntoViewIfNeeded();
      await expect(btn).toBeVisible();
      await btn.click();
      await page.waitForURL(new RegExp(c.path + '$'), { timeout: 15000 });
    });
  }

  test('cookie banner appears only after scrolling, never blocks first-load CTAs', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    // CookieBanner mounts only after hydration and attaches its scroll
    // listener on mount (frontend/src/components/CookieBanner.tsx checks
    // window.scrollY > 120). A scroll fired before hydration is lost, so
    // wait for the hydration marker, then scroll and poll the real
    // scrollY — never a single-shot scrollTo expectation.
    await expect.poll(async () => page.evaluate(() => Array.isArray((window as unknown as { __next_f?: unknown }).__next_f)), { timeout: 15_000, message: 'page hydration marker never appeared' }).toBe(true);
    // It must NOT be present before any scroll interaction.
    await expect(page.locator('#cookie-consent-banner')).toHaveCount(0);
    // The hero CTA works immediately, without dismissing any banner.
    await expect(page.getByRole('button', { name: /Start Discovery/i })).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(async () => page.evaluate(() => window.scrollY), { timeout: 10_000 }).toBeGreaterThanOrEqual(120);
    await expect(page.locator('#cookie-consent-banner')).toBeVisible({ timeout: 15_000 });
  });

  test('family cards navigate to families page', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const card = page.locator('.elite-family-card').first();
    await expect(card).toBeVisible({ timeout: 20000 });
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.waitForURL(/\/families/, { timeout: 15000 });
  });
});
