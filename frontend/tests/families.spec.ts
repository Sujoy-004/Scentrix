import { test, expect } from '@playwright/test';

/**
 * Family pages against the current contract (frontend/src/lib/families.ts
 * static list + catalog API for detail pages). Counts now wait via
 * auto-retrying assertions instead of fixed waitForTimeout sleeps.
 */
test.describe('families pages', () => {
  test('landing shows 10 families, cards drill into detail pages', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const cards = page.locator('.elite-family-card');
    await expect(cards.first()).toBeVisible({ timeout: 20000 });
    await expect(cards).toHaveCount(10, { timeout: 20000 });

    await cards.first().click();
    await page.waitForURL(/\/families\/[a-z]+/, { timeout: 15000 });
    expect(page.url()).toMatch(/\/families\/[a-z]+/);
  });

  test('/families shows all 18 families with clickable cards', async ({ page }) => {
    await page.goto('/families', { waitUntil: 'domcontentloaded' });
    const cards = page.locator('.elite-family-card');
    await expect(cards.first()).toBeVisible({ timeout: 20000 });
    await expect(cards).toHaveCount(18, { timeout: 20000 });

    await cards.first().click();
    await page.waitForURL(/\/families\/[a-z]+/, { timeout: 15000 });
    expect(page.url()).toMatch(/\/families\/[a-z]+/);
  });

  test('family detail page loads fragrance cards from the API', async ({ page }) => {
    await page.goto('/families/woody', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/families\/woody$/);
    await expect(page.locator('.family-title')).toContainText('Woody', { timeout: 20000 });

    const cards = page.locator('.fragrance-card-elite');
    await expect(cards.first()).toBeVisible({ timeout: 30000 });

    const famBadge = page.locator('.fragrance-card-elite .rounded-full span').first();
    await expect(famBadge).toContainText(/woody/i, { timeout: 15000 });
  });

  test('all family cards share the page primary accord', async ({ page }) => {
    await page.goto('/families/woody', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.fragrance-card-elite').first()).toBeVisible({ timeout: 30000 });

    const badges = page.locator('.fragrance-card-elite .rounded-full span');
    await expect
      .poll(async () => (await badges.allInnerTexts()).filter(Boolean).length, { timeout: 15000 })
      .toBeGreaterThan(0);

    const texts = await badges.allInnerTexts();
    const clean = texts.map((t) => t.trim().toLowerCase()).filter(Boolean);
    expect(clean.length).toBeGreaterThan(0);
    for (const fam of clean) {
      expect(fam).toContain('woody');
    }
  });

  // Layout-per-row (boundingBox) assertions removed in Layer 2: grid
  // geometry is visual regression (Layer 3), not functional behaviour.

  test('unknown family slug shows not-found state', async ({ page }) => {
    await page.goto('/families/not-a-family', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Family not found/i })).toBeVisible({ timeout: 20000 });
  });
});
