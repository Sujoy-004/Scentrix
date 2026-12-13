import { test as base, expect, type Page } from '@playwright/test';
import { mockAnonymousBackend } from './mocks/anonymousBackend';

interface ApiFixtures {
  apiMockedPage: Page;
}

/**
 * Shared fixtures for the current anonymous product contract.
 *
 * The former authenticatedPage fixture (fake auth_token/user_id seeded into
 * localStorage and cookies) was removed: login, registration, profile and
 * wishlist surfaces no longer exist, so seeding fake auth proved nothing.
 */
export const test = base.extend<ApiFixtures>({
  apiMockedPage: async ({ page }, use) => {
    // Pre-accept the cookie banner so it cannot intercept clicks mid-test.
    await page.addInitScript(() => {
      localStorage.setItem(
        'scentrix_cookie_consent',
        JSON.stringify({ state: 'accepted', timestamp: Date.now(), prefs: { analytics: true, marketing: true } }),
      );
    });
    mockAnonymousBackend(page);
    await page.goto('/');
    await use(page);
  },
});

export { expect };
