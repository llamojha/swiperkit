import "./setup-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SwipeSession, type SwipeSessionProps } from "../src/session/SwipeSession";
import { createMemoryStore } from "./stub-core";
import { defaultAmounts, metersDeckInput, metersInput, type CardAmounts, type MetersFixtureOptions } from "./meters-fixtures";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => 300);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 375);
});
afterEach(() => vi.restoreAllMocks());

function mount(bars: number, over: Partial<SwipeSessionProps> & { opts?: MetersFixtureOptions; cards?: CardAmounts[] } = {}) {
  const { opts, cards, ...rest } = over;
  return render(
    <SwipeSession
      config={metersInput({ bars, ...opts })}
      deck={metersDeckInput(bars, cards ?? defaultAmounts(bars))}
      storage="none"
      seed={1}
      {...rest}
    />,
  );
}
const items = () => [...document.querySelectorAll<HTMLElement>(".sk-stats > li")];
const live = () => document.querySelector("[aria-live]")?.textContent ?? "";
const press = (key: string) => fireEvent.keyDown(document.body, { key });
const firstCard = () => screen.findByRole("group", { name: /Card 1 of/ });
const flat = (n: number, amount: number): CardAmounts => ({ accept: Array(n).fill(amount), refuse: Array(n).fill(-amount) });

describe("meters stat row (Req 8.1, 9.1, 9.2, 9.3, 9.4)", () => {
  it.each([1, 3, 6, 7, 24])("shows %i bars, each with a visible value and label and a screen-reader sentence", async (bars) => {
    mount(bars);
    await firstCard();
    expect(items()).toHaveLength(bars);
    const first = items()[0]!;
    expect(first.querySelector(".sk-val")?.textContent).toBe("50");
    expect(first.querySelector(".sk-lab")?.textContent).toBe("Bar 1");
    expect(first.querySelector(".sk-lab")?.getAttribute("title")).toBe("Bar 1");
    expect(first.querySelector(".sk-sr-only")?.textContent).toBe("Bar 1: 50 of 100. The run ends if it reaches 0.");
    const list = document.querySelector(".sk-stats");
    expect(list?.getAttribute("data-meters")).toBe("true");
    expect(list?.hasAttribute("data-strip")).toBe(bars >= 7);
  });

  it("draws the loss tick on the end that ends the run, and none on a free bar", async () => {
    mount(3);
    await firstCard();
    const [a, b, c] = items();
    expect(a!.querySelectorAll(".sk-gauge-tick--min")).toHaveLength(1);
    expect(a!.querySelectorAll(".sk-gauge-tick--max")).toHaveLength(0);
    expect(b!.querySelectorAll(".sk-gauge-tick--max")).toHaveLength(1);
    expect(c!.querySelectorAll(".sk-gauge-tick")).toHaveLength(0);
  });

  it("keeps the focus order equal to the bar order, every bar focusable", async () => {
    mount(6);
    await firstCard();
    expect(items().map((li) => li.getAttribute("data-stat"))).toEqual(["bar-1", "bar-2", "bar-3", "bar-4", "bar-5", "bar-6"]);
    expect(items().every((li) => li.tabIndex === 0)).toBe(true);
  });

  it("scrolls a focused bar into view in a strip of 7, and not in a row of 6", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    mount(7);
    await firstCard();
    fireEvent.focus(items()[6]!);
    expect(scroll).toHaveBeenCalledTimes(1);
    document.body.innerHTML = "";
    scroll.mockClear();
    mount(6);
    await firstCard();
    fireEvent.focus(items()[5]!);
    expect(scroll).not.toHaveBeenCalled();
  });

  it("renders 24 bars and plays an answer without crashing", async () => {
    mount(24);
    await firstCard();
    press("ArrowRight");
    await waitFor(() => expect(document.querySelector(".sk-stats > li .sk-delta")).not.toBeNull());
    expect(items()).toHaveLength(24);
  });
});

describe("meters answers (Req 8.2, 8.4, 9.1, 9.5)", () => {
  it("shows the applied change on each bar with a tone, updates the value and announces it", async () => {
    mount(3);
    await firstCard();
    press("ArrowRight"); // accept: bar-1 +10, bar-2 +5, bar-3 +5
    await waitFor(() => expect(items()[0]!.querySelector(".sk-val")?.textContent).toBe("60"));
    expect(items()[0]!.querySelector(".sk-delta")?.textContent).toBe("+10");
    expect(items()[0]!.querySelector(".sk-delta")?.className).toContain("sk-delta--good"); // away from its min
    expect(items()[1]!.querySelector(".sk-delta")?.className).toContain("sk-delta--bad"); // toward its max
    expect(items()[2]!.querySelector(".sk-delta")?.className).toContain("sk-delta--muted"); // cannot end the run
    expect(live()).toContain("Case 1: Accept. Bar 1 up 10, Bar 2 up 5 and Bar 3 up 5.");
    expect(screen.getByText("Bar 1, Bar 2 and Bar 3 rose.", { exact: false })).toBeTruthy();
  });

  it("shows a clamped change as applied and keeps a bar at its limit without ending when it cannot end the run", async () => {
    mount(3, { opts: { noEnd: true }, cards: [flat(3, 40), flat(3, 40), flat(3, 40), flat(3, 40)] });
    await firstCard();
    press("ArrowRight"); // 50 -> 90
    await waitFor(() => expect(items()[0]!.querySelector(".sk-val")?.textContent).toBe("90"));
    press("ArrowRight"); // 90 + 40 clamps to 100: applied +10
    await waitFor(() => expect(items()[0]!.querySelector(".sk-val")?.textContent).toBe("100"));
    expect(items()[0]!.querySelector(".sk-delta")?.textContent).toBe("+10");
    press("ArrowRight"); // at the limit: nothing applied, no delta, still playing
    await screen.findByRole("group", { name: /Card 4 of/ });
    expect(items()[0]!.querySelector(".sk-val")?.textContent).toBe("100");
    expect(items()[0]!.querySelector(".sk-delta")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Results" })).toBeNull();
  });

  it("goes to the results on an early end and announces why", async () => {
    mount(3, { cards: [flat(3, 60), flat(3, 1)] });
    await firstCard();
    press("ArrowLeft"); // refuse: -60 on bar-1 reaches 0, the run ends
    const heading = await screen.findByRole("heading", { name: "Results" });
    // Focus and the announcement are set in effects after the heading is in the DOM, so wait for them.
    await waitFor(() => expect(document.activeElement).toBe(heading));
    await waitFor(() => expect(live()).toContain("The run is over. Bar 1 reached its lowest point."));
    expect(live()).not.toContain("last card");
  });

  it("with pause timing the ending answer waits for Next, then shows the results", async () => {
    mount(3, { opts: { timing: "pause" }, cards: [flat(3, 60), flat(3, 1)] });
    await firstCard();
    press("ArrowLeft");
    const next = await screen.findByRole("button", { name: /Next/ });
    expect(screen.queryByRole("heading", { name: "Results" })).toBeNull();
    fireEvent.click(next);
    await screen.findByRole("heading", { name: "Results" });
  });

  it("with timing end the early end is still announced", async () => {
    mount(3, { opts: { timing: "end" }, cards: [flat(3, 60), flat(3, 1)] });
    await firstCard();
    press("ArrowLeft");
    await screen.findByRole("heading", { name: "Results" });
    await waitFor(() => expect(live()).toContain("The run is over. Bar 1 reached its lowest point."));
  });

  it("keeps the early-end announcement after the results open (D3: results.announce must not replace it)", async () => {
    mount(3, { opts: { timing: "end" }, cards: [flat(3, 60), flat(3, 1)] });
    await firstCard();
    press("ArrowLeft");
    await screen.findByRole("heading", { name: "Results" });
    await new Promise((r) => setTimeout(r, 100)); // several frames: any later announcement has been made by now
    expect(live()).toContain("The run is over. Bar 1 reached its lowest point.");
    expect(live()).not.toBe("Results are ready.");
  });

  it("plays a normal finish to the results", async () => {
    mount(3, { cards: [flat(3, 1), flat(3, 1)] });
    await firstCard();
    press("ArrowRight");
    await screen.findByRole("group", { name: /Card 2 of/ });
    press("ArrowRight");
    await screen.findByRole("heading", { name: "Results" });
  });

  it("shows no preview of what a swipe will do (no marks, no preview line)", async () => {
    mount(3);
    await firstCard();
    expect(document.querySelector(".sk-pre")).toBeNull();
    expect(document.querySelector(".sk-stats.has-pre")).toBeNull();
  });
});

describe("reduced motion (Req 9.6)", () => {
  it("marks the row, and no bar pulses after an answer", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q) => ({ matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
    );
    mount(3);
    await firstCard();
    await waitFor(() => expect(document.querySelector(".sk-stats")?.getAttribute("data-reduced")).toBe("true"));
    press("ArrowRight");
    await waitFor(() => expect(items()[0]!.querySelector(".sk-val")?.textContent).toBe("60"));
    expect(document.querySelector(".sk-ico.is-pulse")).toBeNull();
  });

  it("pulses a changed bar when motion is allowed", async () => {
    mount(3);
    await firstCard();
    press("ArrowRight");
    await waitFor(() => expect(document.querySelector(".sk-ico.is-pulse")).not.toBeNull());
  });
});

describe("reload during pause feedback (D4)", () => {
  it("Keep going after a reload shows the feedback and Next, and the player can continue", async () => {
    const store = createMemoryStore();
    const first = mount(3, { opts: { timing: "pause" }, cards: [flat(3, 5), flat(3, 5), flat(3, 5)], storage: store });
    await firstCard();
    press("ArrowRight");
    await screen.findByRole("button", { name: "Next" });
    first.unmount();

    mount(3, { opts: { timing: "pause" }, cards: [flat(3, 5), flat(3, 5), flat(3, 5)], storage: store });
    fireEvent.click(await screen.findByRole("button", { name: "Keep going" }));
    const next = await screen.findByRole("button", { name: "Next" });
    expect(document.querySelector(".sk-feedback")?.textContent ?? "").not.toBe("");
    fireEvent.click(next);
    await screen.findByRole("group", { name: /Card 2 of/ });
  });
});
