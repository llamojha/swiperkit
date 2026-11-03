// FoodSense data and config checks (foodsense requirements 3.2, 6.2, 7.7, 17.1-17.4).
// The generic checks stay in app.test.ts; this file holds what is specific to this app.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDeckAgainstConfig, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { describe, expect, it } from "vitest";
import { FOOD_ART, STAT_ICONS, STATE_ICONS } from "./art";

const appDir = dirname(fileURLToPath(import.meta.url));
const readJson = (...parts: string[]): unknown => JSON.parse(readFileSync(join(appDir, ...parts), "utf8"));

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

const LABEL: Record<string, string> = { everyday: "everyday food", sometimes: "sometimes food" };

describe("config and deck (Req 7.7, 17.1)", () => {
  it("swiper.config.ts parses", async () => {
    expect((await loadConfig()).app.id).toBe("foodsense");
  });

  it("deck.json parses", () => {
    expect(loadDeck().cards.length).toBeGreaterThan(0);
  });

  it("the deck is compatible with the config", async () => {
    expect(checkDeckAgainstConfig(loadDeck(), await loadConfig())).toEqual([]);
  });
});

describe("deck shape (Req 17.3)", () => {
  it("has 20 cards, 10 per action", () => {
    const cards = loadDeck().cards;
    expect(cards).toHaveLength(20);
    expect(cards.filter((c) => c.expected === "sometimes")).toHaveLength(10);
    expect(cards.filter((c) => c.expected === "everyday")).toHaveLength(10);
  });
});

describe("explanations (Req 6.1, 6.2, 17.2)", () => {
  it("every card has an explanation naming its expected group", () => {
    for (const card of loadDeck().cards) {
      const group = card.expected;
      expect(group, `card ${card.id} expected`).toBeDefined();
      expect(card.explanation ?? "", `card ${card.id} explanation`).not.toBe("");
      expect(card.explanation?.toLowerCase(), `card ${card.id}`).toContain(LABEL[String(group)]);
    }
  });

  it("no explanation names the other group", () => {
    for (const card of loadDeck().cards) {
      const other = card.expected === "everyday" ? LABEL["sometimes"] : LABEL["everyday"];
      expect(card.explanation?.toLowerCase(), `card ${card.id}`).not.toContain(other);
    }
  });
});

describe("sources (Req 17.2)", () => {
  it("every card has a source.url", () => {
    for (const card of loadDeck().cards) {
      expect(card.source.url, `card ${card.id}`).toMatch(/^https:\/\/world\.openfoodfacts\.org\/product\/\d+$/);
    }
  });
});

describe("brand-free text (Req 3.2, 17.4)", () => {
  const blocklist = (readJson("data", "brand-blocklist.json") as string[]).map((t) => t.toLowerCase());

  it("the blocklist is not empty", () => {
    expect(blocklist.length).toBeGreaterThan(0);
  });

  it("no title, facts line or explanation contains a blocklisted term", () => {
    for (const card of loadDeck().cards) {
      const fields: [string, string][] = [
        ["title", card.title],
        ["description", card.description ?? ""],
        ["explanation", card.explanation ?? ""],
      ];
      for (const [name, text] of fields) {
        const lower = text.toLowerCase();
        for (const term of blocklist) expect(lower, `card ${card.id} ${name} contains "${term}"`).not.toContain(term);
      }
    }
  });
});

describe("art coverage (Req 8.6, 17.2)", () => {
  const cards = loadDeck().cards;

  it("every card has an illustration, and the failure names the card", () => {
    const missing = cards.filter((c) => !(String(c.meta?.["art"]) in FOOD_ART)).map((c) => `${c.id} (${String(c.meta?.["art"])})`);
    expect(missing, `cards without an illustration: ${missing.join(", ")}`).toEqual([]);
  });

  it("every illustration is used by a card, so no art goes stale", () => {
    const used = new Set(cards.map((c) => String(c.meta?.["art"])));
    const unused = Object.keys(FOOD_ART).filter((key) => !used.has(key));
    expect(unused, `illustrations no card uses: ${unused.join(", ")}`).toEqual([]);
  });

  it("has an icon for every stat the classification row shows and for every state screen", () => {
    expect(Object.keys(STAT_ICONS).sort()).toEqual(["points", "remaining", "streak"]);
    expect(Object.keys(STATE_ICONS).sort()).toEqual(["empty", "error", "loading", "resume"]);
  });
});

// ---- theme: colour roles and contrast (Req 8.3, 12.2, 17.5)

type Block = { selector: string; decls: Map<string, string>; media: string };

/** Flat CSS blocks; at-rule blocks are flattened and their prelude kept in `media`. */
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
      if (head.startsWith("@")) walk(body, head);
      else {
        const decls = new Map<string, string>();
        for (const part of body.split(";")) {
          const colon = part.indexOf(":");
          if (colon > 0) decls.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
        }
        blocks.push({ selector: head.replace(/\s+/g, " "), decls, media });
      }
      i = j;
    }
  };
  walk(text, "");
  return blocks;
}

const tokenDir = join(appDir, "node_modules", "@swiperkit", "ui", "src", "tokens");
const isVariant = (b: Block) => b.selector.includes("data-theme-variant");
const apply = (env: Map<string, string>, blocks: Block[], pick: (b: Block) => boolean): Map<string, string> => {
  const out = new Map(env);
  for (const b of blocks) if (pick(b) && !b.media.includes("prefers-reduced-motion")) for (const [k, v] of b.decls) out.set(k, v);
  return out;
};

function resolveToken(env: Map<string, string>, name: string, depth = 0): string | undefined {
  const value = env.get(name);
  const ref = value === undefined ? null : /^var\((--[a-z0-9-]+)\)$/.exec(value);
  return ref?.[1] !== undefined && depth < 5 ? resolveToken(env, ref[1], depth + 1) : value;
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const ratio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("theme (Req 8.3, 12.2, 17.5)", () => {
  const theme = parseCss(readFileSync(join(appDir, "theme.css"), "utf8"));
  const base = parseCss(readFileSync(join(tokenDir, "base.css"), "utf8"));
  const haunted = parseCss(readFileSync(join(tokenDir, "haunted.css"), "utf8"));
  const neutralEnv = apply(apply(new Map(), base, () => true), theme, (b) => !isVariant(b));
  const hauntedEnv = apply(apply(neutralEnv, haunted, () => true), theme, isVariant);

  it("every illustration has its three colour roles, in the base theme and in Haunted", () => {
    for (const [name, env] of [["base", neutralEnv], ["haunted", hauntedEnv]] as const) {
      for (const key of Object.keys(FOOD_ART)) {
        for (const role of ["1", "2", "3"]) {
          const value = resolveToken(env, `--sk-scene-${key}-${role}`);
          expect(value, `${name}: --sk-scene-${key}-${role}`).toMatch(/^#[0-9a-f]{6}$/i);
        }
      }
    }
  });

  // The pairs are the FoodSense and Haunted tables of docs/design/README.md "Contrast". Each hex must be a
  // colour the variant really has, and each pair must meet the ratio the table asks for.
  const readme = readFileSync(join(appDir, "..", "docs", "design", "README.md"), "utf8");
  const tableAfter = (heading: string): { use: string; fg: string; bg: string; needs: number }[] => {
    const start = readme.indexOf(`**${heading}**`);
    expect(start, `README contrast table "${heading}"`).toBeGreaterThan(-1);
    const rows: { use: string; fg: string; bg: string; needs: number }[] = [];
    for (const line of readme.slice(start).split("\n").slice(1)) {
      if (line.startsWith("**") || line.startsWith("## ")) break;
      const m = /^\|\s*([^|]+?)\s*\|\s*(#[0-9A-Fa-f]{6}) on (#[0-9A-Fa-f]{6})\s*\|[^|]*\|\s*([\d.]+)\s*\|/.exec(line);
      if (m?.[1] !== undefined && m[2] !== undefined && m[3] !== undefined && m[4] !== undefined) {
        rows.push({ use: m[1], fg: m[2].toLowerCase(), bg: m[3].toLowerCase(), needs: Number(m[4]) });
      }
    }
    return rows;
  };

  for (const [heading, env] of [["FoodSense", neutralEnv], ["Haunted", hauntedEnv]] as const) {
    it(`meets the README contrast table for ${heading} from theme.css`, () => {
      const rows = tableAfter(heading);
      expect(rows.length, `rows parsed for ${heading}`).toBeGreaterThanOrEqual(13);
      const colours = new Set([...env.keys()].map((k) => resolveToken(env, k)?.toLowerCase()));
      for (const row of rows) {
        expect(colours.has(row.fg), `${heading} / ${row.use}: ${row.fg} is not a colour of the theme`).toBe(true);
        expect(colours.has(row.bg), `${heading} / ${row.use}: ${row.bg} is not a colour of the theme`).toBe(true);
        expect(ratio(row.fg, row.bg), `${heading} / ${row.use}: ${row.fg} on ${row.bg}`).toBeGreaterThanOrEqual(row.needs);
      }
    });
  }
});

describe("copy (Req 9.1, 9.3, 11.3, 13.1)", () => {
  it("sets the Haunted wording for the prompt, first-run line, sublabels and results labels", async () => {
    const copy = (await loadConfig()).copy ?? {};
    expect(copy["prompt"]).toBe("Everyday food or Sometimes food?");
    expect(copy["variants.haunted.prompt"]).toBe("A spooky snack. Everyday food or Sometimes food?");
    expect(copy["variants.haunted.action.sometimes.sub"]).toBe("a crypt treat");
    expect(copy["variants.haunted.action.everyday.sub"]).toBe("monster fuel");
    expect(copy["variants.haunted.results.score.high"]).toBe("Spooky snacks, sorted!");
    expect(copy["variants.haunted.results.review.title"]).toBe("Haunted by these");
  });

  it("changes only wording under Haunted: no action label is overridden", async () => {
    const config = await loadConfig();
    for (const key of Object.keys(config.copy ?? {}).filter((k) => k.startsWith("variants.haunted."))) {
      expect(key, key).toMatch(/^variants\.haunted\.(prompt|hint\.first|action\.[a-z]+\.sub|results\.(score\.(high|mid|low)|review\.title))$/);
    }
  });

  it("uses no engine term and no emoji in the words the player reads", async () => {
    const ENGINE = /\b(schema|strategy|effect|action id|mode|payload|json|config|deck config)\b/i;
    const EMOJI = /\p{Extended_Pictographic}/u;
    for (const [key, value] of Object.entries((await loadConfig()).copy ?? {})) {
      expect(value, key).not.toMatch(ENGINE);
      expect(value, key).not.toMatch(EMOJI);
    }
  });

  it("names the answers with the pair Everyday food and Sometimes food", async () => {
    const config = await loadConfig();
    expect(config.actions.map((a) => a.label)).toEqual(["Sometimes food", "Everyday food"]);
  });
});
