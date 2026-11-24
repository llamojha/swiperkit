// Old saved sessions must keep loading and re-serialise to the same bytes (meters-mode Req 7.4, 12.10).
// The snapshots were written by the engine before meters mode existed; this test never changes.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legacyEngines } from "./legacy-setup.js";
import type { LegacyFixture } from "./legacy-setup.js";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/legacy-session.json", import.meta.url), "utf8"),
) as LegacyFixture;
const engines = legacyEngines();

describe("legacy session fixtures", () => {
  it("covers both modes in the answering, feedback and complete phases", () => {
    expect(Object.keys(fixture.snapshots).sort()).toEqual(
      ["classification", "preference"].flatMap((m) => ["answering", "complete", "feedback"].map((p) => `${m}-${p}`)),
    );
  });

  for (const [name, raw] of Object.entries(fixture.snapshots)) {
    it(`${name}: serialize(restore(x)) === x`, () => {
      const engine = engines[name.startsWith("classification") ? "classification" : "preference"];
      const restored = engine.restore(raw);
      expect(restored.ok).toBe(true);
      if (!restored.ok) return;
      expect(engine.serialize(restored.value)).toBe(raw);
      // deckFingerprint of a deck without meters is unchanged (meters-mode Req 7.8)
      expect((JSON.parse(raw) as { fingerprint: string }).fingerprint).toBe(engine.fingerprint);
    });
  }
});
