// Domain-free configs and decks (alpha, beta, ...). Typed against the contract mirror.
import {
  parseAppConfig,
  parseDeck,
  type Action,
  type AppConfig,
  type Card,
  type ClassificationConfig,
  type Deck,
  type FeedbackTiming,
  type PreferenceConfig,
} from "../src/contract-stub";

const SCHEMA_VERSION = "0.1.0";

/** Authored deck config shared by the fixtures (the UI never reads it; the schema requires it). */
const deckConfig = (id: string, withExpected: boolean) => ({
  id,
  input: { path: "data.json", format: "json" },
  map: {
    id: "id",
    title: "name",
    ...(withExpected ? { expected: "answer" } : {}),
    source: { dataset: "fixture", idField: "id" },
  },
  select: { size: 20, seed: 1 },
});

function mustParse<T>(r: { ok: true; value: T } | { ok: false; issues: readonly { path: (string | number)[]; message: string }[] }): T {
  if (!r.ok) throw new Error(r.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return r.value;
}

export function makeCard(id: string, over: Partial<Card> = {}): Card {
  return {
    id,
    title: `Card ${id}`,
    tags: [],
    traits: {},
    meta: {},
    source: { dataset: "fixture", id },
    ...over,
  };
}

export const leftAction: Action = { id: "odd", label: "Odd", direction: "left", key: "ArrowLeft" };
export const rightAction: Action = { id: "even", label: "Even", direction: "right", key: "ArrowRight" };

/** The authored (pre-parse) config, for tests that hand `<SwipeSession>` raw input. */
export function classificationInput(timing: FeedbackTiming = "inline"): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA_VERSION,
    mode: "classification",
    deck: deckConfig("alpha-deck", true),
    order: { strategy: "sequential" },
    result: [{ strategy: "score-summary" }],
    expected: { from: "card" },
    app: { id: "alpha", name: "Alpha", instruction: "Sort each card. Get it right to grow your streak." },
    actions: [leftAction, rightAction],
    feedback: { timing },
    theme: { id: "alpha", variants: [{ id: "haunted", label: "Haunted" }] },
    effects: {
      onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
      onWrong: [{ streak: "reset" }, { review: true }, { tally: "category" }],
    },
  };
}

export function classificationConfig(timing: FeedbackTiming = "inline"): ClassificationConfig {
  const config = mustParse(parseAppConfig(classificationInput(timing)));
  if (config.mode !== "classification") throw new Error("fixture is not classification");
  return config;
}

/** The authored deck, for tests that hand `<SwipeSession>` raw input. */
export function classificationDeckInput(count = 4): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "alpha-deck",
    cards: Array.from({ length: count }, (_, i) =>
      makeCard(`c${i + 1}`, {
        title: `Number ${i + 1}`,
        category: i % 2 === 0 ? "low" : "high",
        expected: (i + 1) % 2 === 0 ? "even" : "odd",
        explanation: `${i + 1} is ${(i + 1) % 2 === 0 ? "even" : "odd"}.`,
      }),
    ),
  };
}

export function classificationDeck(count = 4): Deck {
  return mustParse(parseDeck(classificationDeckInput(count)));
}

export const passAction: Action = { id: "pass", label: "Not for me", direction: "left", key: "ArrowLeft" };
export const likeAction: Action = { id: "like", label: "Love it", direction: "right", key: "ArrowRight" };

export function preferenceInput(timing: FeedbackTiming = "inline"): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA_VERSION,
    mode: "preference",
    deck: deckConfig("beta-deck", false),
    order: { strategy: "sequential" },
    result: [{ strategy: "trait-profile", archetypes: { calm: "Calm one", bold: "Bold one", curious: "Curious one" }, fallback: "Balanced one" }],
    app: { id: "beta", name: "Beta", instruction: "Each trait starts at 50%. Love a card to raise its traits." },
    actions: [passAction, likeAction],
    feedback: { timing },
    theme: { id: "beta" },
    traits: {
      prior: 1,
      items: [
        { id: "calm", label: "Calm" },
        { id: "bold", label: "Bold" },
        { id: "curious", label: "Curious" },
      ],
    },
    effects: { like: [{ traits: 1 }], pass: [{ traits: -0.5 }] },
  };
}

export function preferenceConfig(timing: FeedbackTiming = "inline"): PreferenceConfig {
  const config = mustParse(parseAppConfig(preferenceInput(timing)));
  if (config.mode !== "preference") throw new Error("fixture is not preference");
  return config;
}

export function preferenceDeckInput(): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "beta-deck",
    cards: [
      makeCard("p1", { title: "Quiet one", traits: { calm: 1, bold: 0.5 } }),
      makeCard("p2", { title: "Loud one", traits: { bold: 0.3 } }),
      makeCard("p3", { title: "Odd one", traits: { curious: 0.8, calm: 0.2 } }),
      makeCard("p4", { title: "Plain one" }),
    ],
  };
}

export function preferenceDeck(): Deck {
  return mustParse(parseDeck(preferenceDeckInput()));
}

export function anyConfig(): AppConfig[] {
  return [classificationConfig(), preferenceConfig()];
}
