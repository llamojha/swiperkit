import { JsonValueSchema } from "@swiperkit/schema";
import type {
  AppConfig,
  CardId,
  Deck,
  FieldPath,
  JsonValue,
  ResultStrategyConfig,
  SessionState,
} from "@swiperkit/schema";
import { lessonLines } from "./lessons.js";
import type { LessonLine } from "./lessons.js";
import { replay } from "./meters.js";
import { readOwn } from "./own.js";
import type { Registry } from "./registry.js";
import type { EngineError } from "./result.js";
import { resolvePath } from "./rules.js";
import { clamp01, selectArchetype } from "./scores.js";
import type { Archetype, TraitScore } from "./scores.js";

export type CategoryCount = { key: string; correct: number; review: number };

export type ResultSection =
  | {
      kind: "score-summary";
      points: number;
      correct: number;
      wrong: number;
      answered: number;
      total: number;
      accuracy: number;
      bestStreak: number;
    }
  | {
      kind: "category-breakdown";
      by: FieldPath;
      categories: CategoryCount[];
      strong: string[];
      toReview: string[];
      reviewCards: CardId[];
    }
  | { kind: "trait-profile"; traits: TraitScore[]; archetype: Archetype }
  | { kind: "recommend"; items: { id: CardId; title: string; match: number; percent: number }[] }
  | {
      kind: "meter-summary";
      answered: number;
      total: number;
      meters: { id: string; label: string; start: number; min: number; max: number; value: number; movement: number }[];
      ending: { meter: string; label: string; side: "min" | "max" } | null;
    }
  | { kind: "lessons"; lines: LessonLine[]; available: number }
  | { kind: "custom"; name: string; data: JsonValue | null; error?: EngineError };

export type SessionResult = { answered: number; total: number; sections: ResultSection[] };

type Inputs = {
  config: AppConfig;
  deck: Deck;
  registry: Registry;
  state: SessionState;
  scores: readonly TraitScore[];
};

type Strategy<K extends ResultStrategyConfig["strategy"]> = Extract<ResultStrategyConfig, { strategy: K }>;

function scoreSummary({ deck, state }: Inputs): ResultSection {
  const answered = state.answers.length;
  const correct = state.answers.filter((a) => a.correct === true).length;
  const wrong = state.answers.filter((a) => a.correct === false).length;
  return {
    kind: "score-summary",
    points: state.points,
    correct,
    wrong,
    answered,
    total: deck.cards.length,
    accuracy: answered > 0 ? correct / answered : 0,
    bestStreak: state.bestStreak,
  };
}

/** The category keys a card belongs to: a string or finite number, or each such element of an array. */
function keysOf(card: unknown, by: FieldPath): string[] {
  const value = resolvePath(card, by);
  return (Array.isArray(value) ? (value as unknown[]) : [value])
    .filter((x) => typeof x === "string" || (typeof x === "number" && Number.isFinite(x)))
    .map((x) => String(x));
}

function categoryBreakdown({ deck, state }: Inputs, { by }: Strategy<"category-breakdown">): ResultSection {
  const tallies = readOwn(state.tallies, by);
  const reviewSet = new Set(state.review);
  const reviewCards = state.review.filter((id) => deck.cards.some((c) => c.id === id));

  const reviewCount = new Map<string, number>();
  const keys: string[] = [];
  for (const card of deck.cards) {
    for (const key of new Set(keysOf(card, by))) {
      if (!keys.includes(key)) keys.push(key);
      if (reviewSet.has(card.id)) reviewCount.set(key, (reviewCount.get(key) ?? 0) + 1);
    }
  }

  const categories: CategoryCount[] = [];
  for (const key of keys) {
    const counts = tallies === undefined ? undefined : readOwn(tallies, key);
    const review = reviewCount.get(key) ?? 0;
    if (counts === undefined && review === 0) continue;
    categories.push({ key, correct: (counts === undefined ? undefined : readOwn(counts, "correct")) ?? 0, review });
  }
  return {
    kind: "category-breakdown",
    by,
    categories,
    strong: categories.filter((c) => c.correct > 0 && c.review === 0).map((c) => c.key),
    toReview: categories.filter((c) => c.review > 0).map((c) => c.key),
    reviewCards,
  };
}

function traitProfile({ scores }: Inputs, strategy: Strategy<"trait-profile">): ResultSection {
  return { kind: "trait-profile", traits: [...scores], archetype: selectArchetype(scores, strategy) };
}

/** `match = Σ w·score / Σ w` over the declared traits the item carries; `0` when `Σ w = 0`. */
function recommend({ deck, scores }: Inputs, { topN }: Strategy<"recommend">): ResultSection {
  const ranked = (deck.catalog ?? []).map((item) => {
    let weighted = 0;
    let total = 0;
    for (const s of scores) {
      const w = readOwn(item.traits, s.trait);
      if (w === undefined) continue;
      weighted += w * s.score;
      total += w;
    }
    const match = total > 0 ? clamp01(weighted / total) : 0;
    return { id: item.id, title: item.title, match, percent: Math.round(100 * match) };
  });
  // Total order (catalog ids are unique), so the list does not depend on catalog order. Req 11.9.
  ranked.sort((a, b) => b.match - a.match || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { kind: "recommend", items: ranked.slice(0, topN) };
}

/** Final bars against their start and range, with movement (sum of absolute applied changes) per bar. */
function meterSummary({ config, deck, state }: Inputs): ResultSection {
  const answered = state.answers.length;
  const total = deck.cards.length;
  if (config.mode !== "meters") return { kind: "meter-summary", answered, total, meters: [], ending: null };
  const { steps } = replay(config, new Map(deck.cards.map((c) => [c.id, c])), state.answers);
  const meters = config.meters.items.map((m, i) => ({
    id: m.id,
    label: m.label,
    start: m.start,
    min: m.min,
    max: m.max,
    value: readOwn(state.meters ?? {}, m.id) ?? m.start,
    movement: steps.reduce((sum, s) => sum + Math.abs(s.applied[i] ?? 0), 0),
  }));
  const label = (id: string) => config.meters.items.find((m) => m.id === id)?.label ?? id;
  const ending = state.ended === undefined ? null : { ...state.ended, label: label(state.ended.meter) };
  return { kind: "meter-summary", answered, total, meters, ending };
}

function lessons({ config, deck, state }: Inputs, { limit }: Strategy<"lessons">): ResultSection {
  return { kind: "lessons", ...lessonLines(config, deck, state, limit) };
}

/** Calls the registered result on copies of its inputs; any failure becomes `data: null` + `error`. */
function custom({ config, deck, registry, state }: Inputs, strategy: Strategy<"custom">): ResultSection {
  const { name } = strategy;
  const failed = (message: string): ResultSection => ({
    kind: "custom",
    name,
    data: null,
    error: { code: "custom-function-failed", message, details: { result: name } },
  });
  const fn = registry.results === undefined ? undefined : readOwn(registry.results, name);
  if (typeof fn !== "function") return failed(`Custom result "${name}" is not registered.`);
  try {
    const value: unknown = fn(structuredClone({ state, deck, config, args: strategy.args }));
    const parsed = JsonValueSchema.safeParse(value);
    if (!parsed.success) return failed(`Custom result "${name}" returned a value that is not JSON.`);
    return { kind: "custom", name, data: structuredClone(parsed.data) };
  } catch (error) {
    return failed(`Custom result "${name}" threw: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function section(inputs: Inputs, strategy: ResultStrategyConfig): ResultSection {
  switch (strategy.strategy) {
    case "score-summary":
      return scoreSummary(inputs);
    case "category-breakdown":
      return categoryBreakdown(inputs, strategy);
    case "trait-profile":
      return traitProfile(inputs, strategy);
    case "recommend":
      return recommend(inputs, strategy);
    case "meter-summary":
      return meterSummary(inputs);
    case "lessons":
      return lessons(inputs, strategy);
    case "custom":
      return custom(inputs, strategy);
  }
}

/** One section per configured strategy, in config order. Total: never throws (Req 11.6, 11.7). */
export function computeResult(inputs: Inputs): SessionResult {
  return {
    answered: inputs.state.answers.length,
    total: inputs.deck.cards.length,
    sections: inputs.config.result.map((strategy) => section(inputs, strategy)),
  };
}
