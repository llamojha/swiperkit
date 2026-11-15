import { expect, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { startStaticServer } from "./serve.mjs";

const repoRoot = resolve(import.meta.dirname, "../..");

export type ActionSpec = { label: string; key: string };

/** Serve `<appDir>/out` on 127.0.0.1. `appDir` is relative to the repo root (e.g. `templates/next-app`). */
export function serveApp(appDir: string) {
  return startStaticServer(resolve(repoRoot, appDir, "out"));
}

const progress = (page: Page) => page.getByRole("progressbar", { name: "Cards finished" });
const nextButton = (page: Page) => page.getByRole("button", { name: "Next", exact: true });
const resultsHeading = (page: Page) => page.getByRole("heading", { name: "Results", level: 2 });

/** Wait until the session shows the first card (past the loading screen). */
export async function waitForPlaying(page: Page, cardCount: number): Promise<void> {
  await expect(page.locator("[data-sk-screen='playing']")).toBeVisible();
  await expect(progress(page)).toHaveAttribute("aria-valuemax", String(cardCount));
}

/** Phone sizes every app is checked at: the design brief size and the smallest supported screen. */
export const VIEWPORTS = [
  { name: "390x844", width: 390, height: 844 },
  { name: "320x568", width: 320, height: 568 },
] as const;

/** Share of the largest possible card the rendered card must reach, per side. */
const MIN_CARD_SHARE = 0.5;
const SLACK = 1; // sub-pixel rounding

/**
 * Assert the current card and the action buttons are really on screen.
 *
 * jsdom has no layout and key presses work on a zero-size card, so this is the only check that catches a card
 * that renders at 0x0 or off-screen. It asserts:
 * - the card (role group, name "Card N of M: ...") is visible and its box lies fully inside the viewport;
 * - the box is not tiny. The largest card is min(--sk-card-max, viewport width) wide and --sk-card-ratio times
 *   that tall (both tokens are read from the page, so a re-themed card keeps a correct bound). The card must
 *   reach MIN_CARD_SHARE (50%) of that on each side: 170x212 at 390 wide, 160x200 at 320 wide. The card shrinks
 *   to fit short screens, so a stricter bound would flake, while a broken card (0, or a few px) is far below it;
 * - every `button[data-action]` has a box fully inside the viewport.
 * Pass `index` (0-based) to pin the card number during the leave animation, when two cards may exist.
 */
export async function assertCardOnScreen(page: Page, options: { index?: number } = {}): Promise<void> {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("assertCardOnScreen: the page has no viewport size");
  const name = options.index === undefined ? /^Card \d+ of \d+/ : new RegExp(`^Card ${options.index + 1} of \\d+`);
  const card = page.getByRole("group", { name });
  await expect(card, "the current card is visible (a card with a 0x0 box counts as hidden)").toBeVisible();

  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return { max: parseFloat(style.getPropertyValue("--sk-card-max")), ratio: parseFloat(style.getPropertyValue("--sk-card-ratio")) };
  });
  const maxWidth = Math.min(Number.isFinite(tokens.max) ? tokens.max : viewport.width, viewport.width);
  const ratio = Number.isFinite(tokens.ratio) ? tokens.ratio : 1.25;
  const minWidth = Math.floor(maxWidth * MIN_CARD_SHARE);
  const minHeight = Math.floor(maxWidth * ratio * MIN_CARD_SHARE);

  const inside = (b: { x: number; y: number; width: number; height: number }) =>
    b.x >= -SLACK && b.y >= -SLACK && b.x + b.width <= viewport.width + SLACK && b.y + b.height <= viewport.height + SLACK;
  const describe = (b: { x: number; y: number; width: number; height: number }) =>
    `${b.width}x${b.height} at (${b.x}, ${b.y}) in a ${viewport.width}x${viewport.height} viewport`;

  // The box of a card that is still entering is its animated transform (a tilt or scale in flight can read
  // 130x535), so wait for the settled box: poll until it passes, and fail with the last reading if it never does.
  await expect
    .poll(
      async () => {
        const box = await card.boundingBox();
        if (box === null) return "the card has no bounding box";
        if (box.width < minWidth || box.height < minHeight)
          return `card is too small: ${describe(box)}, needs at least ${minWidth}x${minHeight}`;
        if (!inside(box)) return `card is outside the viewport: ${describe(box)}`;
        return "ok";
      },
      { message: "the card settles on screen at a usable size" },
    )
    .toBe("ok");

  const buttons = page.locator("button[data-action]");
  const count = await buttons.count();
  expect(count, "the action buttons exist").toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    const label = (await button.getAttribute("aria-label")) ?? (await button.getAttribute("data-action")) ?? `#${i}`;
    const b = await button.boundingBox();
    expect(b, `action button "${label}" has a bounding box`).not.toBeNull();
    expect(b!.width > 0 && b!.height > 0 && inside(b!), `action button "${label}" is outside the viewport or empty: ${describe(b!)}`).toBe(true);
  }
}

type Step = "results" | "next" | "advanced" | "waiting";

async function readStep(page: Page, answeredBefore: number): Promise<Step> {
  if (await resultsHeading(page).isVisible()) return "results";
  if (await nextButton(page).isVisible()) return "next";
  const now = Number(await progress(page).getAttribute("aria-valuenow"));
  return now > answeredBefore ? "advanced" : "waiting";
}

/**
 * Play every card with the keyboard only and end on the results screen.
 *
 * Action keys are cycled in order, so the run is deterministic whatever the shuffled card order is.
 * When feedback pauses on a Next control, the helper checks that the control has focus and presses Enter.
 * Timing is read from the page, never slept.
 * With `untilResults` the run may end before the last card (a meters run ends when a bar hits its end value):
 * after each answer it waits for either the next card or the results heading, and stops at the results.
 * Without it, behaviour is unchanged: exactly `cardCount` cards are played and each next card is asserted.
 */
export async function playThrough(
  page: Page,
  options: { cardCount: number; keys: readonly string[]; untilResults?: boolean },
): Promise<void> {
  const { cardCount, keys, untilResults = false } = options;
  if (keys.length === 0) throw new Error("playThrough: keys is empty");
  await waitForPlaying(page, cardCount);
  await assertCardOnScreen(page, { index: 0 });

  for (let i = 0; i < cardCount; i++) {
    const key = keys[i % keys.length] as string;
    const answeredBefore = Number(await progress(page).getAttribute("aria-valuenow"));
    // The button for this key is enabled only once the previous card has left and this one answers.
    await expect(page.locator(`button[aria-keyshortcuts="${key}"]`)).toBeEnabled();
    await page.keyboard.press(key);

    // Widened on purpose: the poll callback assigns it, which TypeScript's narrowing cannot see.
    let step = "waiting" as Step;
    await expect
      .poll(async () => (step = await readStep(page, answeredBefore)), { message: `card ${i + 1}: no feedback, next card or results after ${key}` })
      .not.toBe("waiting");

    if (step === "next") {
      await expect(nextButton(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(nextButton(page)).toBeHidden();
    }
    if (untilResults) {
      const nextCard = page.getByRole("group", { name: new RegExp(`^Card ${i + 2} of \\d+`) });
      let where = "waiting" as "results" | "card" | "waiting";
      await expect
        .poll(
          async () => (where = (await resultsHeading(page).isVisible()) ? "results" : (await nextCard.isVisible()) ? "card" : "waiting"),
          { message: `card ${i + 1}: neither the results nor card ${i + 2} appeared` },
        )
        .not.toBe("waiting");
      if (where === "results") break;
      await assertCardOnScreen(page, { index: i + 1 });
      continue;
    }
    // Cards remain: the next card must be on screen too.
    if (i + 1 < cardCount) await assertCardOnScreen(page, { index: i + 1 });
  }
  await expect(resultsHeading(page)).toBeVisible();
  await expect(progress(page)).toHaveCount(0);
}

/** Every action has a button whose accessible name is its label and whose key shortcut is its key. */
export async function assertActionNames(page: Page, actions: readonly ActionSpec[]): Promise<void> {
  for (const action of actions) {
    const button = page.getByRole("button", { name: action.label, exact: true });
    await expect(button, `action button "${action.label}"`).toBeVisible();
    await expect(button).toHaveAttribute("aria-keyshortcuts", action.key);
  }
  await expect(page.locator("button[data-action]")).toHaveCount(actions.length);
}

/**
 * The variant toggle is a named toggle button (name from its label, state from aria-pressed).
 * Pressing it with the keyboard turns the variant on and a second press turns it off.
 *
 * Two attributes carry the variant today: the app shell puts `data-theme-variant` on the app root
 * (`[data-app]`, what the theme CSS keys off) and `<SwipeSession>` puts `data-sk-variant` on its own root
 * (`.sk-session`, what its copy keys off). Both are asserted as the code stands.
 */
export async function assertVariantToggle(page: Page, options: { label: string; variantId: string; appId: string }): Promise<void> {
  const { label, variantId, appId } = options;
  const toggle = page.getByRole("button", { name: label, exact: true });
  const appRoot = page.locator(`[data-app="${appId}"]`);
  const session = page.locator(".sk-session");

  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(appRoot).not.toHaveAttribute("data-theme-variant", /.+/);
  await expect(session).not.toHaveAttribute("data-sk-variant", /.+/);
  const before = await appRoot.evaluate((el) => getComputedStyle(el).getPropertyValue("--sk-color-bg").trim());

  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(appRoot).toHaveAttribute("data-theme-variant", variantId);
  await expect(session).toHaveAttribute("data-sk-variant", variantId);
  // The variant has to change the look, not only set an attribute.
  const after = await appRoot.evaluate((el) => getComputedStyle(el).getPropertyValue("--sk-color-bg").trim());
  expect(after, "variant changes --sk-color-bg").not.toBe(before);

  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(appRoot).not.toHaveAttribute("data-theme-variant", /.+/);
  await expect(session).not.toHaveAttribute("data-sk-variant", /.+/);
}
