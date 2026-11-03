import "./setup-dom";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionResult } from "../src/contract-stub";
import { formatCopy } from "../src/copy/copy";
import { defaultCopy } from "../src/copy/defaults";
import { SwipeSession, type SwipeSessionProps } from "../src/session/SwipeSession";
import { resultsAnnounceVars } from "../src/views/results";
import { classificationInput, makeCard } from "./fixtures";
import { createMemoryStore } from "./stub-core";

const score = { kind: "score-summary", points: 5, correct: 4, wrong: 1, answered: 5, total: 6, accuracy: 0.8, bestStreak: 3, review: [] } as never;
const profile = {
  kind: "trait-profile",
  traits: [],
  archetype: { kind: "single", traits: ["calm"], name: "Calm one" },
} as never;
const mk = (sections: SessionResult["sections"]): SessionResult => ({ answered: 5, total: 6, sections });
const TEMPLATE = "{answered}/{total} right {correct} pts {points} type {archetype}.";

describe("resultsAnnounceVars", () => {
  it("always carries answered and total", () => {
    expect(resultsAnnounceVars(mk([]))).toEqual({ answered: 5, total: 6 });
  });
  it("adds correct and points with a score-summary section", () => {
    expect(resultsAnnounceVars(mk([score]))).toEqual({ answered: 5, total: 6, correct: 4, points: 5 });
  });
  it("adds the archetype name with a trait-profile section", () => {
    expect(resultsAnnounceVars(mk([profile]))).toEqual({ answered: 5, total: 6, archetype: "Calm one" });
  });
  it("carries every variable when both sections exist", () => {
    expect(resultsAnnounceVars(mk([score, profile]))).toEqual({ answered: 5, total: 6, correct: 4, points: 5, archetype: "Calm one" });
  });
  it("leaves absent placeholders empty, never 'undefined'", () => {
    expect(formatCopy(TEMPLATE, resultsAnnounceVars(mk([])))).toBe("5/6 right  pts  type .");
    expect(formatCopy(TEMPLATE, resultsAnnounceVars(mk([score])))).not.toContain("undefined");
  });
  it("keeps the default copy unchanged and variable-free", () => {
    expect(defaultCopy["results.announce"]).toBe("Results are ready.");
    expect(formatCopy(defaultCopy["results.announce"], resultsAnnounceVars(mk([score, profile])))).toBe("Results are ready.");
  });
});

describe("feedback title has exactly one full stop", () => {
  it("defaults carry no trailing period (CSS adds it)", () => {
    expect(defaultCopy["feedback.correct"]).not.toMatch(/[.!?]$/);
    expect(defaultCopy["feedback.wrong"]).not.toMatch(/[.!?]$/);
  });
  it("the stylesheet adds the single period after the title", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../src/styles/swiperkit.css"), "utf8");
    const rules = css.split("\n").filter((l) => l.startsWith(".sk-fb-title::after"));
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain('content: "."');
  });
});

describe("results announcement in a session", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => 300);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 375);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(2000)));

  async function play(result: unknown[], copy?: SwipeSessionProps["copy"]) {
    const deck = {
      schemaVersion: "0.1.0",
      id: "alpha-deck",
      cards: [
        makeCard("a1", { title: "One", expected: "odd" }),
        makeCard("a2", { title: "Two", expected: "odd" }),
      ],
    };
    const props = { config: { ...classificationInput("inline"), result }, deck, storage: createMemoryStore(), seed: 1, copy } as unknown as SwipeSessionProps;
    render(<SwipeSession {...props} />);
    await flush();
    for (const key of ["ArrowLeft", "ArrowLeft"]) {
      fireEvent.keyDown(document.body, { key });
      await flush();
    }
    return document.querySelector("[aria-live]")?.textContent ?? "";
  }

  it("fills answered, total, correct and points when a score-summary exists", async () => {
    const live = await play([{ strategy: "score-summary" }], { "results.announce": "You sorted {correct} of {total} right, {answered} answered, {points} points." });
    expect(live).toBe("You sorted 2 of 2 right, 2 answered, 2 points.");
  });

  it("leaves score variables empty without a score-summary section", async () => {
    const live = await play([{ strategy: "category-breakdown", by: "category" }], { "results.announce": "Sorted {correct} of {total}." });
    expect(live).toBe("Sorted  of 2.");
  });

  it("the default announcement is unchanged", async () => {
    expect(await play([{ strategy: "score-summary" }])).toBe("Results are ready.");
  });
});
