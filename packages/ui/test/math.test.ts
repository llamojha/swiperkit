import { describe, expect, it } from "vitest";
import type { Direction } from "../src/contract-stub";
import { clampToViewport, dragFrame, isTap, releaseOutcome, type DragInput } from "../src/gesture/math";

const both = new Set<Direction>(["left", "right"]);
const four = new Set<Direction>(["left", "right", "up", "down"]);
const base: DragInput = { dx: 0, dy: 0, width: 300, height: 375, tiltMax: 10, reduced: false, directions: both };
const frame = (over: Partial<DragInput>) => dragFrame({ ...base, ...over });

describe("dragFrame", () => {
  it("has no direction inside the 10px dead zone", () => {
    expect(frame({ dx: 10 }).direction).toBeNull();
    expect(frame({ dx: 11 }).direction).toBe("right");
    expect(frame({ dx: -11 }).direction).toBe("left");
  });
  it("picks the dominant axis; a tie is horizontal", () => {
    expect(frame({ dx: 50, dy: 50, directions: four }).direction).toBe("right");
    expect(frame({ dx: 20, dy: -60, directions: four }).direction).toBe("up");
    expect(frame({ dx: 20, dy: 60, directions: four }).direction).toBe("down");
  });
  it("threshold is max(70, 0.28 x size) on the dominant axis", () => {
    expect(frame({ dx: 20, width: 200 }).threshold).toBe(70); // 0.28 x 200 = 56
    expect(frame({ dx: 20, width: 300 }).threshold).toBeCloseTo(84);
    expect(frame({ dy: 60, dx: 0, height: 400, directions: four }).threshold).toBeCloseTo(112);
  });
  it("arms at exactly the threshold", () => {
    const t = frame({ dx: 20 }).threshold;
    expect(frame({ dx: t - 0.5 }).armed).toBe(false);
    expect(frame({ dx: t }).armed).toBe(true);
    expect(frame({ dx: 70, width: 200 }).armed).toBe(true);
    expect(frame({ dx: 69, width: 200 }).armed).toBe(false);
  });
  it("an undeclared direction moves the card but has no direction, pill or arming", () => {
    const f = frame({ dx: 200, directions: new Set<Direction>(["left"]) });
    expect(f.direction).toBeNull();
    expect(f.distance).toBe(0);
    expect(f.armed).toBe(false);
    expect(f.pillOpacity).toBe(0);
    expect(f.translate.x).toBe(200);
  });
  it("translates with the vertical offset scaled by 0.25 on the horizontal axis, and the reverse", () => {
    expect(frame({ dx: 100, dy: 40 }).translate).toEqual({ x: 100, y: 10 });
    expect(frame({ dx: 20, dy: -100, directions: four }).translate).toEqual({ x: 5, y: -100 });
  });
  it("tilts with dx / (width / 2), clamped to the tilt max, and not at all when reduced", () => {
    expect(frame({ dx: 75 }).rotate).toBeCloseTo(5);
    expect(frame({ dx: -75 }).rotate).toBeCloseTo(-5);
    expect(frame({ dx: 900 }).rotate).toBe(10);
    expect(frame({ dx: -900 }).rotate).toBe(-10);
    expect(frame({ dx: 900, reduced: true }).rotate).toBe(0);
    expect(frame({ dx: 50, width: 0 }).rotate).toBe(0);
  });
  it("pill opacity follows distance and caps at 1", () => {
    // threshold 84: 2.5 x distance / threshold
    expect(frame({ dx: 11 }).pillOpacity).toBeCloseTo((11 / 84) * 2.5);
    expect(frame({ dx: 33.6 }).pillOpacity).toBeCloseTo(1);
    expect(frame({ dx: 400 }).pillOpacity).toBe(1);
    expect(frame({ dx: 5 }).pillOpacity).toBe(0);
  });
  it("distance is the raw offset along the direction axis", () => {
    expect(frame({ dx: -120, dy: 30 }).distance).toBe(120);
    expect(frame({ dx: 5, dy: -90, directions: four }).distance).toBe(90);
  });
});

describe("clampToViewport", () => {
  it("leaves a pill that fits", () => {
    expect(clampToViewport(100, { left: 40, right: 140 }, 390)).toBe(100);
  });
  it("pulls back a pill crossing the right margin", () => {
    expect(clampToViewport(100, { left: 300, right: 395 }, 390)).toBe(100 - (395 - 378));
  });
  it("pushes in a pill crossing the left margin", () => {
    expect(clampToViewport(-100, { left: -5, right: 90 }, 390)).toBe(-100 + 17);
  });
  it("honours a custom margin", () => {
    expect(clampToViewport(0, { left: 0, right: 395 }, 390, 0)).toBe(-5);
  });
});

describe("isTap", () => {
  it("is a tap below 6px of total movement", () => {
    expect(isTap(0)).toBe(true);
    expect(isTap(5.9)).toBe(true);
    expect(isTap(6)).toBe(false);
  });
});

describe("releaseOutcome", () => {
  it("commits the armed direction", () => {
    expect(releaseOutcome(frame({ dx: 120 }))).toEqual({ commit: "right" });
    expect(releaseOutcome(frame({ dx: -120 }))).toEqual({ commit: "left" });
  });
  it("springs back below the threshold, without a direction, or toward an undeclared one", () => {
    expect(releaseOutcome(frame({ dx: 60 }))).toEqual({ springBack: true });
    expect(releaseOutcome(frame({ dx: 4 }))).toEqual({ springBack: true });
    expect(releaseOutcome(frame({ dx: 300, directions: new Set<Direction>(["left"]) }))).toEqual({ springBack: true });
  });
});
