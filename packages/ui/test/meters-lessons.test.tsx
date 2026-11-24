import "./setup-dom";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Results } from "../src/components/Results";
import { resolveCopy } from "../src/copy/copy";
import { parseAppConfig, parseDeck, type AppConfig, type Deck } from "../src/contract-stub";
import { applied, metersConfig, metersDeck, realEngine, type CardAmounts } from "./meters-fixtures";
import { makeCard } from "./fixtures";

// The worked example of the meters-mode design, played through the real engine.
const IDS = ["budget", "trust", "time"] as const;
type Row = { title: string; accept: number[]; deny: number[]; la: string; ld?: string; note: string };
const ROWS: Row[] = [
  { title: "A client wants delivery two weeks early", accept: [15, -10, -25], deny: [-5, 10, 10], la: "Rush fees helped the budget but a squeezed schedule wore the team down.", ld: "Holding the date protected the team and gave up the rush fee.", note: "A rushed date is paid for twice." },
  { title: "The team asks to stop working weekends", accept: [-5, 20, -15], deny: [5, -20, 10], la: "Rest rebuilt trust but the plan lost two working days.", ld: "Weekend work bought time and spent the team's goodwill.", note: "Goodwill is a budget too." },
  { title: "A tool promises to save time", accept: [-20, 0, 20], deny: [0, -5, -10], la: "The tool paid back in schedule at the price of budget.", ld: "Skipping the tool saved money and the old way kept eating hours.", note: "Tools trade money for hours." },
  { title: "A supplier is late and offers a discount", accept: [10, -5, -20], deny: [-15, 5, 5], la: "A discount helped the budget but waiting for parts burned schedule.", ld: "Switching suppliers cost money and showed the team you would act.", note: "A discount is not free if you wait for it." },
  { title: "Executives want an extra demo", accept: [0, 10, -25], deny: [0, -15, 15], la: "A good demo built confidence upstairs and used up team days.", ld: "Saying no protected the plan and cost goodwill with sponsors.", note: "Every demo costs build days." },
  { title: "Hire a contractor for two months", accept: [-30, 10, 20], deny: [10, -15, -10], la: "A contractor bought time and trust with extra hands and drained the budget.", ld: "Using the current team saved money and wore everyone out.", note: "Help costs money and saves hours." },
  { title: "A known bug is minor. Ship anyway?", accept: [5, -20, 25], deny: [-5, 10, -25], la: "Shipping on time saved days and risked credibility if the bug bites.", ld: "Fixing it first earned respect and cost two days of schedule.", note: "Shipping known bugs borrows trust." },
  { title: "The team asks for a small celebration", accept: [-10, 20, -5], deny: [10, -15, 5], la: "A small celebration lifted morale for a small price.", note: "Morale is cheap to keep and expensive to rebuild." },
];

function launchWeek(): { config: AppConfig; deck: Deck } {
  const config = parseAppConfig({
    schemaVersion: "0.1.0",
    mode: "meters",
    deck: {
      id: "launch-week-deck",
      input: { path: "data.csv", format: "csv" },
      map: {
        id: "id",
        title: "request",
        explanation: "note",
        meters: {
          accept: { budget: "ab", trust: "at", time: "ax" },
          deny: { budget: "db", trust: "dt", time: "dx" },
        },
        lessons: { accept: "la", deny: "ld" },
        source: { dataset: "fixture", idField: "id" },
      },
      select: { size: 8, seed: 1 },
    },
    order: { strategy: "sequential" },
    result: [{ strategy: "meter-summary" }, { strategy: "lessons", limit: 3 }],
    app: { id: "launch-week", name: "Launch Week", instruction: "Accept or deny each request." },
    actions: [
      { id: "deny", label: "Deny", direction: "left", key: "ArrowLeft" },
      { id: "accept", label: "Accept", direction: "right", key: "ArrowRight" },
    ],
    feedback: { timing: "inline" },
    theme: { id: "launch-week", variants: [{ id: "haunted", label: "Haunted" }] },
    meters: {
      items: IDS.map((id) => ({ id, label: id[0]!.toUpperCase() + id.slice(1), start: 50, min: 0, max: 100 })),
      endWhen: { at: { budget: "min", trust: "min", time: "min" } },
    },
  });
  const deck = parseDeck({
    schemaVersion: "0.1.0",
    id: "launch-week-deck",
    cards: ROWS.map((r, i) =>
      makeCard(`r0${i + 1}`, {
        title: r.title,
        explanation: r.note,
        meters: {
          accept: Object.fromEntries(IDS.map((m, k) => [m, r.accept[k]!])),
          deny: Object.fromEntries(IDS.map((m, k) => [m, r.deny[k]!])),
        },
        lessons: { accept: r.la, ...(r.ld === undefined ? {} : { deny: r.ld }) },
      }),
    ),
  });
  if (!config.ok || !deck.ok) throw new Error(JSON.stringify([config, deck]));
  return { config: config.value, deck: deck.value };
}

function run(config: AppConfig, deck: Deck, actions: string[]) {
  const engine = realEngine(config, deck);
  let state = engine.createSession({ seed: 1 });
  for (const a of actions) {
    if (state.phase === "complete") break;
    state = applied(engine.applyAction(state, a)).state;
    if (state.phase === "feedback") state = applied(engine.advance(state)).state;
  }
  const result = engine.getResult(state);
  if (result === null) throw new Error("not complete");
  render(<Results result={result} config={config} deck={deck} traitScores={[]} copy={resolveCopy({})} onRestart={() => undefined} />);
  const section = screen.getByRole("region", { name: "Lessons learned" });
  return within(section);
}

const items = (s: { getAllByRole: (role: string) => HTMLElement[] }) => s.getAllByRole("listitem").map((li) => li.textContent);

describe("Lessons section (Req 8.5, 8.7, 5.5 to 5.9)", () => {
  it("golden run A: accept every card, the run ends at r05 and its line is pinned first", () => {
    const { config, deck } = launchWeek();
    const lessons = run(config, deck, Array(8).fill("accept"));
    expect(items(lessons)).toEqual([
      "Executives want an extra demo: you chose Accept.This choice ended the run.Time -10A good demo built confidence upstairs and used up team days.",
      "A client wants delivery two weeks early: you chose Accept.Time -25Rush fees helped the budget but a squeezed schedule wore the team down.",
      "A tool promises to save time: you chose Accept.Time +20The tool paid back in schedule at the price of budget.",
    ]);
    expect(screen.getByText("The run ended early. Time reached its lowest point.")).toBeTruthy();
    expect(lessons.getAllByRole("listitem")[0]!.getAttribute("data-pinned")).toBe("true");
    expect(lessons.getAllByRole("listitem")[1]!.hasAttribute("data-pinned")).toBe(false);
  });

  it("golden run B: alternate deny and accept, the run finishes and no line is pinned", () => {
    const { config, deck } = launchWeek();
    const lessons = run(config, deck, ["deny", "accept", "deny", "accept", "deny", "accept", "deny", "accept"]);
    expect(items(lessons)).toEqual([
      "A known bug is minor. Ship anyway?: you chose Deny.Time -25Fixing it first earned respect and cost two days of schedule.",
      "A supplier is late and offers a discount: you chose Accept.Time -20A discount helped the budget but waiting for parts burned schedule.",
      "Executives want an extra demo: you chose Deny.Time +15Saying no protected the plan and cost goodwill with sponsors.",
    ]);
    expect(lessons.queryByText("This choice ended the run.")).toBeNull();
    expect(screen.getByText("You reached the last card.")).toBeTruthy();
  });

  it("falls back to the card's explanation when an action has no lesson (r08, deny)", () => {
    const { config, deck } = launchWeek();
    const one = { ...config, result: [{ strategy: "lessons" as const, limit: 8 }] } as AppConfig;
    const lessons = run(one, deck, ["accept", "accept", "accept", "deny", "deny", "deny", "deny", "deny"]);
    expect(lessons.getByText("Morale is cheap to keep and expensive to rebuild.")).toBeTruthy();
  });

  it("shows a designed empty line when no answer has a lesson text", () => {
    const config = metersConfig({ bars: 2 });
    const bare = { ...config, result: [{ strategy: "lessons" as const, limit: 3 }] } as AppConfig;
    const amounts: CardAmounts[] = [{ accept: [5, 5], refuse: [-5, -5] }, { accept: [5, 5], refuse: [-5, -5] }];
    const lessons = run(bare, metersDeck(2, amounts), ["accept", "accept"]);
    expect(lessons.getByText("No lessons were written for your choices.")).toBeTruthy();
    expect(lessons.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("an app's copy override replaces the title and the item line", () => {
    const { config, deck } = launchWeek();
    const engine = realEngine(config, deck);
    let state = engine.createSession({ seed: 1 });
    for (let i = 0; i < 8; i++) {
      state = applied(engine.applyAction(state, "deny")).state;
      if (state.phase === "feedback") state = applied(engine.advance(state)).state;
    }
    const result = engine.getResult(state)!;
    const copy = resolveCopy({ overrides: { "results.lessons.title": "What it taught", "results.lessons.item": "{card} ({action})" } });
    render(<Results result={result} config={config} deck={deck} traitScores={[]} copy={copy} onRestart={() => undefined} />);
    const s = within(screen.getByRole("region", { name: "What it taught" }));
    expect(s.getAllByRole("listitem")[0]!.textContent).toContain(" (Deny)");
  });
});
