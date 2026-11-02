import { describe, expect, it } from "vitest";
import type { Card, Expected } from "@swiperkit/schema";
import { resolveExpected } from "./index.js";

const card = (extra: Record<string, unknown> = {}): Card =>
  ({
    id: "c1",
    title: "Card",
    tags: [],
    traits: {},
    meta: {},
    source: { dataset: "sample", id: "c1" },
    ...extra,
  }) as Card;

const rules = (...list: [unknown, string][]): Expected => ({
  rules: list.map(([when, action]) => ({ when, action })),
  otherwise: "skip-card",
}) as Expected;

describe("resolveExpected (Req 7)", () => {
  it("returns the action of the first matching rule (first match wins)", () => {
    const expected = rules(
      [{ field: "category", eq: "red" }, "yes"],
      [{ field: "category", eq: "red" }, "no"],
      [{ field: "category", exists: true }, "no"],
    );
    expect(resolveExpected(expected, card({ category: "red" }))).toBe("yes");
    expect(resolveExpected(expected, card({ category: "blue" }))).toBe("no");
  });

  it("returns null when no rule matches", () => {
    const expected = rules([{ field: "category", eq: "red" }, "yes"]);
    expect(resolveExpected(expected, card({ category: "blue" }))).toBeNull();
    expect(resolveExpected(expected, card())).toBeNull();
  });

  it("reads rule fields from the card, nested paths included", () => {
    const expected = rules([{ field: "meta.level", gt: 2 }, "yes"]);
    expect(resolveExpected(expected, card({ meta: { level: 3 } }))).toBe("yes");
    expect(resolveExpected(expected, card({ meta: { level: 1 } }))).toBeNull();
  });

  it('returns card.expected for { from: "card" }, or null when the card has none', () => {
    expect(resolveExpected({ from: "card" }, card({ expected: "no" }))).toBe("no");
    expect(resolveExpected({ from: "card" }, card())).toBeNull();
  });

  it("does not throw on a malformed rule: it simply does not match", () => {
    const expected = rules([{ nonsense: true }, "yes"], [{ field: "category", exists: false }, "no"]);
    expect(resolveExpected(expected, card())).toBe("no");
  });
});
