// Hand-written, domain-free fixtures for the engine unit tests.
import { SCHEMA_VERSION, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { createEngine } from "../src/index.js";
import type { Engine, Registry } from "../src/index.js";

type Json = Record<string, unknown>;

const ACTIONS = [
  { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
  { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
];

const DECK_CONFIG = {
  id: "sample-deck",
  input: { path: "data/raw/items.json", format: "json" },
  map: {
    id: "code",
    title: "name",
    category: "kind",
    expected: "answer",
    traits: { alpha: { const: 1 } },
    source: { dataset: "sample", idField: "code" },
  },
  select: { size: 10, seed: 1 },
};

function parse(input: Json): AppConfig {
  const parsed = parseAppConfig(input);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

export function classificationConfig(overrides: Json = {}): AppConfig {
  return parse({
    schemaVersion: SCHEMA_VERSION,
    app: { id: "sample-app", name: "Sample", instruction: "Answer." },
    mode: "classification",
    deck: { ...DECK_CONFIG, map: { ...DECK_CONFIG.map, traits: undefined } },
    actions: ACTIONS,
    order: { strategy: "sequential" },
    result: [{ strategy: "score-summary" }],
    theme: { id: "sample-theme" },
    expected: { from: "card" },
    effects: {
      onCorrect: [{ score: 2 }, { streak: "increment" }, { tally: "category" }],
      onWrong: [{ streak: "reset" }, { review: true }, { flag: "missed" }, { tally: "category" }],
    },
    ...overrides,
  });
}

export function preferenceConfig(overrides: Json = {}): AppConfig {
  return parse({
    schemaVersion: SCHEMA_VERSION,
    app: { id: "sample-app", name: "Sample", instruction: "Choose." },
    mode: "preference",
    deck: { ...DECK_CONFIG, map: { ...DECK_CONFIG.map, expected: undefined } },
    actions: ACTIONS,
    order: { strategy: "sequential" },
    traits: {
      items: [
        { id: "alpha", label: "Alpha" },
        { id: "beta", label: "Beta" },
      ],
    },
    effects: {
      yes: [{ traits: 1 }, { score: 1 }],
      no: [{ traits: -0.5 }],
    },
    result: [
      {
        strategy: "trait-profile",
        archetypes: { alpha: "First", beta: "Second" },
        fallback: "Neutral",
      },
    ],
    theme: { id: "sample-theme" },
    ...overrides,
  });
}

export type CardInput = Json & { id: string };

export function card(id: string, extra: Json = {}): CardInput {
  return {
    id,
    title: `Card ${id}`,
    source: { dataset: "sample", id },
    ...extra,
  };
}

export function deckOf(cards: CardInput[], config: AppConfig = classificationConfig()): Deck {
  const parsed = parseDeck({ schemaVersion: SCHEMA_VERSION, id: config.deck.id, cards });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

export function engineFor(config: AppConfig, deck: Deck, registry?: Registry): Engine {
  const created = createEngine(registry === undefined ? { config, deck } : { config, deck, registry });
  if (!created.ok) throw new Error(JSON.stringify(created.error));
  return created.value;
}
