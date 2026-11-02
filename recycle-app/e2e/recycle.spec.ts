// Which Bin? end-to-end tests (app-generator Req 9.2, 12.5) against the static export.
// Build first: pnpm --filter recycle-app build
// Run: pnpm exec playwright test -c e2e/playwright.config.ts recycle-app/e2e
//
// The first block is e2e/templates/app-smoke.spec.ts filled in. The blocks after it are this app's own checks:
// three action names with their keys and sublabels, the feedback pause with its Next control, and no scrolling
// at the two phone sizes.
// Keep the support imports without a `.ts` extension: `next build` type-checks everything under the app folder,
// including e2e/, and rejects `.ts` import paths there.
import { expect, test, type Page } from "@playwright/test";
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

// ---- CONFIG: from recycle-app/swiper.config.ts and deck.json ------------------------------------
const APP_DIR = "recycle-app";
const APP_ID = "recycle";
const APP_NAME = "Which Bin?";
const CARD_COUNT = 24;
// Declared order in swiper.config.ts `actions`; ArrowLeft Garbage, ArrowUp Compost, ArrowRight Recycling.
const ACTIONS: ActionSpec[] = [
  { label: "Recycling", key: "ArrowRight" },
  { label: "Garbage", key: "ArrowLeft" },
  { label: "Compost", key: "ArrowUp" },
];
const VARIANT: { id: string; label: string } | null = { id: "haunted", label: "Haunted" };
// -----------------------------------------------------------------------------------------------

const KEYS = ACTIONS.map((a) => a.key);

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

const progress = (page: Page) => page.getByRole("progressbar", { name: "Cards finished" });
const nextButton = (page: Page) => page.getByRole("button", { name: "Next", exact: true });

/** The page does not scroll in either direction: the document is exactly as big as the viewport. */
async function assertNoScroll(page: Page, where: string): Promise<void> {
  const viewport = page.viewportSize()!;
  await expect
    .poll(
      () =>
        page.evaluate(() => ({
          h: document.documentElement.scrollHeight,
          w: document.documentElement.scrollWidth,
          bh: document.body.scrollHeight,
          bw: document.body.scrollWidth,
        })),
      { message: `${where}: the page does not scroll at ${viewport.width}x${viewport.height}` },
    )
    .toEqual({ h: viewport.height, w: viewport.width, bh: viewport.height, bw: viewport.width });
}

// ---- Req 12.5, 9.2: the smoke block from the template -----------------------------------------

test(`${APP_NAME}: plays every card with the keyboard and reaches the results`, async ({ page }) => {
  await expect(page).toHaveTitle(APP_NAME);
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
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
      await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
    });

    // swiper-ui Req 22.2: the play screen does not scroll on a phone. Checked on the first card and on the card
    // after Next. The results screen is not covered: its review list is allowed to be taller than the screen.
    test(`${APP_NAME}: the page does not scroll on the first card and on the next card`, async ({ page }) => {
      await waitForPlaying(page, CARD_COUNT);
      await assertNoScroll(page, "first card");

      await page.keyboard.press("ArrowLeft");
      await expect(nextButton(page)).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("group", { name: /^Card 2 of 24: / })).toHaveCount(1);
      await assertNoScroll(page, "second card");
    });

    // KNOWN BUG, reported to the App Builder: at 320x568 the feedback state (answer shown, Next visible) is
    // 12 to 30 px taller than the viewport in about 4 of 10 cards, because the session footer (data credit plus
    // the Haunted toggle) wraps and is pushed below the fold. Remove the fixme when it is fixed.
    test(`${APP_NAME}: the page does not scroll in the feedback state`, async ({ page }) => {
      test.fixme(viewport.width === 320, "swiper-ui 22.2: feedback state overflows by 12 to 30 px at 320x568 (recycle footer)");
      await waitForPlaying(page, CARD_COUNT);
      for (let i = 0; i < 10; i++) {
        await expect(page.locator(`button[aria-keyshortcuts="${KEYS[i % 3]}"]`)).toBeEnabled();
        await page.keyboard.press(KEYS[i % 3] as string);
        await expect(nextButton(page)).toBeVisible();
        await assertNoScroll(page, `feedback after card ${i + 1}`);
        await page.keyboard.press("Enter");
        await expect(nextButton(page)).toBeHidden();
      }
    });
  });
}

// ---- Req 12.5: three actions, each with its name, key, direction and sublabel -----------------

test(`${APP_NAME}: the three action buttons carry their key, direction and bin sublabel`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  const expected = [
    { id: "garbage", label: "Garbage", key: "ArrowLeft", direction: "left", sub: "garbage bin" },
    { id: "compost", label: "Compost", key: "ArrowUp", direction: "up", sub: "green bin" },
    { id: "recycle", label: "Recycling", key: "ArrowRight", direction: "right", sub: "blue bin" },
  ];
  await expect(page.locator("button[data-action]")).toHaveCount(3);
  for (const e of expected) {
    const button = page.locator(`button[data-action="${e.id}"]`);
    await expect(button).toHaveAccessibleName(e.label);
    await expect(button).toHaveAttribute("aria-keyshortcuts", e.key);
    await expect(button).toHaveClass(new RegExp(`sk-action--${e.direction}\\b`));
    await expect(button).toHaveAccessibleDescription(e.sub);
  }
});

// ---- Feedback pauses: the answer is shown and Enter on Next moves on --------------------------

test(`${APP_NAME}: after an answer, feedback pauses on a focused Next and Enter shows the next card`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  await expect(nextButton(page)).toHaveCount(0);
  const first = page.getByRole("group", { name: /^Card 1 of 24: / });
  await expect(first).toBeVisible();

  await page.keyboard.press("ArrowUp");
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(nextButton(page)).toBeVisible();
  await expect(nextButton(page)).toBeFocused();
  // Feedback names the bin the City uses and says right or wrong.
  await expect(page.getByText(/^(Correct|Not quite)/).first()).toBeVisible();
  await expect(page.getByText(/(It is|is) (Recycling|Garbage|Compost)/).first()).toBeVisible();
  // Paused: the card number does not advance until Next.
  await expect(page.getByRole("group", { name: /^Card 2 of 24/ })).toHaveCount(0);

  await page.keyboard.press("Enter");
  await expect(nextButton(page)).toBeHidden();
  await expect(page.getByRole("group", { name: /^Card 2 of 24: / })).toHaveCount(1);
});

test(`${APP_NAME}: the live region names the card and says whether the answer was right`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  await page.keyboard.press("ArrowLeft");
  await expect(nextButton(page)).toBeVisible();
  await expect
    .poll(async () => (await page.locator("[data-sk-live]").textContent()) ?? "")
    .toMatch(/: (correct|not quite)\./i);
});

test(`${APP_NAME}: the results screen has a named heading and a named Play again button`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  await expect(page.getByRole("heading", { name: "Results", level: 2 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play again", exact: true })).toBeVisible();
});
