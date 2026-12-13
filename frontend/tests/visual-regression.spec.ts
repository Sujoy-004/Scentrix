import { test, expect, type Page } from '@playwright/test';
import { mockAnonymousBackend } from './mocks/anonymousBackend';

/**
 * Visual regression — current routes only, linux baselines.
 *
 * Baselines are committed `-chromium-linux.png` snapshots generated on
 * ubuntu-24.04 (the same OS CI compares on) by the manual
 * visual-snapshots workflow (.github/workflows/visual-snapshots.yml,
 * workflow_dispatch, --update-snapshots), downloaded as the
 * visual-baselines-linux artifact, and reviewed PNG-by-PNG before
 * commit. Local Windows runs (`test:e2e:visual -- --update-snapshots`)
 * only smoke-test determinism on this host; win32 PNGs are never
 * approvable CI baselines (gitignored). Ordinary CI only compares (never
 * --update-snapshots) — see the ubuntu-24.04 visual-regression job in
 * .github/workflows/ci-cd.yml.
 * Test titles + breakpoints must stay stable: renaming either orphans
 * the committed baseline and the next run fails loudly (missing snapshot).
 *
 * Routes covered (x desktop/tablet/mobile = 18 baselines): home,
 * families, family detail (/families/amber), quiz, recommendations,
 * fragrance detail (mocked id frag_rec_a). Deleted routes (login,
 * register, profile, wishlist, search, /fragrances listing,
 * onboarding) are not covered.
 */

const BREAKPOINTS = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 812 },
] as const;

const STABILIZE_CSS = `
  nextjs-portal { display: none !important; }
  .hero-eyebrow > div { opacity: 1 !important; transform: none !important; }
  .scroll-hint { opacity: 1 !important; }
  .scroll-hint > div { height: 40px !important; }
  .scentrix-rich-logo circle { transform: none !important; opacity: 1 !important; }
`;

async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const waitPaint = () =>
      new Promise<void>((resolve) =>
        setTimeout(
          () => requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          35,
        ),
      );
    const step = Math.max(200, Math.floor(window.innerHeight * 0.5));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await waitPaint();
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await waitPaint();

    // Ensure every whileInView section/card has actually triggered and settled
    // before returning to y=0 (where the IntersectionObserver wrapper keeps it visible).
    const revealSelectors =
      'section, .step-card, .elite-family-card, .stat-card-elite, .testimonial-card-elite, .badge-item-elite, .final-cta-container';
    for (const el of document.querySelectorAll(revealSelectors)) {
      if (getComputedStyle(el).opacity !== '1') {
        el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
        const deadline = performance.now() + 3000;
        while (getComputedStyle(el).opacity !== '1' && performance.now() < deadline) {
          await waitPaint();
        }
      }
    }

    window.scrollTo(0, 0);
    await waitPaint();
  });
}

async function freezeHomeVideo(page: Page) {
  await page
    .waitForFunction(
      () => {
        const video = document.querySelector('video');
        return !video || video.readyState >= 2 || video.error !== null;
      },
      null,
      { timeout: 10000 },
    )
    .catch(() => undefined);

  // VideoScrubber lerps currentTime toward targetTime=0 at scrollY=0 via rAF.
  // Wait for that lerp to settle back to frame 0 before pausing so the
  // canvas displays the deterministic t=0 frame instead of an arbitrary mid-scrub frame.
  await page
    .waitForFunction(
      () => {
        const video = document.querySelector('video');
        return !video || video.readyState < 2 || video.currentTime <= 0.02;
      },
      null,
      { timeout: 10000 },
    )
    .catch(() => undefined);

  await page.evaluate(async () => {
    const video = document.querySelector('video');
    if (!video) return;
    video.pause();
    try {
      video.currentTime = 0;
    } catch {
      // Seeking before metadata loads throws in some engines; the
      // paused black canvas is still deterministic.
    }
    if (video.readyState >= 1) {
      await new Promise<void>((resolve) => {
        if (video.currentTime === 0) {
          resolve();
          return;
        }
        video.addEventListener('seeked', () => resolve(), { once: true });
        setTimeout(resolve, 500);
      });
    }
    video.pause();
    window.scrollTo(0, 0);
  });
}

/**
 * Framer-motion drives entrances, stagger sequences, and PageTransition
 * blur filters on requestAnimationFrame / WAAPI, which Playwright's
 * `animations: 'disabled'` does not finish on its own. Wait until all
 * animated sections/cards reach their final opacity, filter, and transform
 * state, finish finite WAAPI animations, and park infinite ones at t=0.
 */
async function settleMotion(page: Page) {
  await page.waitForFunction(
    () => {
      const isIdentityTransform = (t: string) =>
        t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';

      const isSettledFilter = (f: string) => f === 'none' || f === 'blur(0px)';

      const h1 = document.querySelector('h1');
      if (h1) {
        const s = getComputedStyle(h1);
        if (s.opacity !== '1' || !isIdentityTransform(s.transform)) return false;
      }

      const wrapper = document.querySelector('.page-transition-wrapper');
      if (wrapper) {
        const s = getComputedStyle(wrapper);
        if (
          s.opacity !== '1' ||
          !isSettledFilter(s.filter) ||
          !isIdentityTransform(s.transform)
        ) {
          return false;
        }
      }

      const settledSelectors = [
        'section',
        '.step-card',
        '.elite-family-card',
        '.stat-card-elite',
        '.testimonial-card-elite',
        '.badge-item-elite',
        '.final-cta-container',
        '.fragrance-card-elite',
        '.quiz-card',
        '.state-indicator',
        '.recommendations-stats-elite',
        '.mx-auto.max-w-5xl .grid > div',
      ].join(', ');

      for (const el of document.querySelectorAll(settledSelectors)) {
        const s = getComputedStyle(el);
        if (s.opacity !== '1' || !isSettledFilter(s.filter)) return false;
      }

      return true;
    },
    null,
    { timeout: 15000 },
  );

  await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      try {
        const timing = a.effect?.getTiming();
        if (timing && timing.iterations === Infinity) {
          a.pause();
          a.currentTime = 0;
        } else {
          a.finish();
        }
      } catch {
        try {
          a.pause();
        } catch {
          // Animation already finished or removed.
        }
      }
    }
  });
}

async function waitForAssets(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  await page.waitForFunction(
    () => Array.from(document.images).every((img) => img.complete),
    null,
    { timeout: 15000 },
  );

  const brokenImages = await page.evaluate(async () => {
    const broken: string[] = [];
    for (const img of Array.from(document.images)) {
      if (img.naturalWidth === 0) {
        broken.push(img.getAttribute('src') || '<unknown>');
        continue;
      }
      await img.decode().catch(() => undefined);
    }
    return broken;
  });
  expect(brokenImages, 'Broken images detected before capture').toEqual([]);
}

async function capture(
  page: Page,
  url: string,
  name: string,
  marker: () => Promise<void>,
  freezeVideo = false,
) {
  test.setTimeout(180_000);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => Array.isArray((window as unknown as { __next_f?: unknown }).__next_f),
    null,
    { timeout: 15000 },
  );
  await page.addStyleTag({ content: STABILIZE_CSS });
  await marker();
  await scrollThrough(page);
  await marker();
  await waitForAssets(page);
  if (freezeVideo) await freezeHomeVideo(page);
  await settleMotion(page);
  await expect(page).toHaveScreenshot(name, {
    fullPage: true,
    animations: 'disabled',
    maxDiffPixels: 100,
    threshold: 0.2,
    timeout: 30_000,
  });
}

test.describe('Visual regression', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.setTimeout(180_000);
    mockAnonymousBackend(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      // Pre-accept cookie consent so scrollThrough does not trigger the
      // fixed consent banner mid-screenshot across the page content.
      window.localStorage.setItem(
        'scentrix_cookie_consent',
        JSON.stringify({
          state: 'accepted',
          timestamp: 1700000000000,
          prefs: { analytics: true, marketing: true },
        }),
      );

      // Home sections use Framer Motion whileInView with viewport={{ once: false }},
      // which reverts below-the-fold sections to opacity: 0 when scrollThrough
      // returns to y=0. Latch isIntersecting=true once an element enters view
      // during scroll so fullPage captures show the entire rendered page.
      const NativeIO = window.IntersectionObserver;
      if (NativeIO) {
        const revealed = new WeakSet<Element>();
        window.IntersectionObserver = class extends NativeIO {
          constructor(
            callback: IntersectionObserverCallback,
            options?: IntersectionObserverInit,
          ) {
            super((entries, observer) => {
              const patched = entries.map((entry) => {
                if (entry.isIntersecting) {
                  revealed.add(entry.target);
                  return entry;
                }
                if (revealed.has(entry.target)) {
                  return new Proxy(entry, {
                    get(target, prop) {
                      if (prop === 'isIntersecting') return true;
                      if (prop === 'intersectionRatio') {
                        return Math.max(target.intersectionRatio, 0.5);
                      }
                      const value = Reflect.get(target, prop, target);
                      return typeof value === 'function' ? value.bind(target) : value;
                    },
                  });
                }
                return entry;
              });
              callback(patched, observer);
            }, options);
          }
        };
      }
    });
  });

  for (const bp of BREAKPOINTS) {
    test('home ' + bp.name, async ({ page }) => {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await capture(
        page,
        '/',
        'home-' + bp.name + '.png',
        async () => {
          await expect(
            page.getByRole('heading', { name: /Molecular Artistry/ }),
          ).toBeVisible({ timeout: 15000 });
        },
        true,
      );
    });

    test('families ' + bp.name, async ({ page }) => {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await capture(page, '/families', 'families-' + bp.name + '.png', async () => {
        await expect(
          page.getByRole('heading', { name: 'Fragrance Families' }),
        ).toBeVisible({ timeout: 15000 });
        await expect(page.locator('.elite-family-card')).toHaveCount(18, {
          timeout: 15000,
        });
      });
    });

    test('family detail ' + bp.name, async ({ page }) => {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await capture(
        page,
        '/families/amber',
        'family-detail-' + bp.name + '.png',
        async () => {
          await expect(
            page.getByRole('heading', { name: 'Amber', exact: true }),
          ).toBeVisible({ timeout: 15000 });
          await expect(
            page.getByText(/fragrances? in this family/),
          ).toBeVisible({ timeout: 15000 });
          await expect(page.getByText('Amber Noir').first()).toBeVisible({
            timeout: 15000,
          });
        },
      );
    });

    test('quiz ' + bp.name, async ({ page }) => {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await capture(page, '/quiz', 'quiz-' + bp.name + '.png', async () => {
        // Real-content gate: the seeded starting fragrance. The
        // skeleton renders `.quiz-card` too, so that class proves
        // nothing — its absence of this name fails loudly instead.
        await expect(page.locator('.quiz-card')).toBeVisible({ timeout: 30000 });
        await expect(page.getByText('Neroli Solstice').first()).toBeVisible({
          timeout: 30000,
        });
      });
    });

    test('recommendations ' + bp.name, async ({ page }) => {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await capture(
        page,
        '/recommendations',
        'recommendations-' + bp.name + '.png',
        async () => {
          // Mock returns state 2 ("warm"), so the success header is
          // "Your Evolving Selection" (state 0 would be "Popular
          // Fragrances"). The card proves real content, not skeleton.
          await expect(
            page.getByRole('heading', { name: 'Your Evolving Selection' }).first(),
          ).toBeVisible({ timeout: 15000 });
          await expect(page.getByText('Tutti Twilly d Hermes').first()).toBeVisible({
            timeout: 15000,
          });
        },
      );
    });

    test('fragrance detail ' + bp.name, async ({ page }) => {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await capture(
        page,
        '/fragrances/frag_rec_a',
        'fragrance-detail-' + bp.name + '.png',
        async () => {
          await expect(
            page.getByRole('heading', { name: 'Tutti Twilly d Hermes' }),
          ).toBeVisible({ timeout: 15000 });
        },
      );
    });
  }
});
