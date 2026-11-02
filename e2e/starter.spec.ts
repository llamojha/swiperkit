// The smoke template (e2e/templates/app-smoke.spec.ts) filled in for templates/next-app.
// It proves the template plays end to end. Build first: pnpm --filter starter-app build
// Run: pnpm exec playwright test -c e2e/playwright.config.ts e2e/starter.spec.ts
import { expect, test } from "@playwright/test";
import { freshVisitOnce } from "./support/checks.ts";
import { assertActionNames, assertCardOnScreen, assertVariantToggle, playThrough, serveApp, VIEWPORTS, waitForPlaying, type ActionSpec } from "./support/play.ts";

// ---- CONFIG: from templates/next-app/swiper.config.ts and deck.json ----------------------------
const APP_DIR = "templates/next-app";
const APP_ID = "starter";
const APP_NAME = "Starter";
const CARD_COUNT = 20;
const ACTIONS: ActionSpec[] = [
  { label: "Left choice", key: "ArrowLeft" },
  { label: "Right choice", key: "ArrowRight" },
];
const VARIANT: { id: string; label: string } | null = { id: "haunted", label: "Haunted" };
// -------------------------------------------------------------------------------------------------

let server: Awaited<ReturnType<typeof serveApp>>;

test.beforeAll(async () => {
  server = await serveApp(APP_DIR);
});
test.afterAll(async () => {
  await server.close();
});
test.beforeEach(async ({ page }) => {
  // Each test starts a fresh visit: no saved session, no remembered variant. Cleared once per tab, so a reload
  // inside a test (resume) keeps what the test saved.
  await freshVisitOnce(page);
  await page.goto(server.url);
});

test(`${APP_NAME}: plays every card with the keyboard and reaches the results`, async ({ page }) => {
  await expect(page).toHaveTitle(APP_NAME);
  await playThrough(page, { cardCount: CARD_COUNT, keys: ACTIONS.map((a) => a.key) });
  await expect(page.getByRole("button", { name: "Play again" })).toBeVisible();
});

test(`${APP_NAME}: every action button has an accessible name`, async ({ page }) => {
  await assertActionNames(page, ACTIONS);
});

test(`${APP_NAME}: the variant toggle has a name and switches the look`, async ({ page }) => {
  test.skip(VARIANT === null, "the app declares no theme variant");
  await assertVariantToggle(page, { label: VARIANT!.label, variantId: VARIANT!.id, appId: APP_ID });
});

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.name} viewport`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test(`${APP_NAME}: the card and the action buttons are on screen`, async ({ page }) => {
      await waitForPlaying(page, CARD_COUNT);
      await assertCardOnScreen(page, { index: 0 });
    });

    test(`${APP_NAME}: plays every card with the card on screen`, async ({ page }) => {
      await playThrough(page, { cardCount: CARD_COUNT, keys: ACTIONS.map((a) => a.key) });
    });
  });
}
