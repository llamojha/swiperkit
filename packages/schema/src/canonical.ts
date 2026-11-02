import type { JsonValue } from "./primitives.js";

/** Orders strings by Unicode code point (not by UTF-16 code unit, which `<` and `sort()` use). */
function compareCodePoints(a: string, b: string): number {
  const ai = a[Symbol.iterator]();
  const bi = b[Symbol.iterator]();
  for (;;) {
    const x = ai.next();
    const y = bi.next();
    if (x.done === true) return y.done === true ? 0 : -1;
    if (y.done === true) return 1;
    const cx = x.value.codePointAt(0) ?? 0;
    const cy = y.value.codePointAt(0) ?? 0;
    if (cx !== cy) return cx - cy;
  }
}

function write(value: unknown, indent: string): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const inner = `${indent}  `;
    const items = value.map((item: unknown) => `${inner}${write(item, inner)}`);
    return `[\n${items.join(",\n")}\n${indent}]`;
  }
  if (typeof value === "object" && value !== null) {
    // Own keys only, `undefined` values skipped (as JSON.stringify does). Built as text, not as an
    // object, so a JSON key named `__proto__` is kept.
    const keys = Object.keys(value)
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .sort(compareCodePoints);
    if (keys.length === 0) return "{}";
    const inner = `${indent}  `;
    const members = keys.map(
      (k) => `${inner}${JSON.stringify(k)}: ${write((value as Record<string, unknown>)[k], inner)}`,
    );
    return `{\n${members.join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/**
 * Canonical JSON text: object keys sorted by code point at every depth, arrays in their given
 * order, 2-space indentation, one trailing newline. Deep-equal values give identical strings.
 */
export function stringifyCanonical(value: JsonValue): string {
  return `${write(value, "")}\n`;
}
