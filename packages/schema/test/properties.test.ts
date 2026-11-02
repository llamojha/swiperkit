import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  checkDeckAgainstConfig,
  parseAppConfig,
  parseDeck,
  parseDeckConfig,
  parseSessionSnapshot,
  stringifyDeck,
} from "../src/api.js";
import type { AppConfig } from "../src/app-config.js";
import { stringifyCanonical } from "../src/canonical.js";
import type { JsonValue } from "../src/primitives.js";
import {
  arbActionSequence,
  arbAppConfig,
  arbAppConfigInput,
  arbDeckFor,
  arbRecordFor,
  recordReadPaths,
} from "../src/testing.js";

const arbConfigAndDeck = arbAppConfig().chain((config) =>
  fc.tuple(fc.constant(config), arbDeckFor(config)),
);

describe("generated configs always parse (Req 2.2, 9.1)", () => {
  it("every arbAppConfigInput value parses and arbAppConfig values re-parse unchanged", () => {
    fc.assert(
      fc.property(arbAppConfigInput(), (input) => {
        const first = parseAppConfig(input);
        expect(first.ok).toBe(true);
        if (!first.ok) return;
        const again = parseAppConfig(first.value);
        expect(again).toEqual({ ok: true, value: first.value });
      }),
    );
  });

  it("every arbDeckFor deck parses unchanged and fits its config", () => {
    fc.assert(
      fc.property(arbConfigAndDeck, ([config, deck]) => {
        expect(parseAppConfig(config).ok).toBe(true);
        expect(parseDeck(deck)).toEqual({ ok: true, value: deck });
        expect(checkDeckAgainstConfig(deck, config)).toEqual([]);
      }),
    );
  });

  it("covers both modes, 2-4 actions, all prior kinds, recommend and rules", () => {
    const configs = fc.sample(arbAppConfig(), { numRuns: 300, seed: 1 });
    expect(new Set(configs.map((c) => c.mode))).toEqual(new Set(["classification", "preference"]));
    expect(new Set(configs.map((c) => c.actions.length))).toEqual(new Set([2, 3, 4]));
    const inputs = fc.sample(arbAppConfigInput({ mode: "preference" }), { numRuns: 300, seed: 1 });
    const priors = inputs.map((i) => (i as { traits: { prior?: number } }).traits.prior);
    expect(priors.some((p) => p === undefined)).toBe(true);
    expect(priors.some((p) => p === 0)).toBe(true);
    expect(priors.some((p) => p !== undefined && p > 0)).toBe(true);
    expect(configs.some((c) => c.result.some((r) => r.strategy === "recommend"))).toBe(true);
    expect(configs.some((c) => c.mode === "classification" && "rules" in c.expected)).toBe(true);
    expect(configs.every((c) => c.mode === "preference" || c.result.length >= 1)).toBe(true);
  });

  it("respects the mode option and the card count bounds", () => {
    fc.assert(
      fc.property(
        arbAppConfig({ mode: "classification" }).chain((c) => arbDeckFor(c, { min: 3, max: 6 })),
        (deck) => {
          expect(deck.cards.length).toBeGreaterThanOrEqual(3);
          expect(deck.cards.length).toBeLessThanOrEqual(6);
        },
      ),
    );
    const sizes = fc.sample(arbConfigAndDeck.map(([, d]) => d.cards.length), { numRuns: 200, seed: 3 });
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(50);
  });

  it("decks carry catalog items when recommend is configured", () => {
    fc.assert(
      fc.property(arbConfigAndDeck, ([config, deck]) => {
        if (config.result.some((r) => r.strategy === "recommend")) {
          expect((deck.catalog ?? []).length).toBeGreaterThan(0);
        }
      }),
    );
  });

  it("preference effect lists sum inside [-1, 1]", () => {
    fc.assert(
      fc.property(arbAppConfig({ mode: "preference" }), (config) => {
        if (config.mode !== "preference") return;
        for (const list of Object.values(config.effects)) {
          const sum = list.reduce((acc, e) => acc + ("traits" in e ? e.traits : 0), 0);
          expect(Math.abs(sum)).toBeLessThanOrEqual(1 + 1e-9);
        }
      }),
    );
  });
});

describe("action sequences", () => {
  it("are bounded, mix declared and unknown ids, and can outlast the deck", () => {
    const samples = fc.sample(
      arbConfigAndDeck.chain(([config, deck]) =>
        fc.tuple(fc.constant(config), fc.constant(deck), arbActionSequence(config, deck)),
      ),
      { numRuns: 200, seed: 5 },
    );
    const declaredOf = (c: AppConfig) => new Set(c.actions.map((a) => a.id));
    expect(samples.every(([c, d, seq]) => seq.length <= d.cards.length + 8 && c.actions.length >= 2)).toBe(true);
    expect(samples.some(([c, , seq]) => seq.some((id) => !declaredOf(c).has(id)))).toBe(true);
    expect(samples.some(([c, , seq]) => seq.some((id) => declaredOf(c).has(id)))).toBe(true);
    expect(samples.some(([, d, seq]) => seq.length > d.cards.length)).toBe(true);
  });
});

describe("parse never throws (Req 2.4, N3)", () => {
  const arbAnything = fc.anything({
    withBigInt: true,
    withDate: true,
    withMap: true,
    withSet: true,
    withNullPrototype: true,
    withObjectString: true,
    withSparseArray: true,
    withTypedArray: true,
  });

  it("returns a result for fc.anything() from every parse function", () => {
    fc.assert(
      fc.property(arbAnything, (input) => {
        for (const parse of [parseAppConfig, parseDeckConfig, parseDeck, parseSessionSnapshot]) {
          const result = parse(input);
          expect(typeof result.ok).toBe("boolean");
          if (!result.ok) expect(result.issues.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 500 },
    );
  });

  it("returns a result for fc.anything() mutated into valid configs", () => {
    fc.assert(
      fc.property(arbAppConfigInput(), arbAnything, fc.constantFrom("deck", "actions", "effects", "result", "order"), (input, junk, key) => {
        const mutated = { ...(input as Record<string, unknown>), [key]: junk };
        expect(typeof parseAppConfig(mutated).ok).toBe("boolean");
      }),
    );
  });

  it("returns unparseable for throwing getters and cycles", () => {
    const getter = {
      get kind(): never {
        throw new Error("boom");
      },
    };
    const cycle: Record<string, unknown> = {};
    cycle["self"] = cycle;
    for (const input of [getter, cycle, new Proxy({}, { get: () => { throw new Error("boom"); }, ownKeys: () => { throw new Error("boom"); } })]) {
      for (const parse of [parseAppConfig, parseDeckConfig, parseDeck, parseSessionSnapshot]) {
        expect(typeof parse(input).ok).toBe("boolean");
      }
    }
  });
});

/** Same value with every object's keys in a shuffled order (arrays keep their order). */
function shuffleKeys(value: unknown, order: number[]): unknown {
  let n = 0;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (typeof v === "object" && v !== null) {
      const keys = Object.keys(v);
      const rotated = keys.map((_, i) => keys[(i + (order[n++ % order.length] ?? 0)) % keys.length] as string).reverse();
      const unique = [...new Set([...rotated, ...keys])];
      // Object.fromEntries defines own properties, so a "__proto__" key stays a key.
      return Object.fromEntries(unique.map((k) => [k, walk((v as Record<string, unknown>)[k])]));
    }
    return v;
  };
  return walk(value);
}

describe("deck stringify is canonical (Req 13.2, 13.3, 13.5)", () => {
  const arbOrder = fc.array(fc.nat({ max: 20 }), { minLength: 1, maxLength: 8 });

  it("deep-equal decks give identical strings and the text round-trips", () => {
    fc.assert(
      fc.property(arbConfigAndDeck, arbOrder, ([, deck], order) => {
        const text = stringifyDeck(deck);
        const shuffled = shuffleKeys(structuredClone(deck), order) as typeof deck;
        expect(stringifyDeck(shuffled)).toBe(text);
        expect(text.endsWith("}\n")).toBe(true);
        const reparsed = parseDeck(JSON.parse(text));
        expect(reparsed).toEqual({ ok: true, value: deck });
        expect(stringifyDeck(reparsed.ok ? reparsed.value : deck)).toBe(text);
      }),
    );
  });

  it("stringifyCanonical is stable under key shuffling and round-trips any JSON value", () => {
    fc.assert(
      fc.property(fc.jsonValue(), arbOrder, (raw, order) => {
        const value = JSON.parse(JSON.stringify(raw)) as JsonValue; // turns -0 into 0
        const text = stringifyCanonical(value);
        expect(stringifyCanonical(shuffleKeys(value, order) as JsonValue)).toBe(text);
        expect(JSON.parse(text)).toEqual(value);
        expect(text.endsWith("\n")).toBe(true);
        expect(text.endsWith("\n\n")).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
});

describe("config-aware records cover the read paths (Req 16.1, 16.2)", () => {
  const read = (record: unknown, path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (node, key) => (typeof node === "object" && node !== null ? (node as Record<string, unknown>)[key] : undefined),
        record,
      );

  const configs = fc.sample(arbAppConfig(), { numRuns: 40, seed: 11 });

  it("generates plain JSON objects", () => {
    fc.assert(
      fc.property(
        arbAppConfig().chain((c) => fc.tuple(arbRecordFor(c), arbRecordFor(c, { section: "catalog" }))),
        ([deckRecord, catalogRecord]) => {
          for (const record of [deckRecord, catalogRecord]) {
            expect(Object.getPrototypeOf(record)).toBe(Object.prototype);
            expect(JSON.parse(JSON.stringify(record))).toEqual(record);
          }
        },
      ),
    );
  });

  it.each(["deck", "catalog"] as const)("every %s read path is present and absent at least once (seed 7, 200 runs)", (section) => {
    let checked = 0;
    for (const config of configs) {
      const paths = recordReadPaths(config, section);
      if (section === "catalog" && config.deck.catalog === undefined) {
        expect(paths).toEqual([]);
        continue;
      }
      expect(paths.length).toBeGreaterThan(0);
      const records = fc.sample(arbRecordFor(config, { section }), { numRuns: 200, seed: 7 });
      for (const path of paths) {
        expect(records.some((r) => read(r, path) !== undefined), `${path} present`).toBe(true);
        expect(records.some((r) => read(r, path) === undefined), `${path} absent`).toBe(true);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("draws every value kind the stage can meet", () => {
    const config = configs.find((c) => c.mode === "preference") as AppConfig;
    const values = fc
      .sample(arbRecordFor(config), { numRuns: 300, seed: 13 })
      .flatMap((r) => Object.values(r))
      .filter((v) => typeof v !== "object" || v === null || Array.isArray(v));
    expect(values.some((v) => typeof v === "string" && v.trim() === "")).toBe(true);
    expect(values.some((v) => typeof v === "string" && v.trim() !== "")).toBe(true);
    expect(values.some((v) => typeof v === "number" && Number.isFinite(v))).toBe(true);
    expect(values.some((v) => typeof v === "boolean")).toBe(true);
    expect(values.some((v) => v === null)).toBe(true);
    expect(values.some((v) => Array.isArray(v))).toBe(true);
  });

  it("generated expected rules read only card fields the map writes, and catchAllShare steers the catch-all", () => {
    const writes = (config: AppConfig): Set<string> => {
      const map = config.deck.map as Record<string, unknown>;
      const fields = new Set(["title"]);
      for (const key of ["category", "glyph", "description"]) if (map[key] !== undefined) fields.add(key);
      if (map["tags"] !== undefined) fields.add("tags.0");
      for (const key of Object.keys((map["meta"] as object | undefined) ?? {})) fields.add(`meta.${key}`);
      return fields;
    };
    const fieldsOf = (rule: unknown, into: string[] = []): string[] => {
      const r = rule as Record<string, unknown>;
      if (typeof r["field"] === "string") into.push(r["field"]);
      for (const key of ["all", "any"]) if (Array.isArray(r[key])) (r[key] as unknown[]).forEach((c) => fieldsOf(c, into));
      if (r["not"] !== undefined) fieldsOf(r["not"], into);
      return into;
    };
    const isCatchAll = (config: AppConfig): boolean => {
      if (config.mode !== "classification" || !("rules" in config.expected)) return false;
      return JSON.stringify(config.expected.rules.at(-1)?.when) === '{"field":"title","exists":true}';
    };
    const sample = (catchAllShare?: number) =>
      fc
        .sample(arbAppConfig({ mode: "classification", ...(catchAllShare === undefined ? {} : { catchAllShare }) }), { numRuns: 300, seed: 21 })
        .filter((c) => "rules" in (c as { expected: object }).expected);
    const byDefault = sample();
    expect(byDefault.length).toBeGreaterThan(50);
    for (const config of byDefault) {
      if (config.mode !== "classification" || !("rules" in config.expected)) continue;
      const allowed = writes(config);
      for (const { when } of config.expected.rules) {
        for (const field of fieldsOf(when)) expect(allowed.has(field), `${field} is not written by the map`).toBe(true);
      }
    }
    const share = byDefault.filter(isCatchAll).length / byDefault.length;
    expect(share).toBeGreaterThan(0.3); // default 0.5
    expect(share).toBeLessThan(0.7);
    const none = sample(0); // a drawn rule can equal the catch-all by chance, rarely
    expect(none.filter(isCatchAll).length / none.length).toBeLessThan(0.05);
    expect(sample(1).every(isCatchAll)).toBe(true);
  });

  it("usableShare steers the share of records with a usable id and title", () => {
    const text = (v: unknown) => typeof v === "string" && v.trim() !== "";
    const usableRate = (usableShare?: number): number => {
      let usable = 0;
      let total = 0;
      for (const config of configs) {
        const map = config.deck.map;
        if (typeof map.title !== "string") continue; // a const or template title has its own rules
        const records = fc.sample(arbRecordFor(config, usableShare === undefined ? {} : { usableShare }), { numRuns: 200, seed: 5 });
        for (const r of records) {
          total += 1;
          if (text(read(r, map.id)) && text(read(r, map.source.idField)) && text(read(r, map.title))) usable += 1;
        }
      }
      expect(total).toBeGreaterThan(0);
      return usable / total;
    };
    expect(usableRate(1)).toBe(1);
    expect(usableRate(0)).toBeLessThan(0.3);
    const byDefault = usableRate();
    expect(byDefault).toBeGreaterThan(0.4);
    expect(byDefault).toBeLessThan(0.75);
  });

  it("lists the paths of every value-source kind a config reads", () => {
    const parsed = parseAppConfig({
      schemaVersion: "0.1.0",
      app: { id: "alpha-app", name: "Alpha", instruction: "Pick." },
      mode: "classification",
      deck: {
        id: "alpha-deck",
        input: { path: "data/raw/items.json", format: "json" },
        map: {
          id: "code",
          title: { template: "{name} {{x}} {sub.part}" },
          image: { src: "pic", alt: { const: "" } },
          tags: "labels",
          meta: { k: "m1" },
          expected: "answer",
          traits: { alpha: { field: "w1", scale: [0, 1] } },
          source: { dataset: "alpha", idField: "id2", url: "link" },
        },
        select: { size: 3, seed: 1, filter: { all: [{ field: "f1", eq: 1 }, { not: { field: "f2", exists: true } }] } },
      },
      traits: { items: [{ id: "alpha", label: "A" }] },
      actions: [
        { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
        { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
      ],
      expected: { from: "card" },
      order: { strategy: "sequential" },
      effects: { onCorrect: [], onWrong: [] },
      result: [{ strategy: "score-summary" }],
      theme: { id: "alpha-theme" },
    });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    expect(recordReadPaths(parsed.value)).toEqual(
      ["answer", "code", "f1", "f2", "id2", "labels", "link", "m1", "name", "pic", "sub.part", "w1"].sort(),
    );
  });
});
