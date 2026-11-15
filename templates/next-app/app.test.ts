// Generic checks every SwiperKit app keeps (app-generator Req 1.7, 1.9). Do not weaken them to make an app pass:
// change the app. The same file runs for the template and for every app copied from it.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDeckAgainstConfig, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { describe, expect, it } from "vitest";

const appDir = dirname(fileURLToPath(import.meta.url));
const isTemplate = basename(dirname(appDir)) === "templates";
const read = (...parts: string[]) => readFileSync(join(appDir, ...parts), "utf8");
const readJson = (...parts: string[]): unknown => JSON.parse(read(...parts));

// Token files ship with @swiperkit/ui; the workspace link makes them reachable from any app folder.
const tokenDir = join(appDir, "node_modules", "@swiperkit", "ui", "src", "tokens");

async function loadConfig(): Promise<AppConfig> {
  const mod: { default: unknown } = await import("./swiper.config");
  const parsed = parseAppConfig(mod.default);
  if (!parsed.ok) throw new Error(`swiper.config.ts is invalid: ${JSON.stringify(parsed.issues)}`);
  return parsed.value;
}

function loadDeck(): Deck {
  const parsed = parseDeck(readJson("deck.json"));
  if (!parsed.ok) throw new Error(`deck.json is invalid: ${JSON.stringify(parsed.issues)}`);
  return parsed.value;
}

describe("config and deck", () => {
  it("swiper.config.ts parses", async () => {
    const config = await loadConfig();
    expect(config.app.id).toMatch(/^[a-z][a-z0-9-]*$/);
  });

  // create-app.mjs replaces only the id, so a copied app keeps the template's name and instruction until someone edits them.
  it.skipIf(isTemplate)("app.name and app.instruction are not the template values", async () => {
    const { app } = await loadConfig();
    expect(app.name, "set app.name in swiper.config.ts").not.toBe("Starter");
    expect(app.instruction, "set app.instruction in swiper.config.ts").not.toBe("Sort each card left or right.");
  });

  it("deck.json parses", () => {
    expect(loadDeck().cards.length).toBeGreaterThan(0);
  });

  it("the deck is compatible with the config", async () => {
    expect(checkDeckAgainstConfig(loadDeck(), await loadConfig())).toEqual([]);
  });

  it("the deck has 20 to 30 cards", () => {
    const count = loadDeck().cards.length;
    expect(count).toBeGreaterThanOrEqual(20);
    expect(count).toBeLessThanOrEqual(30);
  });

  it("every card names its source", () => {
    for (const card of loadDeck().cards) {
      expect(card.source.dataset, `card ${card.id}`).not.toBe("");
      expect(card.source.id, `card ${card.id}`).not.toBe("");
    }
  });

  it("deck.report.json exists and is valid JSON", () => {
    expect(readJson("deck.report.json")).toBeTypeOf("object");
  });
});

describe("no emoji", () => {
  const EMOJI = /\p{Extended_Pictographic}/u;

  it("config copy has none", async () => {
    const config = await loadConfig();
    const texts = [
      config.app.name,
      config.app.instruction,
      config.app.description ?? "",
      ...config.actions.map((a) => a.label),
      ...(config.theme.variants ?? []).map((v) => v.label),
      ...Object.values(config.copy ?? {}),
    ];
    for (const text of texts) expect(text, text).not.toMatch(EMOJI);
  });

  it("deck text has none", () => {
    for (const card of loadDeck().cards) {
      const texts = [card.title, card.description ?? "", card.explanation ?? "", card.glyph ?? "", card.image?.alt ?? ""];
      for (const text of texts) expect(text, `card ${card.id}`).not.toMatch(EMOJI);
    }
  });
});

// ---- theme: scope and contrast

type Block = { selector: string; decls: Map<string, string>; media: string };

/** Parses CSS into flat blocks; at-rule blocks are flattened and their prelude is kept in `media`. */
function parseCss(source: string): Block[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: Block[] = [];
  const walk = (chunk: string, media: string): void => {
    let i = 0;
    while (i < chunk.length) {
      const open = chunk.indexOf("{", i);
      if (open < 0) break;
      const head = chunk.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < chunk.length && depth > 0) {
        if (chunk[j] === "{") depth++;
        else if (chunk[j] === "}") depth--;
        j++;
      }
      const body = chunk.slice(open + 1, j - 1);
      if (head.startsWith("@")) {
        walk(body, head);
      } else {
        const decls = new Map<string, string>();
        for (const part of body.split(";")) {
          const colon = part.indexOf(":");
          if (colon < 0) continue;
          const name = part.slice(0, colon).trim();
          if (name !== "") decls.set(name, part.slice(colon + 1).trim());
        }
        blocks.push({ selector: head.replace(/\s+/g, " "), decls, media });
      }
      i = j;
    }
  };
  walk(text, "");
  return blocks;
}

const isVariant = (b: Block) => b.selector.includes("data-theme-variant");
const isMotion = (b: Block) => b.media.includes("prefers-reduced-motion");

function cascade(env: Map<string, string>, blocks: Block[], pick: (b: Block) => boolean): Map<string, string> {
  const out = new Map(env);
  for (const b of blocks) if (pick(b) && !isMotion(b)) for (const [k, v] of b.decls) out.set(k, v);
  return out;
}

function resolve(env: Map<string, string>, name: string, depth = 0): string | undefined {
  const value = env.get(name);
  if (value === undefined || depth > 5) return undefined;
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  return ref?.[1] !== undefined ? resolve(env, ref[1], depth + 1) : value;
}

function parseHex(value: string | undefined): [number, number, number] | undefined {
  if (value === undefined) return undefined;
  const long = /^#([0-9a-f]{6})$/i.exec(value);
  if (long?.[1] !== undefined) {
    const hex = long[1];
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  }
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  if (short?.[1] !== undefined) return [...short[1]].map((c) => parseInt(c + c, 16)) as [number, number, number];
  return undefined;
}

function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

type PairSpec = {
  minimum: { text: number; ui: number };
  pairs: { fg: string; bg: string; kind: "text" | "ui"; use: string }[];
};

describe("theme", () => {
  const theme = parseCss(read("theme.css"));
  const base = parseCss(readFileSync(join(tokenDir, "base.css"), "utf8"));
  const haunted = parseCss(readFileSync(join(tokenDir, "haunted.css"), "utf8"));
  const spec = JSON.parse(readFileSync(join(tokenDir, "required-pairs.json"), "utf8")) as PairSpec;

  it("is scoped to the app id and holds custom properties only", async () => {
    const config = await loadConfig();
    for (const b of theme) {
      if (!isVariant(b)) {
        expect(b.selector, "rename the scope in theme.css to your app id").toBe(`[data-app="${config.app.id}"]`);
      }
      for (const name of b.decls.keys()) expect(name, b.selector).toMatch(/^--sk-/);
    }
  });

  it("declares the Haunted variant that config lists", async () => {
    const config = await loadConfig();
    const ids = (config.theme.variants ?? []).map((v) => v.id);
    expect(ids).toContain("haunted");
    expect(theme.some(isVariant)).toBe(true);
  });

  const neutralEnv = () => cascade(cascade(new Map(), base, () => true), theme, (b) => !isVariant(b));
  const hauntedEnv = () => cascade(cascade(neutralEnv(), haunted, () => true), theme, isVariant);

  for (const [name, env] of [
    ["neutral", neutralEnv],
    ["haunted", hauntedEnv],
  ] as const) {
    it(`meets WCAG AA for every token pair in the ${name} variant`, () => {
      const values = env();
      for (const pair of spec.pairs) {
        const fgValue = resolve(values, `--sk-color-${pair.fg}`);
        const bgValue = resolve(values, `--sk-color-${pair.bg}`);
        const fg = parseHex(fgValue);
        const bg = parseHex(bgValue);
        const label = `${pair.fg} (${fgValue}) on ${pair.bg} (${bgValue}): ${pair.use}`;
        expect(fg, `${label} must be an opaque hex colour`).toBeDefined();
        expect(bg, `${label} must be an opaque hex colour`).toBeDefined();
        if (fg === undefined || bg === undefined) continue;
        expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(spec.minimum[pair.kind]);
      }
    });
  }
});

// ---- documents

describe("documents", () => {
  const TODO = /\bTODO\b/;
  const headings = {
    "ATTRIBUTION.md": ["Source", "Licence", "Retrieved", "Files", "Changes made", "Own work"],
    "README.md": ["Who it is for", "What it does", "Run", "Rebuild the deck", "Deploy", "Data"],
    "GENERATION.md": ["Brief", "Sample", "Decisions", "Build iterations", "Look and words", "Tests", "Core untouched", "Gaps"],
  } as const;

  for (const [file, expected] of Object.entries(headings)) {
    it(`${file} keeps its headings`, () => {
      const found = read(file)
        .split("\n")
        .filter((line) => line.startsWith("## "))
        .map((line) => line.slice(3).trim());
      for (const heading of expected) expect(found, `${file} needs "## ${heading}"`).toContain(heading);
    });
  }

  it.skipIf(isTemplate)("ATTRIBUTION.md and README.md have no TODO left", () => {
    for (const file of ["ATTRIBUTION.md", "README.md"]) expect(read(file), file).not.toMatch(TODO);
  });

  it.runIf(isTemplate)("the template documents carry TODO markers for the generator", () => {
    for (const file of ["ATTRIBUTION.md", "README.md", "GENERATION.md"]) expect(read(file), file).toMatch(TODO);
  });

  it("the shell holds no network call or API route", () => {
    expect(existsSync(join(appDir, "app", "api"))).toBe(false);
    expect(existsSync(join(appDir, "middleware.ts"))).toBe(false);
    for (const file of ["layout.tsx", "page.tsx", "Game.tsx"]) {
      expect(read("app", file), file).not.toMatch(/\bfetch\s*\(|use server/);
    }
  });
});
