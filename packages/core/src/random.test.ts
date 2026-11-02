import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRng, shuffle } from "./index.js";

const take = (seed: number, n: number): number[] => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng());
};

describe("createRng (Req 16.1)", () => {
  // Pinned so the algorithm never drifts: a change would reorder every seeded deck.
  it.each([
    [0, [0.26642920868471265, 0.0003297457005828619, 0.2232720274478197, 0.1462021479383111, 0.46732782293111086]],
    [1, [0.6270739405881613, 0.002735721180215478, 0.5274470399599522, 0.9810509674716741, 0.9683778982143849]],
    [2026, [0.45540769933722913, 0.30849614599719644, 0.6611574492417276, 0.6184752183035016, 0.15228010178543627]],
  ])("pins the first 5 values for seed %i", (seed, expected) => {
    expect(take(seed, 5)).toEqual(expected);
  });

  it("treats the seed as an unsigned 32-bit integer", () => {
    expect(take(-1, 3)).toEqual(take(0xffffffff, 3));
    expect(take(2 ** 32 + 5, 3)).toEqual(take(5, 3));
  });

  it("reproducible per seed, values in [0, 1)", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const a = take(seed, 50);
        expect(a).toEqual(take(seed, 50));
        expect(a.every((v) => v >= 0 && v < 1)).toBe(true);
      }),
    );
  });
});

describe("shuffle (Req 16.2)", () => {
  it("pins the order for a known seed", () => {
    expect(shuffle([1, 2, 3, 4, 5], createRng(2026))).toEqual([1, 5, 4, 2, 3]); // hand-traced from the seed 2026 values pinned above
  });

  it("returns a new array and leaves the input alone", () => {
    const input = [1, 2, 3];
    const out = shuffle(input, createRng(1));
    expect(out).not.toBe(input);
    expect(input).toEqual([1, 2, 3]);
    expect(shuffle([], createRng(1))).toEqual([]);
    expect(shuffle(["a"], createRng(1))).toEqual(["a"]);
  });

  it("is a permutation of its input", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -20, max: 20 }), { maxLength: 60 }), fc.integer(), (items, seed) => {
        const out = shuffle(items, createRng(seed));
        expect(out).toHaveLength(items.length);
        expect([...out].sort((a, b) => a - b)).toEqual([...items].sort((a, b) => a - b));
      }),
    );
  });

  it("is deterministic per seed", () => {
    fc.assert(
      fc.property(fc.array(fc.string(), { maxLength: 40 }), fc.integer(), (items, seed) => {
        expect(shuffle(items, createRng(seed))).toEqual(shuffle(items, createRng(seed)));
      }),
    );
  });
});
