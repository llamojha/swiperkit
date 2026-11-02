import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/index.js";

function parse(text: string) {
  const result = parseCsv(text);
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

function fail(text: string) {
  const result = parseCsv(text);
  if (result.ok) throw new Error("expected a CSV error");
  return result.error;
}

describe("parseCsv structure (Req 6.1, 6.2)", () => {
  it("maps rows to objects keyed by the header row", () => {
    expect(parse("id,name\n1,Ada\n2,Bo\n")).toEqual([
      { id: 1, name: "Ada" },
      { id: 2, name: "Bo" },
    ]);
  });

  it("accepts CRLF endings and a missing final newline", () => {
    expect(parse("a,b\r\nx,y\r\nz,w")).toEqual([
      { a: "x", b: "y" },
      { a: "z", b: "w" },
    ]);
  });

  it("handles quotes, escaped quotes, commas and line breaks inside quoted fields", () => {
    const rows = parse('a,b\n"x, y","say ""hi"""\n"two\nlines","tail"\n');
    expect(rows).toEqual([
      { a: "x, y", b: 'say "hi"' },
      { a: "two\nlines", b: "tail" },
    ]);
  });

  it("keeps CRLF inside a quoted field and strips it at the record end", () => {
    expect(parse('a\r\n"x\r\ny"\r\n')).toEqual([{ a: "x\r\ny" }]);
  });

  it("skips blank lines and returns no records for a header-only or empty file", () => {
    expect(parse("a\n\n1\n\n")).toEqual([{ a: 1 }]);
    expect(parse("a,b\n")).toEqual([]);
    expect(parse("")).toEqual([]);
  });

  it("treats missing trailing cells as empty and omits them", () => {
    expect(parse("a,b,c\n1\n")).toEqual([{ a: 1 }]);
  });
});

describe("parseCsv cells (Req 6.4, 6.5)", () => {
  it("omits empty cells so the field is missing", () => {
    const [row] = parse("a,b,c\n,x,\n");
    expect(row).toEqual({ b: "x" });
    expect(Object.hasOwn(row as object, "a")).toBe(false);
  });

  it.each([
    ["42", 42],
    ["-7", -7],
    ["0", 0],
    ["1.50", 1.5],
    ["-0.25", -0.25],
    ["1e3", 1000],
    ["2.5E-1", 0.25],
    ["-0", 0],
    ["007", "007"],
    ["+5", "+5"],
    [" 5", " 5"],
    ["5.", "5."],
    [".5", ".5"],
    ["0x10", "0x10"],
    ["1e999", "1e999"],
    ["9007199254740993", "9007199254740993"],
    ["9007199254740991", 9007199254740991],
    ["abc", "abc"],
    ["true", "true"],
  ])("types cell %j as %j", (cell, expected) => {
    const [row] = parse(`v\n${cell}\n`);
    expect(row).toEqual({ v: expected });
    expect(Object.is((row as { v: unknown }).v, -0)).toBe(false);
  });
});

describe("parseCsv headers (Req 6.3)", () => {
  it("builds nested objects from dotted headers", () => {
    expect(parse("id,a.b,a.c.d\n1,x,2\n")).toEqual([{ id: 1, a: { b: "x", c: { d: 2 } } }]);
  });

  it.each([
    ["duplicate header", "a,a\n1,2\n"],
    ["parent after child", "a.b,a\n1,2\n"],
    ["child after parent", "a,a.b\n1,2\n"],
    ["deep parent after child", "a.b.c,a.b\n1,2\n"],
    ["duplicate dotted header", "a.b,a.b\n1,2\n"],
  ])("fails with csv-header-conflict on %s", (_name, text) => {
    expect(fail(text).code).toBe("csv-header-conflict");
  });

  it("ignores columns with an empty header and rejects empty segments", () => {
    expect(parse(",a\n1,2\n")).toEqual([{ a: 2 }]);
    expect(fail("a..b\n1\n").code).toBe("csv-parse-error");
  });

  it("never lets a header touch the prototype", () => {
    const [row] = parse("__proto__.polluted,constructor.prototype.x\n1,2\n");
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
    expect(Object.hasOwn(row as object, "__proto__")).toBe(true);
  });
});

describe("parseCsv errors name the line (Req 6.6)", () => {
  it("rejects a record with more cells than headers", () => {
    const error = fail("a,b\n1,2\n3,4,5\n");
    expect(error.code).toBe("csv-parse-error");
    expect(error.details).toEqual({ line: 3 });
    expect(error.message).toContain("line 3");
  });

  it("rejects a trailing comma that adds a cell", () => {
    expect(fail("a,b\n1,2,\n").code).toBe("csv-parse-error");
  });

  it("rejects an unclosed quote and names the line it opened on", () => {
    const error = fail('a,b\n1,2\n3,"open\nnever closed');
    expect(error.code).toBe("csv-parse-error");
    expect(error.details).toEqual({ line: 3 });
  });

  it("rejects text after a closing quote", () => {
    expect(fail('a\n"x"y\n').code).toBe("csv-parse-error");
  });

  it("counts physical lines through multi-line quoted fields", () => {
    expect(fail('a,b\n"1\n2\n3",x\n1,2,3\n').details).toEqual({ line: 5 });
  });
});
