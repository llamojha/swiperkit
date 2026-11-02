import { describe, expect, it } from "vitest";
import { stringifyDeck } from "@swiperkit/schema";
import { card, classificationConfig, deckOf } from "../test/fixtures.js";
import { deckFingerprint } from "./index.js";
import { fnv1a32 } from "./persist.js";

describe("deckFingerprint (Req 12.5)", () => {
  it("is FNV-1a 32 (published test vectors)", () => {
    expect(fnv1a32("")).toBe("811c9dc5");
    expect(fnv1a32("a")).toBe("e40c292c");
    expect(fnv1a32("foobar")).toBe("bf9cf968");
  });

  it("hashes UTF-8 bytes, not UTF-16 code units", () => {
    let h = 0x811c9dc5;
    for (const byte of [0xc3, 0xa9]) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
    expect(fnv1a32("\u00e9")).toBe(h.toString(16).padStart(8, "0"));
  });

  it("hashes stringifyDeck(deck) and changes when a card changes", () => {
    const config = classificationConfig();
    const a = deckOf([card("c1", { expected: "yes" })], config);
    const b = deckOf([card("c1", { expected: "no" })], config);
    expect(deckFingerprint(a)).toBe(fnv1a32(stringifyDeck(a)));
    expect(deckFingerprint(a)).toBe(deckFingerprint(structuredClone(a)));
    expect(deckFingerprint(a)).not.toBe(deckFingerprint(b));
  });
});
