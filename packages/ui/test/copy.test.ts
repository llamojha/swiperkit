import { describe, expect, it } from "vitest";
import { defaultCopy } from "../src/copy/defaults";
import { formatCopy, joinList, resolveCopy } from "../src/copy/copy";
import { classificationConfig } from "./fixtures";

describe("formatCopy", () => {
  it("fills named placeholders, numbers included", () => {
    expect(formatCopy("{a} of {b}", { a: 3, b: "eight" })).toBe("3 of eight");
  });
  it("leaves unknown placeholders empty", () => {
    expect(formatCopy("x{nope}y", {})).toBe("xy");
    expect(formatCopy("x{constructor}y", {})).toBe("xy");
  });
  it("treats doubled braces as literal braces", () => {
    expect(formatCopy("{{a}} is {a}", { a: 1 })).toBe("{a} is 1");
  });
});

describe("joinList", () => {
  it("joins with commas and the and-word", () => {
    expect(joinList([], "and")).toBe("");
    expect(joinList(["A"], "and")).toBe("A");
    expect(joinList(["A", "B"], "and")).toBe("A and B");
    expect(joinList(["A", "B", "C"], "and")).toBe("A, B and C");
  });
});

describe("resolveCopy precedence (Req 21.2)", () => {
  const config = {
    app: { instruction: "Do the thing." },
    copy: {
      "stat.points.label": "From config",
      "variants.haunted.stat.points.label": "From variant",
      "variants.haunted.stat.streak.label": "Variant streak",
    },
  };
  it("props, then variant, then config, then defaults", () => {
    const keyed = (sources: Parameters<typeof resolveCopy>[0]) => resolveCopy(sources);
    expect(keyed({ config, variant: "haunted", overrides: { "stat.points.label": "From props" } })("stat.points.label")).toBe("From props");
    expect(keyed({ config, variant: "haunted" })("stat.points.label")).toBe("From variant");
    expect(keyed({ config })("stat.points.label")).toBe("From config");
    expect(keyed({})("stat.points.label")).toBe(defaultCopy["stat.points.label"]);
  });
  it("ignores variant entries when no variant is active", () => {
    expect(resolveCopy({ config })("stat.streak.label")).toBe(defaultCopy["stat.streak.label"]);
    expect(resolveCopy({ config, variant: "haunted" })("stat.streak.label")).toBe("Variant streak");
  });
  it("hint.first falls back to the app instruction", () => {
    expect(resolveCopy({ config })("hint.first")).toBe("Do the thing.");
    expect(resolveCopy({ config, overrides: { "hint.first": "Custom" } })("hint.first")).toBe("Custom");
  });
  it("formats the resolved template and resolves unknown keys to empty text", () => {
    const copy = resolveCopy({ config });
    expect(copy("progress.value", { answered: 3, total: 8 })).toBe("3 of 8 cards finished");
    expect(copy("action.odd.sub")).toBe("");
    expect(resolveCopy({ overrides: { "action.odd.sub": "not every day" } })("action.odd.sub")).toBe("not every day");
  });
  it("does not read inherited object properties as copy", () => {
    expect(resolveCopy({ config: { app: { instruction: "" }, copy: {} } })("constructor" as never)).toBe("");
  });
});

describe("defaultCopy (Req 21.1)", () => {
  it("has no engine terms", () => {
    const banned = /\b(action id|mode|schema|strategy)\b/i;
    for (const [key, value] of Object.entries(defaultCopy)) expect(banned.test(value), key).toBe(false);
  });
  it("only uses placeholders that formatCopy can fill from the documented names", () => {
    const known = new Set(["position", "total", "answered", "value", "label", "percent", "action", "traits", "answer", "card", "points", "streak", "changes", "trait", "delta", "correct", "bestStreak", "title", "min", "max", "start", "limit"]);
    for (const [key, value] of Object.entries(defaultCopy)) {
      for (const m of value.matchAll(/\{([A-Za-z]+)\}/g)) expect(known.has(m[1] ?? ""), `${key}: ${m[1]}`).toBe(true);
    }
  });
  it("is used with the fixture config", () => {
    expect(resolveCopy({ config: classificationConfig() })("hint.first")).toContain("Sort each card");
  });
});
