import { closeSync, ftruncateSync, mkdirSync, openSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Input } from "@swiperkit/schema";
import { collect, makeApp, makeDir } from "./helpers.js";

const BOM = "\uFEFF";
const json = (path: string, recordsAt?: string): Input =>
  recordsAt === undefined ? { path, format: "json" } : { path, format: "json", recordsAt };
const jsonl = (path: string): Input => ({ path, format: "jsonl" });
const csv = (path: string): Input => ({ path, format: "csv" });

describe("json reader (Req 4.1-4.3, 3.5, 3.6)", () => {
  it("reads a root array in file order with zero-based indexes", async () => {
    const app = makeApp({ "d.json": '[{"a":1},{"a":2},3]' });
    expect(await collect(json("d.json"), app)).toEqual([
      { index: 0, value: { a: 1 } },
      { index: 1, value: { a: 2 } },
      { index: 2, value: 3 },
    ]);
  });

  it("reads the array at recordsAt", async () => {
    const app = makeApp({ "d.json": '{"data":{"items":[{"id":"x"}]}}' });
    expect(await collect(json("d.json", "data.items"), app)).toEqual([{ index: 0, value: { id: "x" } }]);
  });

  it("strips one leading byte-order mark", async () => {
    const app = makeApp({ "d.json": `${BOM}[{"a":1}]` });
    expect(await collect(json("d.json"), app)).toEqual([{ index: 0, value: { a: 1 } }]);
  });

  it("fails with invalid-json", async () => {
    const app = makeApp({ "d.json": '[{"a":' });
    const [item] = await collect(json("d.json"), app);
    expect(item).toMatchObject({ error: { code: "invalid-json" } });
  });

  it.each([
    ["an object at the root", '{"a":1}', undefined],
    ["a missing recordsAt target", '{"a":[]}', "b"],
    ["a non-array recordsAt target", '{"a":{"b":1}}', "a"],
  ])("fails with records-not-array for %s", async (_name, text, recordsAt) => {
    const app = makeApp({ "d.json": text });
    expect(await collect(json("d.json", recordsAt), app)).toMatchObject([
      { error: { code: "records-not-array" } },
    ]);
  });

  it("returns an empty stream for an empty array", async () => {
    const app = makeApp({ "d.json": "[]" });
    expect(await collect(json("d.json"), app)).toEqual([]);
  });
});

describe("jsonl reader (Req 5.1-5.4, 3.5, 3.6)", () => {
  it("reads one value per line with LF and CRLF endings", async () => {
    const app = makeApp({ "d.jsonl": '{"a":1}\r\n{"a":2}\n{"a":3}' });
    expect(await collect(jsonl("d.jsonl"), app)).toEqual([
      { index: 0, line: 1, value: { a: 1 } },
      { index: 1, line: 2, value: { a: 2 } },
      { index: 2, line: 3, value: { a: 3 } },
    ]);
  });

  it("skips blank and whitespace-only lines without counting them as records", async () => {
    const app = makeApp({ "d.jsonl": '\n{"a":1}\n   \n\t\n{"a":2}\n\n' });
    expect(await collect(jsonl("d.jsonl"), app)).toEqual([
      { index: 0, line: 2, value: { a: 1 } },
      { index: 1, line: 5, value: { a: 2 } },
    ]);
  });

  it("yields a malformed line with its number and keeps reading", async () => {
    const app = makeApp({ "d.jsonl": '{"a":1}\n{oops\n{"a":3}\n' });
    expect(await collect(jsonl("d.jsonl"), app)).toEqual([
      { index: 0, line: 1, value: { a: 1 } },
      { malformed: { index: 1, line: 2 } },
      { index: 2, line: 3, value: { a: 3 } },
    ]);
  });

  it("yields non-object JSON values as records (the collector drops them)", async () => {
    const app = makeApp({ "d.jsonl": '[1]\n"s"\nnull\n' });
    const items = await collect(jsonl("d.jsonl"), app);
    expect(items.map((i) => ("value" in i ? i.value : "malformed"))).toEqual([[1], "s", null]);
  });

  it("strips a leading byte-order mark", async () => {
    const app = makeApp({ "d.jsonl": `${BOM}{"a":1}\n` });
    expect(await collect(jsonl("d.jsonl"), app)).toEqual([{ index: 0, line: 1, value: { a: 1 } }]);
  });

  it("decodes multi-byte characters that straddle stream chunks", async () => {
    const lines = Array.from({ length: 4000 }, (_, i) => JSON.stringify({ i, text: "héllo wörld ✓ 日本語" }));
    const app = makeApp({ "d.jsonl": `${lines.join("\r\n")}\r\n` });
    const items = await collect(jsonl("d.jsonl"), app);
    expect(items).toHaveLength(4000);
    expect(items[3999]).toEqual({ index: 3999, line: 4000, value: { i: 3999, text: "héllo wörld ✓ 日本語" } });
  });

  it("returns an empty stream for an empty file", async () => {
    const app = makeApp({ "d.jsonl": "" });
    expect(await collect(jsonl("d.jsonl"), app)).toEqual([]);
  });
});

describe("csv reader (Req 6, 3.5, 3.6)", () => {
  it("yields indexed records and strips the byte-order mark from the first header", async () => {
    const app = makeApp({ "d.csv": `${BOM}id,n\n1,a\n2,b\n` });
    expect(await collect(csv("d.csv"), app)).toEqual([
      { index: 0, value: { id: 1, n: "a" } },
      { index: 1, value: { id: 2, n: "b" } },
    ]);
  });

  it("surfaces parser errors with the configured path", async () => {
    const app = makeApp({ "d.csv": "a\n1,2\n" });
    const [item] = await collect(csv("d.csv"), app);
    expect(item).toMatchObject({ error: { code: "csv-parse-error", details: { line: 2 } } });
    expect(JSON.stringify(item)).toContain("d.csv");
    expect(JSON.stringify(item)).not.toContain(app);
  });

  it("surfaces header conflicts", async () => {
    const app = makeApp({ "d.csv": "a,a.b\n1,2\n" });
    expect(await collect(csv("d.csv"), app)).toMatchObject([{ error: { code: "csv-header-conflict" } }]);
  });
});

describe("input paths (Req 3.1-3.4, 19.3)", () => {
  it("resolves paths relative to the app folder, including subfolders", async () => {
    const app = makeApp({ "data/raw/d.json": "[1]" });
    expect(await collect(json("data/raw/d.json"), app)).toEqual([{ index: 0, value: 1 }]);
  });

  it("fails with input-not-found naming the configured path, not the absolute path", async () => {
    const app = makeApp({});
    const items = await collect(jsonl("missing.jsonl"), app);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ error: { code: "input-not-found" } });
    const text = JSON.stringify(items[0]);
    expect(text).toContain("missing.jsonl");
    expect(text).not.toContain(app);
  });

  it("treats a directory as not found", async () => {
    const app = makeApp({ "dir/x.json": "[]" });
    expect(await collect(json("dir"), app)).toMatchObject([{ error: { code: "input-not-found" } }]);
  });

  it("fails with input-not-found when the app folder does not exist", async () => {
    expect(await collect(json("d.json"), join(makeDir(), "nope"))).toMatchObject([
      { error: { code: "input-not-found" } },
    ]);
  });

  it.each(["../outside.json", "a/../../outside.json"])("rejects %s as outside the app folder", async (path) => {
    const root = makeApp({ "outside.json": "[1]", "app/a/keep": "" });
    const items = await collect(json(path), join(root, "app"));
    expect(items).toMatchObject([{ error: { code: "input-outside-app" } }]);
    expect(JSON.stringify(items)).not.toContain(root);
  });

  it("rejects an absolute path outside the app folder", async () => {
    const root = makeApp({ "outside.json": "[1]", "app/keep": "" });
    expect(await collect(json(join(root, "outside.json")), join(root, "app"))).toMatchObject([
      { error: { code: "input-outside-app" } },
    ]);
  });

  it("rejects an input symlinked to a file outside the app folder", async () => {
    const root = makeApp({ "outside.json": "[1]", "app/keep": "" });
    symlinkSync(join(root, "outside.json"), join(root, "app", "link.json"));
    expect(await collect(json("link.json"), join(root, "app"))).toMatchObject([
      { error: { code: "input-outside-app" } },
    ]);
  });

  it("rejects an input under a symlinked folder that leads outside the app folder", async () => {
    const root = makeApp({ "elsewhere/d.json": "[1]", "app/keep": "" });
    symlinkSync(join(root, "elsewhere"), join(root, "app", "data"));
    expect(await collect(json("data/d.json"), join(root, "app"))).toMatchObject([
      { error: { code: "input-outside-app" } },
    ]);
  });

  it("accepts a symlink that stays inside the app folder", async () => {
    const app = makeApp({ "real/d.json": "[1]" });
    mkdirSync(join(app, "links"));
    symlinkSync(join(app, "real", "d.json"), join(app, "links", "d.json"));
    expect(await collect(json("links/d.json"), app)).toEqual([{ index: 0, value: 1 }]);
  });

  it("fails with input-too-large for json and csv over 512 MiB", async () => {
    const app = makeApp({});
    for (const name of ["big.json", "big.csv"]) {
      const fd = openSync(join(app, name), "w");
      ftruncateSync(fd, 513 * 1024 * 1024); // sparse file, no disk used
      closeSync(fd);
    }
    expect(await collect(json("big.json"), app)).toMatchObject([{ error: { code: "input-too-large" } }]);
    expect(await collect(csv("big.csv"), app)).toMatchObject([{ error: { code: "input-too-large" } }]);
  });

  it("never throws, even for odd paths", async () => {
    const app = makeApp({});
    writeFileSync(join(app, "ok.json"), "[]");
    for (const path of ["", ".", "\0bad", "ok.json/"]) {
      await expect(collect(json(path), app)).resolves.toBeInstanceOf(Array);
    }
  });
});
