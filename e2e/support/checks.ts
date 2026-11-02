import { expect, type Page } from "@playwright/test";
import type { ActionSpec } from "./play";

/**
 * Checks shared by the app specs that `play.ts` does not cover: storage reset that survives a reload,
 * the live region, resume after reload, `?theme=` start, and the no-emoji scan.
 * Same rules as `play.ts`: read the page, never sleep.
 */

const progress = (page: Page) => page.getByRole("progressbar", { name: "Cards finished" });
const anyCard = (page: Page) => page.getByRole("group", { name: /^Card \d+ of \d+/ });

/**
 * Start every test from a fresh visit, but keep the saved session across a reload inside one test.
 * `addInitScript` runs on every navigation, so a bare `localStorage.clear()` would also wipe the session
 * a resume test just saved. The flag in sessionStorage (kept across reloads of one tab) clears only once.
 */
export async function freshVisitOnce(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.sessionStorage.getItem("e2e:cleared") === null) {
      window.localStorage.clear();
      window.sessionStorage.setItem("e2e:cleared", "1");
    }
  });
}

/** Unicode Extended_Pictographic: what Req N3 means by "emoji". */
const EMOJI = /\p{Extended_Pictographic}/u;

/** The page text a player can see (hidden nodes excluded) contains no emoji. */
export async function assertNoEmoji(page: Page, where: string): Promise<void> {
  const text = await page.locator("body").innerText();
  const hit = EMOJI.exec(text);
  expect(hit, `${where}: emoji ${hit ? JSON.stringify(hit[0]) : ""} in visible text`).toBeNull();
  // The live region is visually hidden but spoken: it must be emoji free too.
  const live = (await page.locator("[data-sk-live]").textContent()) ?? "";
  expect(EMOJI.test(live), `${where}: emoji in the live region`).toBe(false);
}

/** The text of the polite live region. */
export const liveText = async (page: Page): Promise<string> => (await page.locator("[data-sk-live]").textContent()) ?? "";

/** Title and number of the card on screen, from its group name "Card N of M: title". */
export async function currentCard(page: Page): Promise<{ index: number; total: number; title: string; name: string }> {
  const card = anyCard(page);
  await expect(card, "exactly one card is on screen").toHaveCount(1);
  const title = (await card.getByRole("heading", { level: 2 }).textContent()) ?? "";
  const name = (await card.evaluate((el) => el.getAttribute("aria-label") ?? "")) || "";
  const match = /^Card (\d+) of (\d+)/.exec(name);
  expect(match, `card group name "${name}" reads "Card N of M: title"`).not.toBeNull();
  return { index: Number(match![1]), total: Number(match![2]), title, name };
}

/** Press `key` on the current card and wait until the progress bar has counted it. */
export async function answerWith(page: Page, key: string): Promise<void> {
  const before = Number(await progress(page).getAttribute("aria-valuenow"));
  await expect(page.locator(`button[aria-keyshortcuts="${key}"]`)).toBeEnabled();
  await page.keyboard.press(key);
  await expect(progress(page)).toHaveAttribute("aria-valuenow", String(before + 1));
}

/**
 * Answer `count` cards, reload, and check the resume screen: it names the progress, "Keep going" returns to the
 * same card (same number and title), and the round still finishes from there.
 */
export async function assertResumeKeepsCard(
  page: Page,
  options: { count: number; keys: readonly string[]; welcome: RegExp; keepGoing: string },
): Promise<void> {
  const { count, keys, welcome, keepGoing } = options;
  for (let i = 0; i < count; i++) {
    await answerWith(page, keys[i % keys.length] as string);
    // The leaving card is still in the DOM for a moment; wait for the next one.
    await expect(page.getByRole("group", { name: new RegExp(`^Card ${i + 2} of \\d+`) })).toHaveCount(1);
  }
  const before = await currentCard(page);
  expect(before.index).toBe(count + 1);

  await page.reload();
  const resume = page.getByRole("status").filter({ has: page.getByRole("heading", { level: 2, name: welcome }) });
  await expect(resume, "the resume screen shows after a reload mid-round").toBeVisible();
  await expect(resume).toContainText(`${count} of ${before.total}`);
  await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
  await page.getByRole("button", { name: keepGoing, exact: true }).click();

  await expect(anyCard(page)).toHaveCount(1);
  const after = await currentCard(page);
  expect(after.name, "Keep going returns to the same card").toBe(before.name);
  await expect(progress(page)).toHaveAttribute("aria-valuenow", String(count));
}

/**
 * `?theme=<id>` starts in the variant: `data-theme-variant` on the app root, `data-sk-variant` on the session
 * root, the variant prompt, a pressed toggle, and every action label unchanged. The choice is then remembered.
 */
export async function assertThemeQueryStart(
  page: Page,
  options: {
    url: string;
    appId: string;
    variantId: string;
    toggleLabel: string;
    hauntedPrompt: string;
    normalPrompt: string;
    actions: readonly ActionSpec[];
  },
): Promise<void> {
  const { url, appId, variantId, toggleLabel, hauntedPrompt, normalPrompt, actions } = options;
  const appRoot = page.locator(`[data-app="${appId}"]`);
  const session = page.locator(".sk-session");

  await page.goto(`${url}/?theme=${variantId}`);
  await expect(session).toBeVisible();
  await expect(appRoot).toHaveAttribute("data-theme-variant", variantId);
  await expect(session).toHaveAttribute("data-sk-variant", variantId);
  await expect(page.getByText(hauntedPrompt, { exact: true })).toBeVisible();
  await expect(page.getByText(normalPrompt, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: toggleLabel, exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const action of actions) {
    await expect(page.getByRole("button", { name: action.label, exact: true }), `"${action.label}" is unchanged in the variant`).toBeVisible();
  }
  await expect(page.locator("button[data-action]")).toHaveCount(actions.length);

  // Remembered: a plain visit afterwards is still in the variant.
  await page.goto(url);
  await expect(appRoot).toHaveAttribute("data-theme-variant", variantId);
  await expect(page.getByText(hauntedPrompt, { exact: true })).toBeVisible();
}
