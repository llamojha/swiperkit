import "./setup-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Results } from "../src/components/Results";
import { resolveCopy } from "../src/copy/copy";
import { SwipeSession, type SwipeSessionProps } from "../src/session/SwipeSession";
import type { ResultsSlotProps, SwipeUiEvent } from "../src/session/types";
import { classificationConfig, classificationDeck, classificationInput, makeCard, preferenceInput } from "./fixtures";
import { createMemoryStore } from "./stub-core";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => 300);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 375);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ---- helpers ---------------------------------------------------------------------------
const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(2000)));
const press = async (key: string) => {
  fireEvent.keyDown(document.body, { key });
  await flush();
};
const live = () => document.querySelector("[aria-live]")?.textContent ?? "";
const copy = resolveCopy({});

/** A small seeded generator, so "generated" decks are the same on every run. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** A classification deck of `n` cards with two possible answers, drawn from a fixed seed. */
function generatedDeck(n: number, seed: number) {
  const next = lcg(seed);
  const expected = Array.from({ length: n }, () => (next() < 0.5 ? "odd" : "even"));
  const deck = {
    schemaVersion: "0.1.0",
    id: "alpha-deck",
    cards: expected.map((answer, i) =>
      makeCard(`g${i + 1}`, {
        title: `Item ${i + 1}`,
        category: i % 2 === 0 ? "low" : "high",
        expected: answer,
        explanation: `Item ${i + 1} is ${answer}.`,
      }),
    ),
  };
  return { deck, expected };
}

function mountSession(over: Partial<SwipeSessionProps>) {
  const events: SwipeUiEvent[] = [];
  const store = createMemoryStore();
  const utils = render(<SwipeSession storage={store} seed={7} onEvent={(e) => events.push(e)} {...(over as SwipeSessionProps)} />);
  return { ...utils, events, store };
}

const classification = (timing: "inline" | "pause" = "inline") => ({
  ...classificationInput(timing),
  result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "category" }],
});

// ---- classification --------------------------------------------------------------------
describe("keyboard-only play-through to results, classification (Req 23.4, 17)", () => {
  it("plays a generated deck with the arrow keys and labels every number", async () => {
    const { deck, expected } = generatedDeck(6, 11);
    const { events, store } = mountSession({ config: classification(), deck });
    await flush();

    // Answer wrong on every third card and right otherwise, by keyboard only.
    let correct = 0;
    let best = 0;
    let run = 0;
    const wrongIds: string[] = [];
    for (const [i, answer] of expected.entries()) {
      const wrong = i % 3 === 2;
      const key = (answer === "odd") !== wrong ? "ArrowLeft" : "ArrowRight";
      await press(key);
      if (wrong) {
        run = 0;
        wrongIds.push(`Item ${i + 1}`);
      } else {
        correct += 1;
        run += 1;
        best = Math.max(best, run);
      }
    }

    const heading = screen.getByRole("heading", { name: "Results" });
    expect(document.activeElement).toBe(heading);
    expect(live()).toBe("Results are ready.");

    // score summary: value, caption, headline and streak all in words
    const score = screen.getByRole("region", { name: "Your score" });
    expect(score.textContent).toContain(`${correct} / 6`);
    expect(score.textContent).toContain("Cards answered right.");
    expect(score.textContent).toContain(`Longest streak: ${best} in a row.`);
    expect(score.textContent).toMatch(/Great sorting!|Nice work!|Let us look at the tricky ones\./);

    // review list: each missed card with its expected label and its explanation
    const review = screen.getByRole("region", { name: "Review these" });
    const rows = within(review).getAllByRole("listitem");
    expect(rows).toHaveLength(wrongIds.length);
    for (const [row, title] of rows.map((r, i) => [r, wrongIds[i]] as const)) {
      expect(row.querySelector(".sk-result-row-main")?.textContent).toMatch(new RegExp(`^${title} is (Odd|Even)$`));
      expect(row.querySelector(".sk-result-row-note")?.textContent).toMatch(new RegExp(`^${title} is (odd|even)\\.$`));
    }

    // sections sit under the heading, before the buttons, in config order
    const regions = screen.getAllByRole("region").map((r) => r.getAttribute("aria-labelledby"));
    expect(regions).toEqual(["sk-result-score-title", "sk-result-review-title"]);

    // last-card flow: complete once, recorded once, state saved (Req 4.3, 8.4, 15.4)
    expect(events.filter((e) => e.type === "complete")).toHaveLength(1);
    expect(JSON.parse(store.data.get("swiperkit:v1:alpha:alpha-deck:completed") ?? "[]")).toHaveLength(1);
    expect(screen.queryByRole("group", { name: /Card/ })).toBeNull();

    // keyboard reaches Play again, and it starts a new round on the first card
    const again = screen.getByRole("button", { name: "Play again" });
    again.focus();
    fireEvent.click(again);
    await flush();
    expect(screen.getByRole("group", { name: /Card 1 of 6/ })).toBeTruthy();
  });

  it("a perfect round shows the perfect-round line instead of a review list", async () => {
    const { deck, expected } = generatedDeck(4, 3);
    mountSession({ config: classification(), deck });
    await flush();
    for (const answer of expected) await press(answer === "odd" ? "ArrowLeft" : "ArrowRight");
    const review = screen.getByRole("region", { name: "Review these" });
    expect(review.textContent).toContain("Nothing to review. Perfect round!");
    expect(within(review).queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByRole("region", { name: "Your score" }).textContent).toContain("4 / 4");
  });

  it("pause timing reaches the same results with Enter", async () => {
    const { deck, expected } = generatedDeck(3, 5);
    const { events } = mountSession({ config: classification("pause"), deck });
    await flush();
    for (const answer of expected) {
      await press(answer === "odd" ? "ArrowLeft" : "ArrowRight");
      await press("Enter");
    }
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Results" }));
    expect(live()).toBe("Results are ready.");
    expect(events.filter((e) => e.type === "complete")).toHaveLength(1);
  });

  it("shows Play again and the exit link, and a stored finished session opens results without an announcement", async () => {
    const { deck, expected } = generatedDeck(2, 9);
    const first = mountSession({ config: classification(), deck, exitHref: "/games" });
    await flush();
    for (const answer of expected) await press(answer === "odd" ? "ArrowLeft" : "ArrowRight");
    expect(screen.getByRole("link", { name: "All games" }).getAttribute("href")).toBe("/games");
    const { store } = first;
    first.unmount();

    const events: SwipeUiEvent[] = [];
    render(<SwipeSession config={classification()} deck={deck} storage={store} seed={7} onEvent={(e) => events.push(e)} />);
    await flush();
    expect(screen.getByRole("heading", { name: "Results" })).toBeTruthy();
    expect(live()).toBe("");
    expect(events.some((e) => e.type === "complete")).toBe(false);
    expect(JSON.parse(store.data.get("swiperkit:v1:alpha:alpha-deck:completed") ?? "[]")).toHaveLength(1);
  });
});

// ---- preference ------------------------------------------------------------------------
const deckConfigWithCatalog = {
  id: "beta-deck",
  input: { path: "data.json", format: "json" },
  map: { id: "id", title: "name", traits: { calm: { const: 1 } }, source: { dataset: "fixture", idField: "id" } },
  select: { size: 20, seed: 1 },
  catalog: {
    input: { path: "catalog.json", format: "json" },
    map: { id: "id", title: "name", traits: { calm: { const: 1 } }, source: { dataset: "fixture", idField: "id" } },
  },
};

function preferenceSetup() {
  const base = preferenceInput("inline") as Record<string, unknown> & { traits: { items: unknown[] } };
  const config = {
    ...base,
    deck: deckConfigWithCatalog,
    traits: { ...base.traits, items: [...base.traits.items, { id: "serene", label: "Serene" }] },
    result: [
      {
        strategy: "trait-profile",
        archetypes: { calm: "Calm one", bold: "Bold one", curious: "Curious one", serene: "Serene one" },
        fallback: "Balanced one",
      },
      { strategy: "recommend", topN: 2 },
    ],
  };
  const deck = {
    schemaVersion: "0.1.0",
    id: "beta-deck",
    cards: [
      makeCard("p1", { title: "Quiet one", traits: { calm: 1, bold: 0.5 } }),
      makeCard("p2", { title: "Loud one", traits: { bold: 0.3 } }),
      makeCard("p3", { title: "Odd one", traits: { curious: 0.8, calm: 0.2 } }),
      makeCard("p4", { title: "Plain one" }),
    ],
    catalog: [
      { id: "k1", title: "Place alpha", traits: { calm: 1 }, source: { dataset: "fixture", id: "k1" } },
      { id: "k2", title: "Place beta", traits: { bold: 1, curious: 0.5 }, source: { dataset: "fixture", id: "k2" } },
    ],
  };
  return { config, deck };
}

describe("keyboard-only play-through to results, preference (Req 23.4, 17)", () => {
  it("shows the type, a percent or 'not seen yet' for each trait, and the recommend note", async () => {
    const { config, deck } = preferenceSetup();
    const { events } = mountSession({ config, deck });
    await flush();
    for (const key of ["ArrowRight", "ArrowLeft", "ArrowRight", "ArrowRight"]) await press(key);

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Results" }));
    expect(live()).toBe("Results are ready.");

    const profile = screen.getByRole("region", { name: /one$/ });
    expect(within(profile).getByText("Your type")).toBeTruthy();
    expect(within(profile).getByText("Your traits")).toBeTruthy();
    expect(within(profile).getByText("Each starts at 50%, which is neutral.")).toBeTruthy();
    const rows = Object.fromEntries(within(profile).getAllByRole("listitem").map((li) => [li.querySelector(".sk-result-trait-label")?.textContent, li.textContent]));
    expect(rows["Calm"]).toMatch(/^Calm\d+%$/);
    expect(rows["Bold"]).toMatch(/^Bold\d+%$/);
    expect(rows["Curious"]).toMatch(/^Curious\d+%$/);
    expect(rows["Serene"]).toBe("Serenenot seen yet");
    expect(rows["Serene"]).not.toContain("%");

    const rec = screen.getByRole("region", { name: "You may enjoy" });
    const items = within(rec).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    for (const li of items) expect(li.textContent).toMatch(/^Place (alpha|beta)\d+% match$/);
    expect(within(rec).getByText("Match is the average of your trait scores, weighted by how strongly each item has that trait.")).toBeTruthy();

    expect(events.filter((e) => e.type === "complete")).toHaveLength(1);
  });
});

// ---- the component on its own ------------------------------------------------------------
describe("Results component (Req 17.3, 17.4, 17.5)", () => {
  const config = classificationConfig();
  const deck = classificationDeck(2);
  const result = { answered: 2, total: 2, sections: [{ kind: "custom" as const, name: "tally", data: { n: 1 } }] };

  it("renders nothing for a custom section without a slot, but keeps heading and buttons", () => {
    const onRestart = vi.fn();
    render(<Results result={result} config={config} deck={deck} traitScores={[]} copy={copy} onRestart={onRestart} />);
    expect(screen.queryAllByRole("region")).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Results" }));
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it("the results slot replaces the default sections and receives the documented props", () => {
    const seen: ResultsSlotProps[] = [];
    const Slot = (p: ResultsSlotProps) => {
      seen.push(p);
      return <p>Custom block {JSON.stringify((p.result.sections[0] as { data: unknown }).data)}</p>;
    };
    render(<Results result={result} config={config} deck={deck} traitScores={[]} copy={copy} slot={Slot} exitHref="/x" onRestart={() => undefined} />);
    expect(screen.getByText('Custom block {"n":1}')).toBeTruthy();
    expect(Object.keys(seen[0] ?? {}).sort()).toEqual(["config", "copy", "deck", "result", "traitScores"]);
    expect(screen.getByRole("link", { name: "All games" }).getAttribute("href")).toBe("/x");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Results" }));
  });
});
