// Regression for D4: reload while the feedback of a card shows (pause timing), choose Keep going: the feedback and
// the Next button must be back so the player can continue. Before the fix every button was disabled and Next was missing.
import { expect, test } from "@playwright/test";
import { freshVisitOnce } from "../../e2e/support/checks";
import { serveApp, waitForPlaying } from "../../e2e/support/play";

let server: Awaited<ReturnType<typeof serveApp>>;
test.beforeAll(async () => {
  server = await serveApp("recycle-app");
});
test.afterAll(async () => {
  await server.close();
});

test("reload during feedback, then Keep going: Next is there and play continues", async ({ page }) => {
  await freshVisitOnce(page);
  await page.goto(server.url);
  await waitForPlaying(page, 24);
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Keep going" }).click();
  const next = page.getByRole("button", { name: "Next", exact: true });
  await expect(next, "the Next button is back after Keep going").toBeVisible();
  await expect(page.locator(".sk-feedback")).not.toBeEmpty();
  await next.click();
  await expect(page.getByRole("progressbar", { name: "Cards finished" })).toHaveAttribute("aria-valuenow", "1");
  await expect(page.locator("button[data-action]").first()).toBeEnabled();
});
