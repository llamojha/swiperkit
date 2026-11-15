// Change numbers above the bars (T9, defect D1): the number must sit in its own slot above the icon, fully visible,
// at 320x568 and 390x844, neutral and Haunted, for 1, 3, 6, 7 and 24 bars. The real page is used: the first
// stat row is cloned to N bars (same markup and classes the StatRow renders) and every bar gets a delta, then the
// delta animation is frozen at its start, middle and end so each frame is measured with real layout.
import { expect, test, type Page } from "@playwright/test";
import { freshVisitOnce } from "../../e2e/support/checks";
import { serveApp, waitForPlaying } from "../../e2e/support/play";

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

const SIZES = [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
];
const COUNTS = [1, 3, 6, 7, 24];

async function shapeRow(page: Page, n: number) {
  await page.evaluate((count) => {
    const ul = document.querySelector("ul.sk-stats")!;
    const first = ul.querySelector("li.sk-stat")!;
    ul.replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const li = first.cloneNode(true) as HTMLElement;
        li.setAttribute("data-stat", `bar${i}`);
        li.querySelectorAll(".sk-delta").forEach((d) => d.remove());
        const d = document.createElement("span");
        d.className = `sk-delta sk-delta--${i % 2 ? "good" : "bad"}`;
        d.textContent = i % 2 ? "+14" : "\u221216";
        li.querySelector(".sk-stat-visual")!.prepend(d);
        return li;
      }),
    );
    ul.toggleAttribute("data-strip", count >= 7);
    ul.toggleAttribute("data-many", count > 4);
  }, n);
}

/** Freeze every delta animation at `fraction` of its run. */
async function freeze(page: Page, fraction: number) {
  await page.evaluate((f) => {
    for (const a of document.getAnimations()) {
      if ((a as CSSAnimation).animationName?.startsWith("sk-delta")) {
        a.pause();
        a.currentTime = f * 1700;
      }
    }
  }, fraction);
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const ul = document.querySelector("ul.sk-stats")!;
    const u = ul.getBoundingClientRect();
    const bar = document.querySelector("[role=progressbar]")?.getBoundingClientRect();
    const view = { w: window.innerWidth };
    const rows = [...ul.querySelectorAll("li.sk-stat")].map((li) => {
      const d = li.querySelector(".sk-delta")!.getBoundingClientRect();
      const ico = li.querySelector(".sk-ico")!.getBoundingClientRect();
      const s = (li as HTMLElement).getBoundingClientRect();
      return { dTop: d.top, dBottom: d.bottom, dLeft: d.left, dRight: d.right, icoTop: ico.top, sLeft: s.left, sRight: s.right };
    });
    return { ulTop: u.top, barBottom: bar?.bottom ?? 0, rows, view };
  });
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });
    for (const haunted of [false, true]) {
      for (const n of COUNTS) {
        test(`${n} bars, ${haunted ? "Haunted" : "neutral"}: change numbers are visible and clear of the icons`, async ({ page }) => {
          await page.goto(server.url);
          await waitForPlaying(page, 24);
          if (haunted) await page.getByRole("button", { name: /haunted/i }).click();
          await page.waitForTimeout(500);
          await shapeRow(page, n);
          const cardBefore = await page.locator(".sk-card").first().boundingBox();
          for (const f of [0.12, 0.5, 0.99]) {
            await freeze(page, f);
            const m = await measure(page);
            const floor = Math.max(m.ulTop, m.barBottom);
            m.rows.forEach((r, i) => {
              const at = `bar ${i}, animation ${f}`;
              expect(r.dTop, `${at}: number is not cut at the top`).toBeGreaterThanOrEqual(floor - 0.5);
              expect(r.dBottom, `${at}: number ends above the icon`).toBeLessThanOrEqual(r.icoTop + 0.5);
              expect(r.dLeft, `${at}: number inside its column (left)`).toBeGreaterThanOrEqual(r.sLeft - 0.5);
              expect(r.dRight, `${at}: number inside its column (right)`).toBeLessThanOrEqual(r.sRight + 0.5);
            });
          }
          const card = page.locator(".sk-card").first();
          const box = await card.boundingBox();
          expect(box!.y + box!.height, "the card stays on screen").toBeLessThanOrEqual(size.height);
          expect(box!.height, "the card keeps at least half its largest size").toBeGreaterThanOrEqual(Math.floor(Math.min(size.width, 480) * 1.25 * 0.5));
          expect(cardBefore).not.toBeNull();
        });
      }
    }
  });
}
