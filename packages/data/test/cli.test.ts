import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs, runCli } from "../src/index.js";
import type { CliIo } from "../src/index.js";
import { makeApp, makeDir } from "./helpers.js";

const ALPHA = fileURLToPath(new URL("./fixtures/alpha/", import.meta.url));
const alphaConfig = JSON.parse(readFileSync(`${ALPHA}config.json`, "utf8")) as Record<string, unknown>;
const alphaItems = readFileSync(`${ALPHA}items.jsonl`, "utf8");
const expectedDeck = readFileSync(`${ALPHA}expected.deck.json`, "utf8");
const expectedReport = readFileSync(`${ALPHA}expected.report.json`, "utf8");

const configModule = (config: unknown): string => `export default ${JSON.stringify(config)};\n`;

function makeIo(cwd: string): CliIo & { out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { cwd, out, err, stdout: (l) => void out.push(l), stderr: (l) => void err.push(l) };
}

async function run(cwd: string, argv: string[]): Promise<{ code: number; out: string[]; err: string[] }> {
  const io = makeIo(cwd);
  const code = await runCli(argv, io);
  return { code, out: io.out, err: io.err };
}

const alphaApp = (config: unknown = alphaConfig, name = "swiper.config.mjs"): string =>
  makeApp({ [name]: configModule(config), "items.jsonl": alphaItems });

describe("parseArgs (Req 18.1, 18.4)", () => {
  it("parses every option, in both `--opt value` and `--opt=value` forms", () => {
    const parsed = parseArgs(["build", "--cwd", "app", "--config=c.mjs", "--out", "o.json", "--report", "r.json", "--check", "--quiet"]);
    expect(parsed).toEqual({
      ok: true,
      value: { command: "build", cwd: "app", config: "c.mjs", out: "o.json", report: "r.json", check: true, quiet: true },
    });
  });

  it("defaults check and quiet to off and leaves paths unset", () => {
    expect(parseArgs(["build"])).toEqual({ ok: true, value: { command: "build", check: false, quiet: false } });
  });

  it("answers --help before anything else", () => {
    expect(parseArgs(["--help"])).toEqual({ ok: true, value: { command: "help" } });
    expect(parseArgs(["build", "--bogus", "--help"])).toEqual({ ok: true, value: { command: "help" } });
  });

  it.each([
    [[], "Missing command"],
    [["deploy"], "Unknown command"],
    [["build", "--bogus"], "Unknown option"],
    [["build", "--out"], "needs a value"],
    [["build", "--out", "--check"], "needs a value"],
    [["build", "--check=1"], "does not take a value"],
  ])("rejects %j as a usage error", (argv, text) => {
    const parsed = parseArgs(argv);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.code).toBe("usage");
      expect(parsed.error.message).toContain(text);
    }
  });
});

describe("runCli exit codes (Req 18.5, 18.6, 18.7)", () => {
  it("exit 0: builds both files, byte-identical to the golden expectations, and prints the summary", async () => {
    const app = alphaApp();
    const { code, out, err } = await run(app, ["build"]);
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(readFileSync(join(app, "deck.json"), "utf8")).toBe(expectedDeck);
    expect(readFileSync(join(app, "deck.report.json"), "utf8")).toBe(expectedReport);
    expect(out[0]).toMatch(/^deck\.json: 20 cards \(40 read, \d+ filtered out, \d+ dropped, \d+ candidates\)$/);
    expect(out[1]).toMatch(/^deck\.report\.json: \d+ warnings$/);
    expect(readdirSync(app).filter((n) => n.includes(".tmp-"))).toEqual([]);
  });

  it("prints each warning as `warning <code>: <message>`, and --quiet hides summary and warnings", async () => {
    const small = { ...alphaConfig, deck: { ...(alphaConfig["deck"] as object), select: { size: 5, seed: 1 } } };
    const app = alphaApp(small);
    const loud = await run(app, ["build"]);
    expect(loud.code).toBe(0);
    expect(loud.out.some((l) => l.startsWith("warning deck-size-outside-recommended: "))).toBe(true);
    const quiet = await run(app, ["build", "--quiet"]);
    expect(quiet.code).toBe(0);
    expect(quiet.out).toEqual([]);
  });

  it("exit 0 for --check on fresh files; exit 3 when a file is different or missing; nothing is written", async () => {
    const app = alphaApp();
    expect((await run(app, ["build"])).code).toBe(0);
    expect((await run(app, ["build", "--check"])).code).toBe(0);

    writeFileSync(join(app, "deck.json"), "{}\n");
    const different = await run(app, ["build", "--check"]);
    expect(different.code).toBe(3);
    expect(different.err).toEqual(["check: deck.json differs from a fresh build; run pnpm deck:build"]);
    expect(readFileSync(join(app, "deck.json"), "utf8")).toBe("{}\n");

    const fresh = alphaApp();
    const missing = await run(fresh, ["build", "--check"]);
    expect(missing.code).toBe(3);
    expect(missing.err).toHaveLength(2);
    expect(missing.err[0]).toContain("deck.json is missing");
    expect(existsSync(join(fresh, "deck.json"))).toBe(false);
    expect(existsSync(join(fresh, "deck.report.json"))).toBe(false);
  });

  it("exit 2 for usage errors, including paths outside --cwd", async () => {
    const app = alphaApp();
    for (const argv of [["nope"], ["build", "--bogus"], ["build", "--out", "../deck.json"], ["build", "--report", "/tmp/r.json"], ["build", "--config", "../swiper.config.mjs"]]) {
      const { code, err } = await run(app, argv);
      expect(code, argv.join(" ")).toBe(2);
      expect(err[0]).toMatch(/^error usage: /);
    }
    expect((await run(app, ["build", "--out", "x.json", "--report", "x.json"])).code).toBe(2);
    expect(readdirSync(app).sort()).toEqual(["items.jsonl", "swiper.config.mjs"]);
  });

  it("exit 0 for --help, printing usage on stdout", async () => {
    const { code, out } = await run(makeDir(), ["--help"]);
    expect(code).toBe(0);
    expect(out[0]).toMatch(/^Usage: swiperkit-deck build/);
  });

  describe("exit 1 leaves existing files untouched (Req 18.5)", () => {
    async function failing(files: Record<string, string>, argv: string[] = ["build"]) {
      const app = makeApp({ "deck.json": "OLD DECK\n", "deck.report.json": "OLD REPORT\n", ...files });
      const result = await run(app, argv);
      expect(result.code).toBe(1);
      expect(readFileSync(join(app, "deck.json"), "utf8")).toBe("OLD DECK\n");
      expect(readFileSync(join(app, "deck.report.json"), "utf8")).toBe("OLD REPORT\n");
      expect(readdirSync(app).filter((n) => n.includes(".tmp-"))).toEqual([]);
      return result;
    }

    it("config-not-found", async () => {
      const { err } = await failing({});
      expect(err[0]).toMatch(/^error config-not-found: /);
      const named = await failing({}, ["build", "--config", "missing.mjs"]);
      expect(named.err[0]).toContain("missing.mjs");
    });

    it("config-load-failed: a config that throws, and one with no export", async () => {
      const thrown = await failing({ "swiper.config.mjs": 'throw new Error("boom");\n' });
      expect(thrown.err[0]).toMatch(/^error config-load-failed: .*boom/);
      const empty = await failing({ "swiper.config.mjs": "export const other = 1;\n" });
      expect(empty.err[0]).toMatch(/^error config-load-failed: .*neither a default export nor a `config` export/);
    });

    it("loads the `config` export when there is no default export", async () => {
      const app = makeApp({ "swiper.config.mjs": `export const config = ${JSON.stringify(alphaConfig)};\n`, "items.jsonl": alphaItems });
      expect((await run(app, ["build"])).code).toBe(0);
    });

    it("invalid-config, printed as `error <code> at <path>: <message>` without repeating the path", async () => {
      const bad = { ...alphaConfig, deck: { ...(alphaConfig["deck"] as { select: object }), select: { size: 5000, seed: 1 } } };
      const { err } = await failing({ "swiper.config.mjs": configModule(bad), "items.jsonl": alphaItems });
      expect(err[0]).toMatch(/^error invalid-config at deck\.select\.size: (?!deck\.select\.size)/);
    });

    it("input-not-found and input-outside-app", async () => {
      const missing = await failing({ "swiper.config.mjs": configModule(alphaConfig) });
      expect(missing.err[0]).toMatch(/^error input-not-found: .*"items\.jsonl"/);
      const escaping = { ...alphaConfig, deck: { ...(alphaConfig["deck"] as object), input: { path: "../items.jsonl", format: "jsonl" } } };
      const outside = await failing({ "swiper.config.mjs": configModule(escaping) });
      expect(outside.err[0]).toMatch(/^error input-outside-app: /);
    });

    it("never prints an absolute path", async () => {
      const app = makeApp({ "swiper.config.mjs": 'import "./nope.mjs";\nexport default {};\n' });
      const { err } = await run(app, ["build"]);
      expect(err.join("\n")).not.toContain(app);
    });

    it("write-failed: the second temp file cannot be written, so the first is not renamed either", async () => {
      const app = alphaApp();
      writeFileSync(join(app, "deck.json"), "OLD DECK\n");
      const { code, err } = await run(app, ["build", "--report", "no-such-dir/report.json"]);
      expect(code).toBe(1);
      expect(err[0]).toMatch(/^error write-failed: /);
      expect(readFileSync(join(app, "deck.json"), "utf8")).toBe("OLD DECK\n");
      expect(readdirSync(app).filter((n) => n.includes(".tmp-"))).toEqual([]);
    });
  });

  it("writes the same bytes when run from a different working directory with --cwd (Req 16.3)", async () => {
    const app = alphaApp();
    const elsewhere = makeDir();
    expect((await run(elsewhere, ["build", "--cwd", app])).code).toBe(0);
    const fromElsewhere = readFileSync(join(app, "deck.json"), "utf8");
    const own = alphaApp();
    expect((await run(own, ["build"])).code).toBe(0);
    expect(fromElsewhere).toBe(readFileSync(join(own, "deck.json"), "utf8"));
    expect(readdirSync(elsewhere)).toEqual([]);
    expect((await run(elsewhere, ["build", "--cwd", app, "--check"])).code).toBe(0);
  });

  it("honours --config, --out and --report names inside the app folder", async () => {
    const app = alphaApp(alphaConfig, "custom.config.mjs");
    mkdirSync(join(app, "build"));
    const { code, out } = await run(app, ["build", "--config", "custom.config.mjs", "--out", "build/d.json", "--report", "build/r.json"]);
    expect(code).toBe(0);
    expect(out[0]).toMatch(/^build\/d\.json: /);
    expect(readFileSync(join(app, "build", "d.json"), "utf8")).toBe(expectedDeck);
    expect(readFileSync(join(app, "build", "r.json"), "utf8")).toBe(expectedReport);
  });
});
