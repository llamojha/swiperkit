// FoodSense data and config checks (foodsense requirements 3.2, 6.2, 7.7, 17.1-17.4).
// The generic checks stay in app.test.ts; this file holds what is specific to this app.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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
