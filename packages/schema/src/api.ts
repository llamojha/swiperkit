import type { z } from "zod";
import { stringifyCanonical } from "./canonical.js";
import type { Deck } from "./card.js";
import { DeckSchema } from "./card.js";
import type { DeckConfig } from "./deck-config.js";
import { DeckConfigSchema } from "./deck-config.js";
import type { JsonValue } from "./primitives.js";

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

export function parseDeckConfig(input: unknown): ParseResult<DeckConfig> {
  return runParse(DeckConfigSchema, input);
}

export function parseDeck(input: unknown): ParseResult<Deck> {
  return runParse(DeckSchema, input);
}

/** `deck.json` text: `stringifyCanonical` of the (parsed) deck. */
export function stringifyDeck(deck: Deck): string {
  // A parsed Deck holds only JSON values; optional keys are absent, not `undefined`.
  return stringifyCanonical(deck as unknown as JsonValue);
}
