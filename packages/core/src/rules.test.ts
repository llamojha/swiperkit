import { describe, expect, it } from "vitest";
import { MAX_RULE_DEPTH } from "@swiperkit/schema";
import type { Rule } from "@swiperkit/schema";
import { evaluateRule, resolvePath } from "./index.js";

const ev = (rule: unknown, subject: unknown): boolean => evaluateRule(rule as Rule, subject);

describe("resolvePath (Req 6.2)", () => {
  const subject = { a: { b: [10, { c: "x" }] }, s: "str", n: null };

  it("reads nested own properties and array indices", () => {
    expect(resolvePath(subject, "a.b.0")).toBe(10);
    expect(resolvePath(subject, "a.b.1.c")).toBe("x");
    expect(resolvePath(subject, "n")).toBeNull();
  });

  it("returns undefined for missing steps and non-objects", () => {
    expect(resolvePath(subject, "a.z")).toBeUndefined();
    expect(resolvePath(subject, "a.b.5")).toBeUndefined();
    expect(resolvePath(subject, "a.b.01")).toBeUndefined();
    expect(resolvePath(subject, "s.length")).toBeUndefined();
    expect(resolvePath(subject, "n.x")).toBeUndefined();
    expect(resolvePath(undefined, "a")).toBeUndefined();
    expect(resolvePath(5, "a")).toBeUndefined();
    expect(resolvePath(subject, "")).toBeUndefined();
  });

  it("ignores inherited properties and __proto__ paths", () => {
    expect(resolvePath({}, "__proto__")).toBeUndefined();
    expect(resolvePath({}, "constructor")).toBeUndefined();
    expect(resolvePath({}, "toString")).toBeUndefined();
    expect(resolvePath({}, "__proto__.polluted")).toBeUndefined();
    const parsed = JSON.parse('{"__proto__":{"x":1}}') as unknown; // an own data property
    expect(resolvePath(parsed, "__proto__.x")).toBe(1);
    expect(({} as Record<string, unknown>)["x"]).toBeUndefined();
  });

  it("survives throwing getters, proxies and cycles", () => {
    const getter = {
      get boom(): never {
        throw new Error("no");
      },
    };
    expect(resolvePath(getter, "boom")).toBeUndefined();
    const proxy = new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error("no"); }, has: () => { throw new Error("no"); } });
    expect(resolvePath(proxy, "a")).toBeUndefined();
    const cyc: Record<string, unknown> = {};
    cyc["self"] = cyc;
    expect(resolvePath(cyc, "self.self.self")).toBe(cyc);
  });
});

describe("evaluateRule operator truth tables (Req 6.1, 6.3)", () => {
  it("eq: strict primitive equality, NaN never equal, missing/null false", () => {
    expect(ev({ field: "a", eq: 1 }, { a: 1 })).toBe(true);
    expect(ev({ field: "a", eq: 1 }, { a: "1" })).toBe(false);
    expect(ev({ field: "a", eq: "x" }, { a: "x" })).toBe(true);
    expect(ev({ field: "a", eq: false }, { a: false })).toBe(true);
    expect(ev({ field: "a", eq: 0 }, { a: false })).toBe(false);
    expect(ev({ field: "a", eq: NaN }, { a: NaN })).toBe(false);
    expect(ev({ field: "a", eq: null }, { a: null })).toBe(false);
    expect(ev({ field: "a", eq: 1 }, {})).toBe(false);
    expect(ev({ field: "a", eq: 1 }, { a: [1] })).toBe(false);
  });

  it("in: primitive membership, strict", () => {
    expect(ev({ field: "a", in: [1, "x"] }, { a: "x" })).toBe(true);
    expect(ev({ field: "a", in: [1, "x"] }, { a: "1" })).toBe(false);
    expect(ev({ field: "a", in: [] }, { a: 1 })).toBe(false);
    expect(ev({ field: "a", in: [1] }, { a: [1] })).toBe(false);
    expect(ev({ field: "a", in: [null, 1] }, { a: null })).toBe(false);
    expect(ev({ field: "a", in: [1] }, {})).toBe(false);
  });

  it("lt / gt: finite numbers, strict inequality", () => {
    expect(ev({ field: "a", lt: 5 }, { a: 4 })).toBe(true);
    expect(ev({ field: "a", lt: 5 }, { a: 5 })).toBe(false);
    expect(ev({ field: "a", gt: 5 }, { a: 6 })).toBe(true);
    expect(ev({ field: "a", gt: 5 }, { a: 5 })).toBe(false);
    expect(ev({ field: "a", lt: 5 }, { a: "4" })).toBe(false);
    expect(ev({ field: "a", lt: 5 }, { a: -Infinity })).toBe(false);
    expect(ev({ field: "a", gt: 5 }, { a: NaN })).toBe(false);
    expect(ev({ field: "a", lt: 5 }, { a: null })).toBe(false);
    expect(ev({ field: "a", gt: 5 }, {})).toBe(false);
  });

  it("between: inclusive on both ends", () => {
    const r = { field: "a", between: [1, 3] };
    expect(ev(r, { a: 1 })).toBe(true);
    expect(ev(r, { a: 3 })).toBe(true);
    expect(ev(r, { a: 0.99 })).toBe(false);
    expect(ev(r, { a: 3.01 })).toBe(false);
    expect(ev(r, { a: "2" })).toBe(false);
    expect(ev(r, {})).toBe(false);
  });

  it("exists: null and undefined both count as absent", () => {
    expect(ev({ field: "a", exists: true }, { a: 0 })).toBe(true);
    expect(ev({ field: "a", exists: true }, { a: "" })).toBe(true);
    expect(ev({ field: "a", exists: true }, { a: null })).toBe(false);
    expect(ev({ field: "a", exists: true }, {})).toBe(false);
    expect(ev({ field: "a", exists: false }, {})).toBe(true);
    expect(ev({ field: "a", exists: false }, { a: null })).toBe(true);
    expect(ev({ field: "a", exists: false }, { a: 0 })).toBe(false);
  });

  it("contains: array element or substring", () => {
    expect(ev({ field: "a", contains: "x" }, { a: ["x", "y"] })).toBe(true);
    expect(ev({ field: "a", contains: "z" }, { a: ["x", "y"] })).toBe(false);
    expect(ev({ field: "a", contains: 1 }, { a: ["1"] })).toBe(false);
    expect(ev({ field: "a", contains: "ell" }, { a: "hello" })).toBe(true);
    expect(ev({ field: "a", contains: "" }, { a: "hello" })).toBe(true);
    expect(ev({ field: "a", contains: 1 }, { a: "a1" })).toBe(false);
    expect(ev({ field: "a", contains: "x" }, { a: 5 })).toBe(false);
    expect(ev({ field: "a", contains: "x" }, {})).toBe(false);
  });

  it("resolves dotted paths and array indices", () => {
    expect(ev({ field: "meta.x", eq: 2 }, { meta: { x: 2 } })).toBe(true);
    expect(ev({ field: "list.1", eq: "b" }, { list: ["a", "b"] })).toBe(true);
  });
});

describe("evaluateRule combinators", () => {
  const t: Rule = { field: "a", exists: true };
  const f: Rule = { field: "a", exists: false };
  const s = { a: 1 };

  it("all / any over empty lists", () => {
    expect(ev({ all: [] }, s)).toBe(true);
    expect(ev({ any: [] }, s)).toBe(false);
  });

  it("all / any / not combine", () => {
    expect(ev({ all: [t, t] }, s)).toBe(true);
    expect(ev({ all: [t, f] }, s)).toBe(false);
    expect(ev({ any: [f, t] }, s)).toBe(true);
    expect(ev({ any: [f, f] }, s)).toBe(false);
    expect(ev({ not: f }, s)).toBe(true);
    expect(ev({ not: { not: t } }, s)).toBe(true);
  });

  it("not over a missing field is true", () => {
    expect(ev({ not: { field: "missing", eq: 1 } }, {})).toBe(true);
    expect(ev({ not: { field: "missing", exists: true } }, {})).toBe(true);
  });
});

describe("evaluateRule totality edge cases (Req 6.4)", () => {
  it("malformed rules are false", () => {
    for (const rule of [
      null,
      undefined,
      0,
      "eq",
      [],
      {},
      { field: "a" },
      { eq: 1 },
      { field: 1, eq: 1 },
      { field: "a", foo: 1 },
      { field: "a", eq: 1, lt: 2 },
      { all: {} },
      { any: "x" },
      { all: [], any: [] },
      { all: [{ bogus: true }] },
      { field: "a", in: "x" },
      { field: "a", between: [1] },
      { field: "a", between: ["1", 3] },
      { field: "a", eq: {} },
    ]) {
      expect(ev(rule, { a: 1 })).toBe(false);
    }
  });

  it("any subject yields a boolean", () => {
    const rule: Rule = { any: [{ field: "a", eq: 1 }, { not: { field: "b", exists: true } }] };
    for (const subject of [undefined, null, 0, "s", [], {}, Symbol("x"), () => 1, 10n]) {
      expect(typeof ev(rule, subject)).toBe("boolean");
    }
  });

  it("rules with throwing getters or proxies are false", () => {
    const getter = {
      get all(): never {
        throw new Error("no");
      },
    };
    expect(ev(getter, {})).toBe(false);
    const proxy = new Proxy({}, { ownKeys: () => { throw new Error("no"); } });
    expect(ev(proxy, {})).toBe(false);
  });

  it("caps depth at MAX_RULE_DEPTH + 1", () => {
    const nest = (levels: number): unknown => {
      let rule: unknown = { field: "a", exists: true };
      for (let i = 1; i < levels; i++) rule = { all: [rule] };
      return rule;
    };
    expect(ev(nest(MAX_RULE_DEPTH + 1), { a: 1 })).toBe(true);
    expect(ev(nest(MAX_RULE_DEPTH + 2), { a: 1 })).toBe(false);
    expect(ev(nest(100_000), { a: 1 })).toBe(false); // no stack overflow
  });

  it("cyclic subjects and rules do not hang", () => {
    const cyc: Record<string, unknown> = { a: 1 };
    cyc["self"] = cyc;
    expect(ev({ field: "self.self.a", eq: 1 }, cyc)).toBe(true);
    const rule: { all: unknown[] } = { all: [] };
    rule.all.push(rule);
    expect(ev(rule, {})).toBe(false);
  });
});
