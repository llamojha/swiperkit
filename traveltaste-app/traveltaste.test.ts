// TravelTaste data and config checks (traveltaste requirements 6.6, 6.7, 17.1, 17.2).
// The generic checks stay in app.test.ts; this file holds what is specific to this app.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEngine } from "@swiperkit/core";
import { checkDeckAgainstConfig, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { describe, expect, it } from "vitest";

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
