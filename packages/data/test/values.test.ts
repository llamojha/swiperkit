import { describe, expect, it } from "vitest";
import type { CompiledSource } from "../src/pipeline/values.js";
import {
  compileSource,
  compileTemplate,
  renderTemplate,
  resolveMeta,
  resolveText,
  resolveTrait,
  round4,
  toText,
} from "../src/pipeline/values.js";

const compile = (source: Parameters<typeof compileSource>[0]): CompiledSource => {
  const result = compileSource(source, ["deck", "map", "x"]);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

const template = (text: string, record: unknown) => {
  const parts = compileTemplate(text, ["t"]);
  if (!parts.ok) throw new Error(parts.error.message);
  return renderTemplate(parts.value, record);
};

describe("toText (Req 7.4, 7.5)", () => {
  it.each([
    ["  hi  ", "hi"],
    [42, "42"],
    [-1.5, "-1.5"],
    [0, "0"],
    ["", undefined],
    ["   ", undefined],
    [Number.NaN, undefined],
    [Number.POSITIVE_INFINITY, undefined],
    [true, undefined],
    [false, undefined],
    [null, undefined],
    [undefined, undefined],
    [["a"], undefined],
    [{ a: 1 }, undefined],
    [10n, undefined],
  ])("%s -> %s", (value, expected) => {
    expect(toText(value)).toBe(expected);
  });
});

describe("value sources (Req 7.1-7.3)", () => {
  const record = { a: { b: "  deep " }, n: 7, flag: true, none: null, empty: "  " };

  it("reads a field path with resolvePath", () => {
    expect(resolveText(compile("a.b"), record)).toBe("deep");
    expect(resolveText(compile("n"), record)).toBe("7");
    expect(resolveText(compile("flag"), record)).toBeUndefined();
    expect(resolveText(compile("none"), record)).toBeUndefined();
    expect(resolveText(compile("empty"), record)).toBeUndefined();
    expect(resolveText(compile("missing.path"), record)).toBeUndefined();
  });

  it("uses a constant, with null and non-text constants missing", () => {
    expect(resolveText(compile({ const: " x " }), record)).toBe("x");
    expect(resolveText(compile({ const: 3 }), record)).toBe("3");
    expect(resolveText(compile({ const: null }), record)).toBeUndefined();
    expect(resolveText(compile({ const: true }), record)).toBeUndefined();
    expect(resolveText(compile({ const: "" }), record)).toBeUndefined();
  });

  it("fills a template", () => {
    expect(resolveText(compile({ template: "{a.b} / {n}" }), record)).toBe("deep / 7");
  });
});

describe("templates (Req 2.3, 7.2)", () => {
  it("renders placeholders, literal text and escaped braces", () => {
    expect(template("{a} · {b}", { a: "x", b: 2 })).toBe("x · 2");
    expect(template("{{literal}} {a}", { a: "x" })).toBe("{literal} x");
    expect(template("a }} b {{ c", {})).toBe("a } b { c");
    expect(template("plain", {})).toBe("plain");
  });

  it("makes the whole value missing when any placeholder is missing", () => {
    expect(template("{a} {b}", { a: "x" })).toBeUndefined();
    expect(template("{a}", { a: true })).toBeUndefined();
    expect(template("{a}", { a: "  " })).toBeUndefined();
    expect(template("{a}", { a: [1] })).toBeUndefined();
  });

  it("trims the rendered value and treats an empty result as missing", () => {
    expect(resolveText(compile({ template: "  {a}  " }), { a: "x" })).toBe("x");
    expect(resolveText(compile({ template: "  " }), {})).toBeUndefined();
  });

  it("splits a template into literal and placeholder parts", () => {
    const parts = compileTemplate("a{b.c}d{{", ["t"]);
    expect(parts).toEqual({ ok: true, value: ["a", { path: "b.c" }, "d{"] });
  });

  it.each([
    ["unclosed placeholder", "{a"],
    ["lone closing brace", "a } b"],
    ["empty placeholder", "x {} y"],
    ["placeholder with spaces", "{ a }"],
    ["placeholder with a bad path", "{a..b}"],
    ["placeholder with a reserved segment", "{a.__proto__}"],
    ["escaped brace then lone closing brace", "{{a}"],
  ])("fails with invalid-template for %s", (_name, text) => {
    const result = compileTemplate(text, ["deck", "map", "title", "template"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid-template");
      expect(result.error.path).toEqual(["deck", "map", "title", "template"]);
    }
  });

  it("reports the template's own config path through compileSource", () => {
    const result = compileSource({ template: "{" }, ["deck", "map", "description"]);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-template", path: ["deck", "map", "description", "template"] },
    });
  });
});

describe("meta values (Req 7.6)", () => {
  const record = { s: "  v ", n: 3.5, t: true, f: false, nul: null, arr: [1], obj: {}, e: " ", inf: Infinity };

  it.each([
    ["s", "v"],
    ["n", 3.5],
    ["t", true],
    ["f", false],
    ["nul", undefined],
    ["arr", undefined],
    ["obj", undefined],
    ["e", undefined],
    ["inf", undefined],
    ["missing", undefined],
  ])("path %s -> %j", (path, expected) => {
    expect(resolveMeta(compile(path), record)).toBe(expected);
  });

  it("keeps constant types and renders templates as strings", () => {
    expect(resolveMeta(compile({ const: false }), record)).toBe(false);
    expect(resolveMeta(compile({ const: 2 }), record)).toBe(2);
    expect(resolveMeta(compile({ const: null }), record)).toBeUndefined();
    expect(resolveMeta(compile({ template: "{n}-{s}" }), record)).toBe("3.5-v");
  });
});

describe("trait weights (Req 8)", () => {
  const scaled = (value: unknown, scale: [number, number] = [0, 10]) =>
    resolveTrait({ field: "v", scale }, { v: value });

  it("scales into 0..1 and clamps both ends", () => {
    expect(scaled(5)).toBe(0.5);
    expect(scaled(0)).toBe(0);
    expect(scaled(10)).toBe(1);
    expect(scaled(-100)).toBe(0);
    expect(scaled(1e9)).toBe(1);
    expect(scaled(1, [-2, 2])).toBe(0.75);
  });

  it("rounds to 4 decimal places", () => {
    expect(scaled(1, [0, 3])).toBe(0.3333);
    expect(scaled(2, [0, 3])).toBe(0.6667);
    expect(round4(0.123449)).toBe(0.1234);
    expect(round4(0.123451)).toBe(0.1235);
  });

  it("normalises -0 to 0", () => {
    expect(Object.is(round4(-0), 0)).toBe(true);
    expect(Object.is(round4(-0.00001), 0)).toBe(true);
    expect(Object.is(scaled(-0), 0)).toBe(true);
    expect(Object.is(resolveTrait({ const: -0 as number }, {}), 0)).toBe(true);
  });

  it.each([["12"], [null], [true], [[1]], [undefined], [Number.NaN], [Number.POSITIVE_INFINITY]])(
    "omits the trait for non-numeric value %j",
    (value) => {
      expect(scaled(value)).toBeUndefined();
    },
  );

  it("omits the trait for a missing field", () => {
    expect(resolveTrait({ field: "nope", scale: [0, 1] }, {})).toBeUndefined();
  });

  it("omits the trait when scaling overflows to NaN", () => {
    expect(resolveTrait({ field: "v", scale: [-1e308, 1e308] }, { v: 1e308 })).toBeUndefined();
  });

  it("uses a constant weight, rounded", () => {
    expect(resolveTrait({ const: 0.5 }, {})).toBe(0.5);
    expect(resolveTrait({ const: 0.123456 }, {})).toBe(0.1235);
  });
});

describe("trait source forms (Req 8.1, 8.5-8.8)", () => {
  const diff = (a: unknown, b: unknown, scale: [number, number] = [-10, 10]) =>
    resolveTrait({ fields: ["a", "b"], combine: "difference", scale }, { a, b });
  const mean = (record: unknown, fields: string[] = ["a", "b"], scale: [number, number] = [0, 10]) =>
    resolveTrait({ fields, combine: "mean", scale }, record);

  it("keeps the forward scale unchanged: both clamps, midpoint, round4 of 1/3", () => {
    const fwd = (v: number) => resolveTrait({ field: "v", scale: [0, 10] }, { v });
    expect([fwd(-1), fwd(0), fwd(5), fwd(10), fwd(11)]).toEqual([0, 0, 0.5, 1, 1]);
    expect(resolveTrait({ field: "v", scale: [0, 3] }, { v: 1 })).toBe(0.3333);
  });

  it("falls with the value on a reversed scale [50, 0]", () => {
    const rev = (v: number) => resolveTrait({ field: "v", scale: [50, 0] }, { v });
    expect([rev(0), rev(25), rev(50), rev(-10), rev(60)]).toEqual([1, 0.5, 0, 1, 0]);
  });

  it("scales a difference, including a negative result and the clamp", () => {
    expect(diff(7, 3)).toBe(0.7);
    expect(diff(3, 7)).toBe(0.3);
    expect(diff(-30, 5)).toBe(0);
    expect(diff(30, 5)).toBe(1);
    expect(diff(2, 5, [0, 10])).toBe(0); // negative result clamps
  });

  it("averages 2 and 8 fields in declared order", () => {
    expect(mean({ a: 2, b: 8 })).toBe(0.5);
    const eight = ["a", "b", "c", "d", "e", "f", "g", "h"];
    expect(mean({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8 }, eight)).toBe(0.45);
  });

  it.each([
    ["a missing field", { a: 1 }],
    ["a numeric string", { a: 1, b: "2" }],
    ["null", { a: 1, b: null }],
    ["an array", { a: 1, b: [2] }],
    ["NaN", { a: 1, b: Number.NaN }],
    ["Infinity", { a: 1, b: Number.POSITIVE_INFINITY }],
  ])("omits a combined trait when one field is %s", (_name, record) => {
    expect(mean(record)).toBeUndefined();
    expect(resolveTrait({ fields: ["a", "b"], combine: "difference", scale: [0, 1] }, record)).toBeUndefined();
  });

  it("omits instead of throwing on overflow", () => {
    const max = Number.MAX_VALUE;
    expect(mean({ a: max, b: max })).toBeUndefined();
    expect(diff(max, -max)).toBeUndefined();
  });
});

