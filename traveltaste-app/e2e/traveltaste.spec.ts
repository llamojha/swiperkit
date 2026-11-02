// TravelTaste end-to-end tests (traveltaste Req 16, tasks 7.1 to 7.4) against the static export.
// Build first: pnpm --filter traveltaste-app build
// Run: pnpm exec playwright test -c e2e/playwright.config.ts traveltaste-app/e2e
//
// The first block is e2e/templates/app-smoke.spec.ts filled in. The blocks after it are TravelTaste's own checks.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

// ---- CONFIG: from traveltaste-app/swiper.config.ts and deck.json ----------------------------------
const APP_DIR = "traveltaste-app";
const APP_ID = "traveltaste";
const APP_NAME = "TravelTaste";
const CARD_COUNT = 24;
const ACTIONS: ActionSpec[] = [
  { label: "Not for me", key: "ArrowLeft" },
  { label: "Love it", key: "ArrowRight" },
];
// Req 11.5: the toggle reads "Haunted theme" (the variant label plus " theme"), as in FoodSense.
const VARIANT: { id: string; label: string } | null = { id: "haunted", label: "Haunted theme" };
// ---------------------------------------------------------------------------------------------------

const KEYS = ACTIONS.map((a) => a.key);
const PROMPT = "Would you go?";
const HAUNTED_PROMPT = "Would you haunt it?";
const TRAITS = ["Adventure", "Culture", "Food", "Nature", "Nightlife", "Relaxation"] as const;

type DeckCard = { id: string; title: string; traits: Record<string, number> };
const deck = JSON.parse(readFileSync(resolve(import.meta.dirname, "../deck.json"), "utf8")) as { cards: DeckCard[] };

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

const traitStat = (page: Page, label: string) =>
  page.getByRole("list", { name: "Your travel traits. 50 percent is neutral." }).locator("[data-stat]").filter({ hasText: new RegExp(`^${label}:`) });

// A stat's spoken sentence comes first in its text; the drawn gauge text follows it.
const unseen = (label: string) => new RegExp(`^${label}: not seen yet`);
const seen = (label: string, percent: number) => new RegExp(`^${label}: ${percent} percent\\. 50 percent is neutral\\.`);

// ---- 7.1 (Req 16.1): the keyboard-only play-through ------------------------------------------------

test(`${APP_NAME}: plays all 24 cards with the arrow keys and reaches the results`, async ({ page }) => {
  await expect(page).toHaveTitle(APP_NAME);
  // Loving every card sees every trait, so the six values are all numbers.
  await playThrough(page, { cardCount: CARD_COUNT, keys: ["ArrowRight"] });

  // The traveller type.
  const type = page.getByRole("banner").getByRole("heading", { level: 3 });
  await expect(type).toBeVisible();
  expect(((await type.textContent()) ?? "").trim().length).toBeGreaterThan(0);

  // Six trait values.
  const traits = page.getByRole("region", { name: "Your travel traits" }).getByRole("listitem");
  await expect(traits).toHaveCount(6);
  for (const label of TRAITS) await expect(traits.filter({ hasText: label })).toHaveText(new RegExp(`^\\d+%\\s*${label}$`, "i"));

  // Three places with "% match".
  const places = page.getByRole("region", { name: "Places you may enjoy" }).getByRole("listitem");
  await expect(places).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(places.nth(i)).toContainText(/\d+% match/);

  await expect(page.getByRole("button", { name: "Start again", exact: true })).toBeVisible();
});

test(`${APP_NAME}: plays the round passing and loving in turn`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  await expect(page.getByRole("button", { name: "Start again" })).toBeVisible();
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

test(`${APP_NAME}: every trait stat has a name and the card group is named "Card {n} of 24: {title}"`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  const stats = page.getByRole("list", { name: "Your travel traits. 50 percent is neutral." });
  await expect(stats).toBeVisible();
  await expect(stats.locator("[data-stat]")).toHaveCount(6);
  for (const label of TRAITS) await expect(traitStat(page, label), `${label} stat`).toHaveText(unseen(label));

  for (let n = 1; n <= 3; n++) {
    const card = await currentCard(page);
    expect(card.name).toBe(`Card ${n} of 24: ${card.title}`);
    await answerWith(page, "ArrowRight");
    await expect(page.getByRole("group", { name: new RegExp(`^Card ${n + 1} of 24: `) })).toHaveCount(1);
  }
  // Seen traits switch to the spoken percent sentence.
  await expect(stats.locator("[data-stat]").filter({ hasText: /\d+ percent\. 50 percent is neutral\./ }).first()).toBeVisible();
});

test(`${APP_NAME}: Start again and the share card image have accessible names`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: ["ArrowRight"] });
  await expect(page.getByRole("button", { name: "Start again", exact: true })).toBeVisible();
  const poster = page.getByRole("img", { name: /^Share card preview: / });
  await expect(poster).toBeVisible();
  const type = ((await page.getByRole("banner").getByRole("heading", { level: 3 }).textContent()) ?? "").trim();
  await expect(poster).toHaveAccessibleName(new RegExp(`^Share card preview: ${type}\\. Top traits: .+ \\d+ percent, .+ \\d+ percent, .+ \\d+ percent\\. Try next: .+, \\d+ percent match\\.$`));
});

// ---- 7.3 (Req 16.3, 16.4): the loving rule and the Open Mind ---------------------------------------

/** Req 16.3: with prior 1, scaled weight 1 gives 75%, 0.6667 gives 70% and 0.3333 gives 62% (0.62499, not 0.63). */
const PERCENT_BY_WEIGHT: Record<string, number> = { "1.0000": 75, "0.6667": 70, "0.3333": 62 };
const LOVING_CARD = "Q6014019";
/** `?seed=<uint32>` (app/Game.tsx) fixes the adaptive order. Seed 2 makes `Q6014019` the first card (checked against the build). */
const LOVING_SEED = 2;

/** A fresh visit with the seed that puts the loving card first. */
async function startOnLovingCard(page: Page): Promise<DeckCard> {
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(`${server.url}/?seed=${LOVING_SEED}`);
  await waitForPlaying(page, CARD_COUNT);
  const { title } = await currentCard(page);
  const card = deck.cards.find((c) => c.title === title);
  expect(card, `first card "${title}" is in deck.json`).toBeDefined();
  expect(card!.id, `?seed=${LOVING_SEED} starts on ${LOVING_CARD}`).toBe(LOVING_CARD);
  return card!;
}

test(`${APP_NAME}: loving ${LOVING_CARD} moves its three traits to 75, 70 and 62 percent`, async ({ page }) => {
  const card = await startOnLovingCard(page);
  // Deck weights for this card: adventure 1, culture 0.6667, nature 0.3333.
  expect(card.traits).toEqual({ adventure: 1, culture: 0.6667, nature: 0.3333 });
  const carried = [
    { label: "Adventure", percent: 75 },
    { label: "Culture", percent: 70 },
    { label: "Nature", percent: 62 },
  ];
  // The weight rule table agrees with the numbers above.
  expect(carried.map((t) => PERCENT_BY_WEIGHT[card.traits[t.label.toLowerCase()]!.toFixed(4)])).toEqual([75, 70, 62]);

  // Before: every trait is "--" (not seen yet).
  for (const label of TRAITS) await expect(traitStat(page, label)).toHaveText(unseen(label));

  await answerWith(page, "ArrowRight");

  for (const t of carried) await expect(traitStat(page, t.label), `${t.label} after loving ${card.id}`).toHaveText(seen(t.label, t.percent));
  for (const label of TRAITS.filter((l) => !carried.some((c) => c.label === l)))
    await expect(traitStat(page, label), `${label} is untouched`).toHaveText(unseen(label));

  // The live region names each trait change (today's wording: "Adventure up 25, Culture up 20 and Nature up 12").
  await expect.poll(() => liveText(page)).toContain("Love it");
  const live = await liveText(page);
  for (const t of carried) expect(live, `live region names ${t.label}`).toContain(`${t.label} up ${t.percent - 50}`);
});

test(`${APP_NAME}: passing every card gives The Open Mind`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: ["ArrowLeft"] });
  await expect(page.getByRole("banner").getByRole("heading", { level: 3, name: "The Open Mind" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Share card preview: The Open Mind\./ })).toBeVisible();
});

test(`${APP_NAME}: the results announcement names the traveller type shown on screen (Req 9.7)`, async ({ page }) => {
  await playThrough(page, { cardCount: CARD_COUNT, keys: KEYS });
  const type = ((await page.getByRole("banner").getByRole("heading", { level: 3 }).textContent()) ?? "").trim();
  expect(type.length).toBeGreaterThan(0);
  await expect.poll(() => liveText(page)).toBe(`Results. Your travel style is ${type}.`);
});

// ---- 7.4 (Req 16.5, N3): Haunted, resume, no emoji -------------------------------------------------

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
  // Trait names are unchanged too (Req 11.2).
  for (const label of TRAITS) await expect(traitStat(page, label)).toBeVisible();
});

test(`${APP_NAME}: after a reload mid-round, Keep going returns to the same card`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  await assertResumeKeepsCard(page, { count: 3, keys: KEYS, welcome: /^Pick up where you left off$/, keepGoing: "Keep going" });
  for (let i = 3; i < CARD_COUNT - 1; i++) await answerWith(page, KEYS[i % KEYS.length] as string);
  await page.keyboard.press(KEYS[(CARD_COUNT - 1) % KEYS.length] as string);
  await expect(page.getByRole("heading", { name: "Results", level: 2 })).toBeVisible();
});

test(`${APP_NAME}: no emoji in visible text on any screen`, async ({ page }) => {
  await waitForPlaying(page, CARD_COUNT);
  await assertNoEmoji(page, "first card");
  await answerWith(page, "ArrowRight");
  await assertNoEmoji(page, "after an answer (feedback)");

  await page.evaluate(() => window.localStorage.clear());
  await page.goto(`${server.url}/?theme=haunted`);
  await playThrough(page, { cardCount: CARD_COUNT, keys: ["ArrowRight"] });
  await assertNoEmoji(page, "results in the Haunted variant");
});
