// Domain-free fixtures for the meters-mode engine tests: bars alpha, beta, gamma; actions yes, no.
import { SCHEMA_VERSION, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { engineFor } from "./fixtures.js";
import type { Engine } from "../src/index.js";

type Json = Record<string, unknown>;

export const METER_IDS = ["alpha", "beta", "gamma"] as const;
const row = (a: string) => Object.fromEntries(METER_IDS.map((m) => [m, `${a}_${m}`]));

export function metersConfig(overrides: Json = {}): AppConfig {
  const r = parseAppConfig({
    schemaVersion: SCHEMA_VERSION,
    app: { id: "sample-app", name: "Sample", instruction: "Keep every bar above zero." },
    mode: "meters",
    deck: {
      id: "sample-deck",
      input: { path: "data/raw/items.csv", format: "csv" },
      map: { id: "code", title: "name", meters: { yes: row("yes"), no: row("no") }, source: { dataset: "sample", idField: "code" } },
      select: { size: 10, seed: 1 },
    },
    actions: [
      { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
      { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
    ],
    meters: {
      items: [
        { id: "alpha", label: "Alpha", start: 50 },
        { id: "beta", label: "Beta", start: 50 },
        { id: "gamma", label: "Gamma", start: 50 },
      ],
      endWhen: { at: { alpha: "min", beta: "min", gamma: "min" } },
    },
    order: { strategy: "sequential" },
    result: [{ strategy: "meter-summary" }],
    theme: { id: "sample-theme" },
    ...overrides,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value;
}

type Amounts = [number, number, number];
const toRow = ([a, b, c]: Amounts) => ({ alpha: a, beta: b, gamma: c });

export function metersCard(id: string, yes: Amounts, no: Amounts, extra: Json = {}): Json {
  return { id, title: `Card ${id}`, source: { dataset: "sample", id }, meters: { yes: toRow(yes), no: toRow(no) }, ...extra };
}

export function metersDeck(cards: Json[]): Deck {
  const r = parseDeck({ schemaVersion: SCHEMA_VERSION, id: "sample-deck", cards });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value;
}

export function metersEngine(cards: Json[], overrides: Json = {}): Engine {
  return engineFor(metersConfig(overrides), metersDeck(cards));
}

/** The eight-card worked example of the spec with neutral ids (same numbers, no domain text). */
export const GOLDEN_CARDS: Json[] = [
  metersCard("r01", [15, -10, -25], [-5, 10, 10]),
  metersCard("r02", [-5, 20, -15], [5, -20, 10]),
  metersCard("r03", [-20, 0, 20], [0, -5, -10]),
  metersCard("r04", [10, -5, -20], [-15, 5, 5]),
  metersCard("r05", [0, 10, -25], [0, -15, 15]),
  metersCard("r06", [-30, 10, 20], [10, -15, -10]),
  metersCard("r07", [5, -20, 25], [-5, 10, -25]),
  metersCard("r08", [-10, 20, -5], [10, -15, 5]),
];
