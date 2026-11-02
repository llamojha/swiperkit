// TravelTaste data and config checks (traveltaste requirements 6.6, 6.7, 8.5, 12.2, 17.1 to 17.4).
// The generic checks stay in app.test.ts; this file holds what is specific to this app.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEngine } from "@swiperkit/core";
import { checkDeckAgainstConfig, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { describe, expect, it } from "vitest";
import { FALLBACK_SCENE, POSTER_SCENE, SCENES } from "./art/scenes";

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

const TRAITS = ["adventure", "culture", "food", "nature", "nightlife", "relaxation"];
// The deck build writes the scaled weights 1/3 and 2/3 rounded to four decimals.
const WEIGHTS = [0, 0.3333, 0.6667, 1];

describe("config and deck (Req 6.7, 17.1)", () => {
  it("swiper.config.ts parses", async () => {
    expect((await loadConfig()).app.id).toBe("traveltaste");
  });

  it("deck.json parses", () => {
    expect(loadDeck().cards.length).toBeGreaterThan(0);
  });

  it("the deck is compatible with the config", async () => {
    expect(checkDeckAgainstConfig(loadDeck(), await loadConfig())).toEqual([]);
  });
});

describe("counts (Req 17.2)", () => {
  it("has 24 cards, 4 per lead trait", () => {
    const cards = loadDeck().cards;
    expect(cards).toHaveLength(24);
    for (const trait of TRAITS) {
      expect(cards.filter((c) => c.meta?.["lead"] === trait), trait).toHaveLength(4);
    }
  });

  it("has 12 to 18 catalog items", () => {
    const count = (loadDeck().catalog ?? []).length;
    expect(count).toBeGreaterThanOrEqual(12);
    expect(count).toBeLessThanOrEqual(18);
  });
});

describe("weights (Req 17.2)", () => {
  it("every card and catalog weight is one of 0, 1/3, 2/3, 1", () => {
    const deck = loadDeck();
    for (const item of [...deck.cards, ...(deck.catalog ?? [])]) {
      for (const [trait, weight] of Object.entries(item.traits)) {
        expect(TRAITS, `${item.id} trait`).toContain(trait);
        expect(WEIGHTS, `${item.id} ${trait}`).toContain(weight);
      }
    }
  });

  it("every card carries at least one trait, and its lead trait has the top weight", () => {
    for (const card of loadDeck().cards) {
      const weights = Object.values(card.traits);
      expect(weights.length, card.id).toBeGreaterThan(0);
      const lead = card.meta?.["lead"];
      expect(typeof lead, card.id).toBe("string");
      expect(card.traits[String(lead)], card.id).toBe(Math.max(...weights));
    }
  });
});

describe("sources (Req 17.2)", () => {
  it("every card has a Wikidata source.url", () => {
    for (const card of loadDeck().cards) {
      expect(card.source.url, card.id).toMatch(/^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/);
    }
  });

  it("every catalog item has a Wikivoyage source.url", () => {
    for (const item of loadDeck().catalog ?? []) {
      expect(item.source?.url, item.id).toMatch(/^https:\/\/en\.wikivoyage\.org\/wiki\/\S+$/);
    }
  });
});

describe("worked example (Req 6.6)", () => {
  // Inca Trail: adventure 1, culture 0.6667, nature 0.3333. Loved first with prior 1:
  // adventure 0.5 + 0.5 * 1 / (1 + 1) = 75%, culture 70%, nature 62.5% rounds to 62 because
  // the build writes 1/3 as 0.3333 (0.62499...), not 63.
  const CARD = "Q6014019";

  it("loving that card first gives 75 / 70 / 62 and 50 elsewhere", async () => {
    const created = createEngine({ config: await loadConfig(), deck: loadDeck() });
    if (!created.ok) throw new Error(JSON.stringify(created.error));
    const engine = created.value;

    const session = engine.createSession({ seed: 2 });
    expect(engine.currentCard(session)?.id).toBe(CARD);

    const moved = engine.applyAction(session, "love");
    if (!moved.ok) throw new Error(JSON.stringify(moved.error));
    const percent = Object.fromEntries(engine.traitScores(moved.value.state).map((s) => [s.trait, s.percent]));

    expect(percent).toEqual({
      adventure: 75,
      culture: 70,
      food: 50,
      nature: 62,
      nightlife: 50,
      relaxation: 50,
    });
  });
});

describe("art coverage (Req 8.5, 17.2)", () => {
  const cards = loadDeck().cards;

  it("every selected card has a scene, and the failure names the card", () => {
    const missing = cards.filter((c) => !(String(c.meta?.["art"]) in SCENES)).map((c) => `${c.id} (${String(c.meta?.["art"])})`);
    expect(missing, `cards without a scene: ${missing.join(", ")}`).toEqual([]);
  });

  it("every lead trait has a poster scene that exists, and the fallback scene exists", () => {
    const leads = new Set(cards.map((c) => String(c.meta?.["lead"])));
    expect(leads.size).toBe(TRAITS.length);
    for (const lead of leads) {
      const key = (POSTER_SCENE as Record<string, string | undefined>)[lead];
      expect(key, `poster scene for lead trait ${lead}`).toBeDefined();
      expect(key ?? "", `poster scene ${key} for ${lead}`).toSatisfy((k: string) => k in SCENES);
    }
    expect(FALLBACK_SCENE in SCENES).toBe(true);
  });

  it("every scene draws shapes", () => {
    for (const [key, spec] of Object.entries(SCENES)) expect(spec.shapes.length, key).toBeGreaterThan(0);
  });
});

// ---- theme: scene colour roles and contrast (Req 8.3, 12.2, 17.4)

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

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const ratio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("theme (Req 8.3, 12.2, 17.4)", () => {
  const theme = parseCss(readFileSync(join(appDir, "theme.css"), "utf8"));
  const base = parseCss(readFileSync(join(tokenDir, "base.css"), "utf8"));
  const haunted = parseCss(readFileSync(join(tokenDir, "haunted.css"), "utf8"));
  const neutralEnv = apply(apply(new Map(), base, () => true), theme, (b) => !isVariant(b));
  const hauntedEnv = apply(apply(neutralEnv, haunted, () => true), theme, isVariant);

  it("every scene palette has all four colour roles, in the base theme and in Haunted", () => {
    const palettes = new Set(Object.values(SCENES).map((s) => s.palette));
    for (const [name, env] of [["base", neutralEnv], ["haunted", hauntedEnv]] as const) {
      for (const palette of palettes) {
        for (const role of ["bg", "1", "2", "3"]) {
          const value = resolveToken(env, `--sk-scene-${palette}-${role}`);
          expect(value, `${name}: --sk-scene-${palette}-${role}`).toMatch(/^#[0-9a-f]{6}$/i);
        }
      }
    }
  });

  // The pairs are the two TravelTaste tables of docs/design/README.md "Contrast". Each hex must be a colour the
  // variant really has, and each pair must meet the ratio the table asks for.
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

  for (const [heading, env] of [["TravelTaste", neutralEnv], ["Haunted", hauntedEnv]] as const) {
    it(`meets the README contrast table for ${heading} from theme.css`, () => {
      const rows = tableAfter(heading);
      expect(rows.length, `rows parsed for ${heading}`).toBeGreaterThanOrEqual(14);
      const colours = new Set([...env.keys()].map((k) => resolveToken(env, k)?.toLowerCase()));
      for (const row of rows) {
        expect(colours.has(row.fg), `${heading} / ${row.use}: ${row.fg} is not a colour of the theme`).toBe(true);
        expect(colours.has(row.bg), `${heading} / ${row.use}: ${row.bg} is not a colour of the theme`).toBe(true);
        expect(ratio(row.fg, row.bg), `${heading} / ${row.use}: ${row.fg} on ${row.bg}`).toBeGreaterThanOrEqual(row.needs);
      }
    });
  }
});

describe("archetypes and blends (Req 17.3)", () => {
  async function strategy() {
    const found = (await loadConfig()).result.find((r) => r.strategy === "trait-profile");
    if (found?.strategy !== "trait-profile") throw new Error("no trait-profile result");
    return found;
  }

  it("names all six traits", async () => {
    expect(Object.keys((await strategy()).archetypes).sort()).toEqual([...TRAITS].sort());
  });

  it("covers all 15 pairs, in declared order, with distinct names", async () => {
    const { blends, archetypes } = await strategy();
    const pairs = TRAITS.flatMap((a, i) => TRAITS.slice(i + 1).map((b) => `${a}+${b}`));
    expect(pairs).toHaveLength(15);
    expect(Object.keys(blends ?? {}).sort()).toEqual([...pairs].sort());
    const names = [...Object.values(archetypes), ...Object.values(blends ?? {})];
    expect(new Set(names).size).toBe(names.length);
  });

  it("has the fallback, a gap of 0.1 and three recommendations", async () => {
    const config = await loadConfig();
    const profile = await strategy();
    expect(profile.fallback).toBe("The Open Mind");
    expect(profile.blendGap).toBe(0.1);
    expect(config.result.find((r) => r.strategy === "recommend")).toMatchObject({ topN: 3 });
  });

  it("every archetype the engine can pick has a name (single, blend and fallback)", async () => {
    const config = await loadConfig();
    const created = createEngine({ config, deck: loadDeck() });
    if (!created.ok) throw new Error(JSON.stringify(created.error));
    const engine = created.value;
    const kinds = new Set<string>();
    // Play many seeds with three answer patterns: all pass, all love, and alternating.
    for (let seed = 1; seed <= 40; seed++) {
      for (const pattern of [() => "pass", () => "love", (i: number) => (i % 2 === 0 ? "love" : "pass")]) {
        let state = engine.createSession({ seed });
        for (let i = 0; i < 24; i++) {
          const moved = engine.applyAction(state, pattern(i));
          if (!moved.ok) throw new Error(JSON.stringify(moved.error));
          state = moved.value.state; // feedback is inline: the answer moves straight to the next card
        }
        const section = engine.getResult(state)?.sections.find((s) => s.kind === "trait-profile");
        if (section?.kind !== "trait-profile") throw new Error("no trait-profile section");
        expect(section.archetype.name, `seed ${seed}`).not.toBe("");
        kinds.add(section.archetype.kind);
      }
    }
    expect(kinds.has("fallback")).toBe(true);
    expect(kinds.has("single") || kinds.has("blend")).toBe(true);
  });
});

describe("copy (Req 7.5, 11.2, 13.1, 13.2)", () => {
  it("sets the Haunted wording for the prompt, sublabels and results labels", async () => {
    const copy = (await loadConfig()).copy ?? {};
    expect(copy["prompt"]).toBe("Would you go?");
    expect(copy["variants.haunted.prompt"]).toBe("Would you haunt it?");
    expect(copy["variants.haunted.action.pass.sub"]).toBe("let it haunt someone else");
    expect(copy["variants.haunted.action.love.sub"]).toBe("sign me up");
    expect(copy["variants.haunted.result.eyebrow"]).toBe("Phantom traveller");
    expect(copy["variants.haunted.result.places"]).toBe("Haunts you may enjoy");
    expect(copy["variants.haunted.result.share"]).toBe("My phantom travel style");
  });

  it("changes only wording under Haunted: no action label or trait name is overridden", async () => {
    const config = await loadConfig();
    for (const key of Object.keys(config.copy ?? {}).filter((k) => k.startsWith("variants.haunted."))) {
      expect(key, key).toMatch(/^variants\.haunted\.(prompt|action\.[a-z]+\.sub|result\.(eyebrow|places|share))$/);
    }
  });

  it("uses no engine term in the words the player reads", async () => {
    const ENGINE = /\b(schema|strategy|archetype|effect|trait id|action id|mode|payload|json|config)\b/i;
    // {placeholders} are variable names filled in at run time ({archetype}); only the words around them are read.
    for (const [key, value] of Object.entries((await loadConfig()).copy ?? {}))
      expect(value.replace(/\{[A-Za-z.]+\}/g, ""), key).not.toMatch(ENGINE);
  });
});
