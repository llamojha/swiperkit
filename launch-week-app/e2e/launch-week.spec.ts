// Smoke template for a generated app (app-generator Req 9.2).
// Copy to `<name>-app/e2e/<name>.spec.ts`, then replace every value in the CONFIG block below and
// nothing else. Import paths assume `<name>-app/e2e/`, two folders below the repo root.
// Keep the support imports without a `.ts` extension: `next build` type-checks everything under the app folder,
// including e2e/, and rejects `.ts` import paths there.
// Run: pnpm exec playwright test -c e2e/playwright.config.ts <name>-app/e2e
// The app must be built first (`pnpm build` inside the app folder writes `out/`).
import { expect, test } from "@playwright/test";
import { freshVisitOnce } from "../../e2e/support/checks";
import {
  assertActionNames,
  assertCardOnScreen,
  assertVariantToggle,
  playThrough,
  serveApp,
  VIEWPORTS,
  waitForPlaying,
  type ActionSpec,
} from "../../e2e/support/play";

// ---- CONFIG: fill from the app's swiper.config.ts and deck.json -------------------------------
const APP_DIR = "launch-week-app"; // folder of the app, relative to the repo root, e.g. "recycle-app"
const APP_ID = "launch-week"; // swiper.config.ts app.id
const APP_NAME = "Launch Week"; // swiper.config.ts app.name (the page title)
const CARD_COUNT = 24; // number of cards in deck.json (the progress bar's total)
// "cards" plays every card (classification, preference). "until-results" plays until the results heading
// appears, because a meters run can end before the last card.
const MODE = "until-results" as "cards" | "until-results"; // set the string before `as`
// Every declared action: `label` and `key` exactly as in swiper.config.ts `actions`.
const ACTIONS: ActionSpec[] = [
  { label: "Accept", key: "ArrowRight" },
  { label: "Deny", key: "ArrowLeft" },
];
// Theme variant from swiper.config.ts `theme.variants[0]`; set to null if the app declares none.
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
  await playThrough(page, { cardCount: CARD_COUNT, keys: ACTIONS.map((a) => a.key), untilResults: MODE === "until-results" });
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
      await playThrough(page, { cardCount: CARD_COUNT, keys: ACTIONS.map((a) => a.key), untilResults: MODE === "until-results" });
    });
  });
}
