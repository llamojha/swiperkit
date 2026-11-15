import "./setup-dom";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Results } from "../src/components/Results";
import { defaultCopy } from "../src/copy/defaults";
import { resolveCopy } from "../src/copy/copy";
import type { SessionResult } from "../src/contract-stub";
import { applied, metersConfig, metersDeck, realEngine, type CardAmounts } from "./meters-fixtures";

const flat = (n: number, amount: number): CardAmounts => ({ accept: Array(n).fill(amount), refuse: Array(n).fill(-amount) });

function play(cards: CardAmounts[], actions: string[], bars = 3) {
  const config = metersConfig({ bars });
  const deck = metersDeck(bars, cards);
  const engine = realEngine(config, deck);
  let state = engine.createSession({ seed: 1 });
  for (const a of actions) {
    state = applied(engine.applyAction(state, a)).state;
    if (state.phase === "feedback") state = applied(engine.advance(state)).state;
  }
  const result = engine.getResult(state);
  if (result === null) throw new Error("not complete");
  return { config, deck, result };
}

function show(r: { config: ReturnType<typeof metersConfig>; deck: ReturnType<typeof metersDeck>; result: SessionResult }, copy = resolveCopy({})) {
  return render(<Results result={r.result} config={r.config} deck={r.deck} traitScores={[]} copy={copy} onRestart={() => undefined} />);
}

describe("MeterSummary (Req 8.5, 8.6, 9.8)", () => {
  it("normal finish: the finished line and one row per bar with value, start and range", () => {
    const r = play([flat(3, 10), flat(3, 5)], ["accept", "accept"]);
    show(r);
    const section = screen.getByRole("region", { name: "Where you ended up" });
    expect(within(section).getByText("You reached the last card.")).toBeTruthy();
    const rows = within(section).getAllByRole("listitem");
    expect(rows.map((li) => li.textContent)).toEqual([
      "Bar 1: 65, started at 50, range 0 to 100.",
      "Bar 2: 65, started at 50, range 0 to 100.",
      "Bar 3: 65, started at 50, range 0 to 100.",
    ]);
    const first = rows[0]!;
    expect((first.querySelector(".sk-mbar-fill") as HTMLElement).style.width).toBe("65%");
    expect((first.querySelector(".sk-mbar-start") as HTMLElement).style.left).toBe("50%");
    expect(first.querySelector(".sk-mbar")?.getAttribute("aria-hidden")).toBe("true");
    expect(first.hasAttribute("data-ended")).toBe(false);
  });

  it("early end: the ending line names the bar and the limit, and the bar is marked", () => {
    const r = play([flat(3, 60), flat(3, 1)], ["refuse"]);
    show(r);
    expect(screen.getByText("The run ended early. Bar 1 reached its lowest point.")).toBeTruthy();
    expect(screen.queryByText("You reached the last card.")).toBeNull();
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]!.getAttribute("data-ended")).toBe("true");
    expect(rows[0]!.textContent).toBe("Bar 1: 0, started at 50, range 0 to 100.");
  });

  it("an app's own ending line for one bar and side wins over the default", () => {
    const r = play([flat(3, 60), flat(3, 1)], ["refuse"]);
    show(r, resolveCopy({ overrides: { "results.meters.end.bar-1.min": "{label} ran dry." } }));
    expect(screen.getByText("Bar 1 ran dry.")).toBeTruthy();
  });

  it("renders 1 and 24 bars", () => {
    for (const bars of [1, 24]) {
      const r = play([flat(bars, 1), flat(bars, 1)], ["accept", "accept"], bars);
      const { unmount } = show(r);
      expect(screen.getAllByRole("listitem")).toHaveLength(bars);
      unmount();
    }
  });

  it("has a heading with focus and the Play again button", () => {
    show(play([flat(3, 1), flat(3, 1)], ["accept", "accept"]));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Results" }));
    expect(screen.getByRole("button", { name: "Play again" })).toBeTruthy();
  });
});

describe("meters copy (Req N4, N6)", () => {
  const keys = [
    "stat.meter.sentence",
    "stat.meter.risk.min",
    "stat.meter.risk.max",
    "stat.meter.risk.both",
    "feedback.meters.up",
    "feedback.meters.down",
    "meters.limit.min",
    "meters.limit.max",
    "announce.ended",
    "results.meters.title",
    "results.meters.finished",
    "results.meters.ended",
    "results.meters.row",
  ] as const;

  it("has every key of design 'Copy keys added' except the lesson keys, with no emoji and no engine terms", () => {
    for (const k of keys) {
      expect(defaultCopy[k], k).toBeTruthy();
      expect(/\p{Extended_Pictographic}/u.test(defaultCopy[k]), k).toBe(false);
      expect(/\b(action id|mode|schema|strategy)\b/i.test(defaultCopy[k]), k).toBe(false);
    }
  });

  it("has the five lesson keys (task 3.5)", () => {
    expect(Object.keys(defaultCopy).filter((k) => k.startsWith("results.lessons.")).sort()).toEqual(
      ["empty", "item", "moved", "stopper", "title"].map((k) => `results.lessons.${k}`),
    );
  });

  it("resolves a haunted variant override for a meters key", () => {
    const copy = resolveCopy({ config: { app: { instruction: "" }, copy: { "variants.haunted.results.meters.title": "Where it all ended" } }, variant: "haunted" });
    expect(copy("results.meters.title")).toBe("Where it all ended");
  });
});
