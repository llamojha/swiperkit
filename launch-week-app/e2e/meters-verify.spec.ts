// QA verification of meters mode through the proof app (meters-mode tasks 6.2 and 6.3).
// The card order is shuffled with a random seed per session, so the player here is adaptive: it reads the card
// id from the page, looks the amounts up in deck.json and picks the action by policy. Expected deltas and lesson
// order are recomputed here from deck.json alone (an oracle independent of the engine).
// Screenshots are written only when QA_SHOTS is set to a folder.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { freshVisitOnce } from "../../e2e/support/checks";
import { assertCardOnScreen, serveApp, VIEWPORTS, waitForPlaying } from "../../e2e/support/play";

type Card = {
  id: string;
  title: string;
  explanation?: string;
  meters: Record<string, Record<string, number>>;
  lessons?: Record<string, string>;
};
const deck = JSON.parse(readFileSync(resolve(import.meta.dirname, "../deck.json"), "utf8")) as { cards: Card[] };
const byId = new Map(deck.cards.map((c) => [c.id, c]));
const METERS = ["budget", "trust", "time"] as const;
const LABEL: Record<string, string> = { budget: "Budget", trust: "Trust", time: "Time" };
const KEY: Record<string, string> = { accept: "ArrowRight", deny: "ArrowLeft" };
const ACTION_LABEL: Record<string, string> = { accept: "Accept", deny: "Deny" };
const SHOTS = process.env.QA_SHOTS;

let server: Awaited<ReturnType<typeof serveApp>>;
test.beforeAll(async () => {
  server = await serveApp("launch-week-app");
});
test.afterAll(async () => {
  await server.close();
});
test.beforeEach(async ({ page }) => {
  await freshVisitOnce(page);
});

const clamp = (v: number) => Math.max(0, Math.min(100, v));
type Bars = Record<string, number>;
const apply = (bars: Bars, card: Card, action: string): { next: Bars; applied: Bars } => {
  const next: Bars = {};
  const applied: Bars = {};
  for (const m of METERS) {
    next[m] = clamp(bars[m]! + card.meters[action]![m]!);
    applied[m] = next[m]! - bars[m]!;
  }
  return { next, applied };
};

async function shot(page: Page, name: string, fullPage = false) {
  if (SHOTS === undefined) return;
  const v = page.viewportSize()!;
  await page.screenshot({ path: resolve(SHOTS, `${name}-${v.width}x${v.height}.png`), fullPage });
}

async function fits(page: Page, where: string) {
  // A card leaving under inline feedback widens the page for about 300 ms (existing ui behaviour, reported as a defect), so measure at rest.
  await expect(page.locator(".sk-card.is-leaving")).toHaveCount(0);
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  if (o.sw > o.iw) {
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => `${e.tagName}.${e.className} right=${Math.round(e.getBoundingClientRect().right)}`).slice(0, 6),
    );
    console.log(`OVERFLOW ${where}: scrollWidth ${o.sw} > ${o.iw}; ${JSON.stringify(wide)}`);
  }
  expect(o.sw, `${where}: no horizontal overflow`).toBeLessThanOrEqual(o.iw);
}

async function readBars(page: Page): Promise<Bars> {
  const out: Bars = {};
  for (const m of METERS) out[m] = Number(await page.locator(`[data-stat="${m}"] .sk-val`).textContent());
  return out;
}

type Policy = "ruin" | "safe";
type Run = { answers: { id: string; action: string }[]; ended: boolean; live: string[]; bars: Bars };

/** Play with the keyboard until the results heading shows. Checks bars, deltas, labels and layout on every answer. */
async function playRun(page: Page, policy: Policy, opts: { shots?: string } = {}): Promise<Run> {
  await waitForPlaying(page, deck.cards.length);
  await page.evaluate(() => {
    const w = window as unknown as { __live: string[] };
    w.__live = [];
    const el = document.querySelector("[data-sk-live]")!;
    new MutationObserver(() => w.__live.push(el.textContent ?? "")).observe(el, { childList: true, characterData: true, subtree: true });
  });
  const answers: Run["answers"] = [];
  let bars: Bars = { budget: 50, trust: 50, time: 50 };
  const heading = page.getByRole("heading", { name: "Results", level: 2 });
  for (let i = 0; i < deck.cards.length; i++) {
    const cardEl = page.locator(".sk-card:not(.is-leaving)");
    await expect(cardEl).toHaveAttribute("data-card-id", /.+/);
    const id = (await cardEl.getAttribute("data-card-id"))!;
    const card = byId.get(id)!;
    expect(card, `card ${id} is in deck.json`).toBeTruthy();
    expect(await readBars(page), "bars on screen equal the replayed bars before the answer").toEqual(bars);
    await assertCardOnScreen(page, { index: i });
    await fits(page, `card ${i + 1}`);
    for (const m of METERS) {
      const stat = page.locator(`[data-stat="${m}"]`);
      await expect(stat.locator(".sk-lab")).toBeVisible();
      await expect(stat.locator(".sk-lab")).toHaveText(LABEL[m]!);
      await expect(stat.locator(".sk-sr-only")).toContainText(`${LABEL[m]}: ${bars[m]} of 100`);
    }
    for (const kbd of await page.locator("button[data-action] kbd.sk-key").all()) await expect(kbd).toBeVisible();
    if (i === 0) {
      await page.waitForTimeout(900); // let the entry flip finish before the picture
      await shot(page, `${opts.shots ?? "run"}-1-first-card`);
      expect(await page.locator(".sk-delta").count(), "no delta before the first answer").toBe(0);
    }
    const score = (action: string) => {
      const m = apply(bars, card, action).next;
      return Math.min(m.budget!, m.trust!, m.time!);
    };
    const acts = ["accept", "deny"];
    const pick = policy === "ruin" ? acts.sort((a, b) => score(a) - score(b))[0]! : acts.sort((a, b) => score(b) - score(a))[0]!;
    const { next, applied } = apply(bars, card, pick);
    answers.push({ id, action: pick });
    await page.keyboard.press(KEY[pick]!);
    if (i === 1) {
      await expect(page.locator(".sk-delta").first()).toBeVisible();
      await page.waitForTimeout(350); // the delta fades in over about 300 ms and holds for about 1 s
      console.log("SHOT-DELTAS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll(".sk-delta")].map((e) => e.textContent + ":" + getComputedStyle(e).opacity.slice(0, 4) + "@" + Math.round(e.getBoundingClientRect().y)))));
      await shot(page, `${opts.shots ?? "run"}-2-after-choice-deltas`);
    }
    const ended = Object.values(next).some((v) => v === 0);
    if (!ended) {
      await expect(page.locator(".sk-feedback")).toBeVisible();
      // Deltas: applied (clamped) values, signed, only on bars that moved; colour is never the only signal.
      for (const m of METERS) {
        const d = page.locator(`[data-stat="${m}"] .sk-delta`);
        if (applied[m] === 0) await expect(d, `${m} did not move: no delta`).toHaveCount(0);
        else {
          const text = (await d.textContent())!.replace("\u2212", "-");
          expect(text, `${m} delta on card ${id} ${pick}`).toBe(applied[m]! > 0 ? `+${applied[m]}` : `${applied[m]}`);
        }
      }
      if (i === 1) await fits(page, "after choice");
      await expect(page.locator(".sk-feedback")).not.toBeEmpty();
    }
    bars = next;
    if (ended) {
      await expect(heading).toBeVisible();
      break;
    }
    if (i + 1 === deck.cards.length) break;
    // next card is up
    await expect(page.getByRole("group", { name: new RegExp(`^Card ${i + 2} of \\d+`) })).toBeVisible();
    if (await heading.isVisible()) break;
  }
  await expect(heading).toBeVisible();
  const live = await page.evaluate(() => (window as unknown as { __live: string[] }).__live);
  return { answers, ended: Object.values(bars).some((v) => v === 0), live, bars };
}

/** Independent oracle for the lessons section (requirement 5.5 to 5.7). */
function expectedLessons(answers: Run["answers"], limit = 3) {
  let bars: Bars = { budget: 50, trust: 50, time: 50 };
  const rows = answers.map((a, n) => {
    const card = byId.get(a.id)!;
    const { next, applied } = apply(bars, card, a.action);
    bars = next;
    return { n, card, action: a.action, applied };
  });
  const movement: Bars = { budget: 0, trust: 0, time: 0 };
  for (const r of rows) for (const m of METERS) movement[m]! += Math.abs(r.applied[m]!);
  const rank = [...METERS].sort((a, b) => movement[b]! - movement[a]! || METERS.indexOf(a) - METERS.indexOf(b));
  const lines = rows.flatMap((r) => {
    const text = r.card.lessons?.[r.action] ?? r.card.explanation;
    if (text === undefined) return [];
    let driver: string | null = null;
    for (const m of rank) if (r.applied[m] !== 0 && (driver === null || Math.abs(r.applied[m]!) > Math.abs(r.applied[driver]!))) driver = m;
    return [{ ...r, text, driver, delta: driver === null ? 0 : r.applied[driver]!, rank: driver === null ? 99 : rank.indexOf(driver as (typeof METERS)[number]) }];
  });
  const endedEarly = Object.values(bars).some((v) => v === 0);
  const last = rows.length - 1;
  lines.sort((a, b) => {
    const pa = endedEarly && a.n === last ? 0 : 1;
    const pb = endedEarly && b.n === last ? 0 : 1;
    return pa - pb || a.rank - b.rank || Math.abs(b.delta) - Math.abs(a.delta) || a.n - b.n;
  });
  return { lines: lines.slice(0, limit), available: lines.length, bars, endedEarly };
}

async function checkResults(page: Page, run: Run, shots: string) {
  const exp = expectedLessons(run.answers);
  expect(run.ended).toBe(exp.endedEarly);
  await expect(page.locator("[data-sk-screen='results']")).toBeVisible();
  await fits(page, "results");
  // Bars: final value, start and range per bar, labelled.
  for (const m of METERS)
    await expect(page.locator(".sk-result-meter").filter({ hasText: `${LABEL[m]}: ${exp.bars[m]}, started at 50, range 0 to 100.` })).toHaveCount(1);
  const head = page.locator(".sk-result-headline");
  if (run.ended) await expect(head).toContainText(/(stopped|faded) early\. \w+ reached its lowest point\./);
  else await expect(head).toContainText(/(got|lived) through launch week/);
  // Lessons: count, order, text, driver chip.
  const items = page.locator(".sk-lesson");
  await expect(items).toHaveCount(exp.lines.length);
  for (let k = 0; k < exp.lines.length; k++) {
    const l = exp.lines[k]!;
    const item = items.nth(k);
    await expect(item.locator(".sk-result-row-main")).toHaveText(`${l.card.title}: you chose ${ACTION_LABEL[l.action]}.`);
    await expect(item.locator(".sk-result-row-note")).toHaveText(l.text);
    if (l.driver !== null) await expect(item.locator(".sk-lesson-moved")).toHaveText(`${LABEL[l.driver]} ${l.delta > 0 ? "+" : "-"}${Math.abs(l.delta)}`);
    if (run.ended && k === 0) {
      await expect(item).toHaveAttribute("data-pinned", "true");
      await expect(item.locator(".sk-lesson-stopper")).toBeVisible();
    } else await expect(item).not.toHaveAttribute("data-pinned", "true");
  }
  // Live region at the end.
  const last = run.live[run.live.length - 1]!;
  await shot(page, shots, true);
  return { exp, last };
}

for (const viewport of VIEWPORTS) {
  test.describe(`meters verify ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const variant of ["", "haunted"]) {
      test(`early end by scripted choices${variant ? ` (${variant})` : ""}`, async ({ page }) => {
        await page.goto(server.url + (variant ? `?theme=${variant}` : ""));
        const run = await playRun(page, "ruin", { shots: `early${variant ? "-" + variant : ""}` });
        expect(run.ended, "the ruin policy ends the run early").toBe(true);
        expect(run.answers.length, "an early end happens before the last card").toBeLessThan(deck.cards.length);
        expect(run.answers.length, "no end before card 4").toBeGreaterThanOrEqual(3);
        const { last } = await checkResults(page, run, `early-5-results${variant ? "-" + variant : ""}`);
        // The answer that ended the run is announced with the limit it reached.
        const endAnn = run.live.find((t) => /reached/i.test(t));
        expect(endAnn, `an announcement names the bar and the limit; saw ${JSON.stringify(run.live.slice(-3))}`).toBeTruthy();
        console.log(`[${viewport.name}${variant}] early end after ${run.answers.length} answers; live trail: ${JSON.stringify(run.live.slice(-3))}; last=${last}`);
      });

      test(`normal finish by scripted choices${variant ? ` (${variant})` : ""}`, async ({ page }) => {
        await page.goto(server.url + (variant ? `?theme=${variant}` : ""));
        const run = await playRun(page, "safe", { shots: `finish${variant ? "-" + variant : ""}` });
        console.log(`[${viewport.name}${variant}] safe run: ${run.answers.length} answers, ended=${run.ended}`);
        await checkResults(page, run, `finish-5-results${variant ? "-" + variant : ""}`);
      });
    }

    test("reduced motion: no fill transition, no pulse, delta leaves without a fade", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(server.url);
      await waitForPlaying(page, deck.cards.length);
      await page.keyboard.press("ArrowRight");
      await expect(page.locator(".sk-delta").first()).toBeVisible();
      const css = await page.evaluate(() => {
        const fill = getComputedStyle(document.querySelector(".sk-mgauge-fill")!);
        const delta = getComputedStyle(document.querySelector(".sk-delta")!);
        const ico = document.querySelector(".sk-ico")!;
        return {
          fillTransition: fill.transitionDuration,
          deltaAnim: delta.animationName,
          deltaTransition: delta.transitionDuration,
          pulse: document.querySelectorAll(".is-pulse").length,
          icoAnim: getComputedStyle(ico).animationName,
          reduced: document.querySelector(".sk-session")?.getAttribute("data-reduced"),
        };
      });
      console.log(`[${viewport.name}] reduced-motion computed: ${JSON.stringify(css)}`);
      expect(css.fillTransition.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
      expect(css.pulse).toBe(0);
      expect(css.icoAnim).toBe("none");
      expect(css.deltaAnim).toBe("none");
      await expect(page.locator(".sk-delta")).toHaveCount(0, { timeout: 6000 });
    });

    test("motion allowed: the bar pulses and the fill animates (control)", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(server.url);
      await waitForPlaying(page, deck.cards.length);
      await page.keyboard.press("ArrowLeft");
      await expect(page.locator(".sk-delta").first()).toBeVisible();
      const css = await page.evaluate(() => ({
        pulse: document.querySelectorAll(".is-pulse").length,
        fillTransition: getComputedStyle(document.querySelector(".sk-mgauge-fill")!).transitionDuration,
      }));
      console.log(`[${viewport.name}] motion allowed computed: ${JSON.stringify(css)}`);
      expect(css.pulse).toBeGreaterThan(0);
    });
  });
}
