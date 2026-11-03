import { MAX_RULE_DEPTH, RULE_OPERATORS } from "@swiperkit/schema";
import type { ActionId, Card, Expected, FieldPath, Rule } from "@swiperkit/schema";

const CANONICAL_INDEX = /^(?:0|[1-9][0-9]*)$/;

/**
 * Reads a dotted path. Own properties only; a numeric segment indexes an array.
 * Returns `undefined` for any missing step, non-object, or throwing getter/proxy.
 */
export function resolvePath(subject: unknown, path: FieldPath): unknown {
  try {
    let current: unknown = subject;
    for (const segment of String(path).split(".")) {
      if (Array.isArray(current) && CANONICAL_INDEX.test(segment)) {
        const index = Number(segment);
        current = Object.hasOwn(current, index) ? (current[index] as unknown) : undefined;
      } else if (typeof current === "object" && current !== null && Object.hasOwn(current, segment)) {
        current = (current as Record<string, unknown>)[segment];
      } else {
        return undefined;
      }
    }
    return current;
  } catch {
    return undefined;
  }
}

type Primitive = string | number | boolean | null;

function isPrimitive(value: unknown): value is Primitive {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function evaluateCondition(
  field: string,
  op: (typeof RULE_OPERATORS)[number],
  arg: unknown,
  subject: unknown,
): boolean {
  const value = resolvePath(subject, field);
  const present = value !== undefined && value !== null;
  switch (op) {
    case "exists":
      return typeof arg === "boolean" ? present === arg : false;
    case "eq":
      return present && isPrimitive(arg) && value === arg;
    case "in":
      return present && isPrimitive(value) && Array.isArray(arg) && arg.some((x) => x === value);
    case "lt":
      return isFiniteNumber(value) && isFiniteNumber(arg) && value < arg;
    case "gt":
      return isFiniteNumber(value) && isFiniteNumber(arg) && value > arg;
    case "between": {
      if (!isFiniteNumber(value) || !Array.isArray(arg) || arg.length !== 2) return false;
      const [min, max] = arg as unknown[];
      return isFiniteNumber(min) && isFiniteNumber(max) && min <= value && value <= max;
    }
    case "contains":
      if (Array.isArray(value)) return isPrimitive(arg) && value.some((x) => x === arg);
      return typeof value === "string" && typeof arg === "string" && value.includes(arg);
  }
}

function evaluate(rule: unknown, subject: unknown, depth: number): boolean {
  if (depth > MAX_RULE_DEPTH + 1) return false;
  if (typeof rule !== "object" || rule === null || Array.isArray(rule)) return false;
  const keys = Object.keys(rule);
  const body = rule as Record<string, unknown>;

  if (keys.length === 2 && typeof body["field"] === "string") {
    const opKey = keys.find((k) => k !== "field");
    const op = RULE_OPERATORS.find((o) => o === opKey);
    return op === undefined ? false : evaluateCondition(body["field"], op, body[op], subject);
  }
  if (keys.length !== 1) return false;

  const key = keys[0];
  const arg = body[key as string];
  if (key === "not") return !evaluate(arg, subject, depth + 1);
  if (key === "all" && Array.isArray(arg)) return arg.every((r) => evaluate(r, subject, depth + 1));
  if (key === "any" && Array.isArray(arg)) return arg.some((r) => evaluate(r, subject, depth + 1));
  return false;
}

/**
 * Total, deterministic rule evaluation. Never throws; malformed rules, over-deep rules and
 * missing fields evaluate to false (`exists: false` and `not` are the only ways to get true
 * from a missing field).
 */
export function evaluateRule(rule: Rule, subject: unknown): boolean {
  try {
    return evaluate(rule, subject, 1);
  } catch {
    return false;
  }
}

/**
 * Expected-answer resolution for the deck build (Req 7). `rules`: the action of the first rule
 * whose `when` matches the card, else `null`. `{ from: "card" }`: `card.expected ?? null`.
 * Never called during a session; at run time only `card.expected` is read.
 */
export function resolveExpected(expected: Expected, card: Card): ActionId | null {
  if ("rules" in expected) {
    for (const rule of expected.rules) {
      if (evaluateRule(rule.when, card)) return rule.action;
    }
    return null;
  }
  return card.expected ?? null;
}
