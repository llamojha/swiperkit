// FoodSense end-to-end tests (foodsense Req 16, tasks 7.1 to 7.4) against the static export.
// Build first: pnpm --filter foodsense-app build
// Run: pnpm exec playwright test -c e2e/playwright.config.ts foodsense-app/e2e
//
// The first block is e2e/templates/app-smoke.spec.ts filled in. The blocks after it are FoodSense's own checks.
import { expect, test } from "@playwright/test";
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
import {
  answerWith,
  assertNoEmoji,
  assertResumeKeepsCard,
  assertThemeQueryStart,
  currentCard,
  freshVisitOnce,
  liveText,
} from "../../e2e/support/checks";

// ---- CONFIG: from foodsense-app/swiper.config.ts and deck.json -----------------------------------
const APP_DIR = "foodsense-app";
const APP_ID = "foodsense";
const APP_NAME = "FoodSense";
const CARD_COUNT = 20;
const ACTIONS: ActionSpec[] = [
  { label: "Sometimes food", key: "ArrowLeft" },
  { label: "Everyday food", key: "ArrowRight" },
];
// Req 11.5: the toggle reads "Haunted theme" (the variant label plus " theme").
const VARIANT: { id: string; label: string } | null = { id: "haunted", label: "Haunted theme" };
// ---------------------------------------------------------------------------------------------------

const KEYS = ACTIONS.map((a) => a.key);
const PROMPT = "Everyday food or Sometimes food?";
const HAUNTED_PROMPT = "A spooky snack. Everyday food or Sometimes food?";

let server: Awaited<ReturnType<typeof serveApp>>;

test.beforeAll(async () => {
  server = await serveApp(APP_DIR);
});
test.afterAll(async () => {
  await server.close();
});
test.beforeEach(async ({ page }) => {
  // Each test starts a fresh visit (no saved session, no remembered variant) that a reload does not undo.
  await freshVisitOnce(page);
  await page.goto(server.url);
});

// ---- 7.1 (Req 16.1): the keyboard-only play-through ------------------------------------------------

test(`${APP_NAME}: plays all 20 cards with the arrow keys and reaches the results`, async ({ page }) => {
  await expect(page).toHaveTitle(APP_NAME);
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  await expect(page.getByText(/^\d+ \/ 20$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Play again" })).toBeVisible();
  // Req 10.1: the score on screen is within 0 to 20.
  const score = Number(/^(\d+) \/ 20$/.exec((await page.getByText(/^\d+ \/ 20$/).textContent()) ?? "")?.[1]);
  expect(score).toBeGreaterThanOrEqual(0);
  expect(score).toBeLessThanOrEqual(20);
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
  });
}

// ---- 7.2 (Req 16.2): accessible names --------------------------------------------------------------

test(`${APP_NAME}: both action buttons have an accessible name and a key`, async ({ page }) => {
  await assertActionNames(page, ACTIONS);
});

test(`${APP_NAME}: the Haunted toggle has a name and switches the look`, async ({ page }) => {
  await assertVariantToggle(page, { label: VARIANT!.label, variantId: VARIANT!.id, appId: APP_ID });
});

test(`${APP_NAME}: every stat has a name and the card group is named "Card {n} of 20: {title}"`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  const stats = page.getByRole("list", { name: "Your progress" });
  await expect(stats).toBeVisible();
  const items = stats.locator("[data-stat]");
  await expect(items).toHaveCount(3);
  // Score, Streak and Cards left: each stat is a focusable item whose spoken sentence is not empty.
  // Shipped stat copy: "Score: {value} sorted right" (no "foods"; one sentence for every value).
  await expect(items.nth(0)).toHaveText(/^Score: 0 sorted right/);
  await expect(items.nth(1)).toHaveText(/^Streak: \d+/);
  await expect(items.nth(2)).toHaveText(/^Cards left: 20/);

  for (let n = 1; n <= 3; n++) {
    const card = await currentCard(page);
    expect(card.name).toBe(`Card ${n} of 20: ${card.title}`);
    expect(card.title.length).toBeGreaterThan(0);
    await answerWith(page, KEYS[n % KEYS.length] as string);
    await expect(page.getByRole("group", { name: new RegExp(`^Card ${n + 1} of 20: `) })).toHaveCount(1);
  }
});

test(`${APP_NAME}: Why? has an accessible name once an answer is in`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  // Why? belongs to the feedback of an answer, so it is not there before the first one.
  await expect(page.getByRole("button", { name: "Why?", exact: true })).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Why?", exact: true })).toBeVisible();
});

test(`${APP_NAME}: Play again has an accessible name on the results screen`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  await expect(page.getByRole("button", { name: "Play again", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Results", level: 2 })).toBeVisible();
});

// ---- 7.3 (Req 16.3 to 16.5): live region, ?theme=haunted, resume -----------------------------------

test(`${APP_NAME}: after one answer the live region names the card and says correct or not quite`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  expect(await liveText(page)).toBe("");
  const { title } = await currentCard(page);
  await answerWith(page, "ArrowRight");
  await expect.poll(() => liveText(page)).toContain(title);
  expect(await liveText(page)).toMatch(/correct|not quite/i);
});

test(`${APP_NAME}: the results announcement carries the score shown on screen (Req 10.5)`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  const shown = /^(\d+) \/ 20$/.exec((await page.getByText(/^\d+ \/ 20$/).textContent()) ?? "");
  expect(shown, "the results screen shows the score as N / 20").not.toBeNull();
  await expect.poll(() => liveText(page)).toBe(`Results. You sorted ${Number(shown![1])} of ${CARD_COUNT} foods right.`);
});

test(`${APP_NAME}: ?theme=haunted sets both variant attributes and the Haunted prompt, labels unchanged`, async ({ page }) => {
  await expect(page.getByText(PROMPT, { exact: true })).toBeVisible();
  await assertThemeQueryStart(page, {
    url: server.url,
    appId: APP_ID,
    variantId: VARIANT!.id,
    toggleLabel: VARIANT!.label,
    hauntedPrompt: HAUNTED_PROMPT,
    normalPrompt: PROMPT,
    actions: ACTIONS,
  });
});

test(`${APP_NAME}: after a reload mid-round, Keep going returns to the same card`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  await assertResumeKeepsCard(page, { count: 3, keys: KEYS, welcome: /^Welcome back$/, keepGoing: "Keep going" });
  // The round still finishes from the resumed card.
  for (let i = 3; i < CARD_COUNT - 1; i++) await answerWith(page, KEYS[i % KEYS.length] as string);
  await page.keyboard.press(KEYS[(CARD_COUNT - 1) % KEYS.length] as string);
  await expect(page.getByRole("heading", { name: "Results", level: 2 })).toBeVisible();
});

// ---- 7.4 (Req 16.6, N3): no emoji in visible text --------------------------------------------------

test(`${APP_NAME}: no emoji in visible text on any screen`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  await assertNoEmoji(page, "first card");
  await answerWith(page, "ArrowRight");
  await assertNoEmoji(page, "after an answer (feedback)");
  await page.getByRole("button", { name: "Why?", exact: true }).click();
  await assertNoEmoji(page, "Why? open");

  await page.evaluate(() => window.localStorage.clear());
  await page.goto(`${server.url}/?theme=haunted`);
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  await assertNoEmoji(page, "results in the Haunted variant");
});
