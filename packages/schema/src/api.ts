import type { z } from "zod";
import type { AppConfig, AppConfigInput } from "./app-config.js";
import { AppConfigSchema } from "./app-config.js";
import { stringifyCanonical } from "./canonical.js";
import type { Deck } from "./card.js";
import { DeckSchema } from "./card.js";
import type { DeckConfig, DeckConfigInput } from "./deck-config.js";
import { DeckConfigSchema } from "./deck-config.js";
import type { JsonValue } from "./primitives.js";
import type { SessionSnapshot } from "./session.js";
import { SessionSnapshotSchema } from "./session.js";

export type Issue = { code: string; path: (string | number)[]; message: string };
export type ParseResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** `["cards", 2, "id"]` -> `cards[2].id`. The empty (root) path formats as `""`. */
export function formatPath(path: Issue["path"]): string {
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else if (IDENTIFIER.test(seg)) out += out === "" ? seg : `.${seg}`;
    else out += `[${JSON.stringify(seg)}]`;
  }
  return out;
}

function toPath(path: readonly PropertyKey[]): (string | number)[] {
  return path.map((s) => (typeof s === "number" ? s : String(s)));
}

function readCode(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case "invalid_type":
      return "invalid-type";
    case "too_small":
      return "too-small";
    case "too_big":
      return "too-big";
    case "invalid_format":
      return "invalid-format";
    case "unrecognized_keys":
      return "unrecognized-key";
    case "custom": {
      const params: unknown = issue.params;
      if (typeof params === "object" && params !== null && "code" in params) {
        const code = (params as { code: unknown }).code;
        if (typeof code === "string") return code;
      }
      return "invalid-value";
    }
    default:
      return "invalid-value";
  }
}

// Issues nested inside `invalid_union.errors` carry paths relative to the union, so `prefix`
// is the absolute path of the enclosing union (empty at the top level).
function flatten(issue: z.core.$ZodIssue, prefix: (string | number)[] = []): Issue[] {
  const path = [...prefix, ...toPath(issue.path)];
  if (issue.code === "unrecognized_keys") {
    return issue.keys.map((key) => ({
      code: "unrecognized-key",
      path: [...path, key],
      message: `Unrecognized key "${key}".`,
    }));
  }
  if (issue.code === "invalid_union") {
    // Report the branch that is closest to matching: the one whose issues reach deepest
    // into the value, then the one with the fewest issues. When no branch is clearly
    // closest, report one issue at the union itself.
    const branches = issue.errors
      .map((list) => list.flatMap((i) => flatten(i, path)))
      .filter((b) => b.length > 0)
      .map((b) => ({ issues: b, depth: Math.max(...b.map((i) => i.path.length)) }));
    const bestDepth = Math.max(...branches.map((b) => b.depth));
    const deepest = branches.filter((b) => b.depth === bestDepth);
    const fewest = Math.min(...deepest.map((b) => b.issues.length));
    const best = deepest.filter((b) => b.issues.length === fewest);
    const only = best[0];
    if (best.length === 1 && only !== undefined) return only.issues;
    return [{ code: "invalid-value", path, message: "Value does not match any allowed shape." }];
  }
  return [{ code: readCode(issue), path, message: issue.message }];
}

/** Maps Zod issues to `Issue`. Always returns at least one issue. */
export function toIssues(zodIssues: readonly z.core.$ZodIssue[]): Issue[] {
  const issues = zodIssues.flatMap((i) => flatten(i));
  if (issues.length > 0) return issues;
  return [{ code: "invalid-value", path: [], message: "Invalid input." }];
}

/** Runs `safeParse` and never throws: throwing getters, cycles and deep nesting give `unparseable`. */
export function runParse<S extends z.ZodType>(schema: S, input: unknown): ParseResult<z.output<S>> {
  try {
    const result = schema.safeParse(input);
    if (result.success) return { ok: true, value: result.data };
    return { ok: false, issues: toIssues(result.error.issues) };
  } catch {
    return {
      ok: false,
      issues: [{ code: "unparseable", path: [], message: "Input could not be read." }],
    };
  }
}

export function parseAppConfig(input: unknown): ParseResult<AppConfig> {
  return runParse(AppConfigSchema, input);
}

export function parseDeckConfig(input: unknown): ParseResult<DeckConfig> {
  return runParse(DeckConfigSchema, input);
}

export function parseDeck(input: unknown): ParseResult<Deck> {
  return runParse(DeckSchema, input);
}

export function parseSessionSnapshot(input: unknown): ParseResult<SessionSnapshot> {
  return runParse(SessionSnapshotSchema, input);
}

/** `deck.json` text: `stringifyCanonical` of the (parsed) deck. */
export function stringifyDeck(deck: Deck): string {
  // A parsed Deck holds only JSON values; optional keys are absent, not `undefined`.
  return stringifyCanonical(deck as unknown as JsonValue);
}

/** Identity helper: types an authored `swiper.config.ts` with defaults left optional. */
export function defineAppConfig<const T extends AppConfigInput>(config: T): T {
  return config;
}

/** Identity helper: types an authored `deck.config.ts` with defaults left optional. */
export function defineDeckConfig<const T extends DeckConfigInput>(config: T): T {
  return config;
}

type AddIssue = (code: string, path: Issue["path"], message: string) => void;

/** Meters mode: one amount per available action and meter, no unknown keys, amounts within the range (Req 2.3). */
function checkMetersCard(
  card: Deck["cards"][number],
  i: number,
  config: Extract<AppConfig, { mode: "meters" }>,
  available: readonly string[],
  add: AddIssue,
): void {
  const actions = new Set(config.actions.map((a) => a.id));
  const meters = new Map(config.meters.items.map((m) => [m.id, m]));
  for (const action of Object.keys(card.lessons ?? {})) {
    if (!actions.has(action)) {
      add("unknown-action", ["cards", i, "lessons", action], `Card lessons name undeclared action "${action}".`);
    }
  }
  if (card.meters === undefined) {
    add("missing-meters", ["cards", i], `Card "${card.id}" has no meters.`);
    return;
  }
  for (const [action, row] of Object.entries(card.meters)) {
    if (!actions.has(action)) {
      add("unknown-action", ["cards", i, "meters", action], `Card meters name undeclared action "${action}".`);
      continue;
    }
    for (const [id, amount] of Object.entries(row)) {
      const meter = meters.get(id);
      if (meter === undefined) {
        add("unknown-meter", ["cards", i, "meters", action, id], `Meter "${id}" is not declared.`);
      } else if (Math.abs(amount) > meter.max - meter.min) {
        add(
          "meter-amount-out-of-range",
          ["cards", i, "meters", action, id],
          `Amount ${amount} is larger than the range of meter "${id}".`,
        );
      }
    }
  }
  for (const action of available) {
    const row = card.meters[action];
    if (row === undefined) {
      add("meters-incomplete", ["cards", i, "meters", action], `Card "${card.id}" has no amounts for action "${action}".`);
      continue;
    }
    for (const id of meters.keys()) {
      if (!(id in row)) {
        add("meters-incomplete", ["cards", i, "meters", action, id], `Card "${card.id}" has no amount for meter "${id}" under "${action}".`);
      }
    }
  }
}

/**
 * Checks that a parsed deck fits a parsed app config (Req 9). Returns `[]` when compatible.
 * Paths are relative to the deck.
 */
export function checkDeckAgainstConfig(deck: Deck, config: AppConfig): Issue[] {
  const issues: Issue[] = [];
  const add = (code: string, path: Issue["path"], message: string) =>
    issues.push({ code, path, message });
  const declaredActions = config.actions.map((a) => a.id);
  const actionSet = new Set<string>(declaredActions);
  const traitSet = new Set<string>((config.traits?.items ?? []).map((t) => t.id));

  if (deck.id !== config.deck.id) {
    add("deck-id-mismatch", ["id"], `Deck id "${deck.id}" differs from config deck id "${config.deck.id}".`);
  }

  deck.cards.forEach((card, i) => {
    const available = card.actions ?? declaredActions;
    (card.actions ?? []).forEach((id, j) => {
      if (!actionSet.has(id)) {
        add("unknown-action", ["cards", i, "actions", j], `Card "${card.id}" names undeclared action "${id}".`);
      }
    });
    if (config.mode === "classification") {
      if (card.expected === undefined) {
        add("missing-expected", ["cards", i], `Card "${card.id}" has no expected action.`);
      } else if (!available.includes(card.expected) || !actionSet.has(card.expected)) {
        add(
          "unplayable-expected",
          ["cards", i, "expected"],
          `Expected action "${card.expected}" is not among the actions available on card "${card.id}".`,
        );
      }
    }
    for (const trait of Object.keys(card.traits)) {
      if (!traitSet.has(trait)) {
        add("unknown-trait", ["cards", i, "traits", trait], `Trait "${trait}" is not declared.`);
      }
    }
    if (config.mode === "meters") checkMetersCard(card, i, config, available, add);
    else {
      if (card.meters !== undefined) add("meters-not-allowed", ["cards", i, "meters"], "Only meters mode uses card meters.");
      if (card.lessons !== undefined) add("lessons-not-allowed", ["cards", i, "lessons"], "Only meters mode uses card lessons.");
    }
  });

  (deck.catalog ?? []).forEach((item, i) => {
    for (const trait of Object.keys(item.traits)) {
      if (!traitSet.has(trait)) {
        add("unknown-trait", ["catalog", i, "traits", trait], `Trait "${trait}" is not declared.`);
      }
    }
  });

  if (
    config.result.some((r) => r.strategy === "recommend") &&
    (deck.catalog === undefined || deck.catalog.length === 0)
  ) {
    add("missing-catalog", ["catalog"], "The recommend result needs a non-empty deck catalog.");
  }
  return issues;
}

function sortedUnique(names: Iterable<string>): string[] {
  return [...new Set(names)].sort();
}

/** The named functions a config refers to, each list sorted and de-duplicated (Req 12.2). */
export function collectFunctionRefs(config: AppConfig): {
  effects: string[];
  selectors: string[];
  results: string[];
} {
  const effects: string[] = [];
  const lists =
    config.mode === "classification"
      ? [config.effects.onCorrect, config.effects.onWrong]
      : Object.values(config.effects);
  for (const list of lists) {
    for (const effect of list) if ("custom" in effect) effects.push(effect.custom);
  }
  const selectors = config.order.strategy === "custom" ? [config.order.name] : [];
  const results: string[] = [];
  for (const r of config.result) if (r.strategy === "custom") results.push(r.name);
  return {
    effects: sortedUnique(effects),
    selectors: sortedUnique(selectors),
    results: sortedUnique(results),
  };
}
