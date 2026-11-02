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
 */
export async function playThrough(page: Page, options: { cardCount: number; keys: readonly string[] }): Promise<void> {
  const { cardCount, keys } = options;
  if (keys.length === 0) throw new Error("playThrough: keys is empty");
  await waitForPlaying(page, cardCount);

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
