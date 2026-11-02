// @vitest-environment node
// Layout guards (Req 22.2, 22.3, 22.4). jsdom has no layout, so these only read the stylesheet;
// the real proof is the browser check (apps' Playwright tests): the card box must be non-zero and inside the viewport.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PKG } from "./fs-util";

const css = readFileSync(join(PKG, "src", "styles", "swiperkit.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (selector: string): string => {
  const m = new RegExp(`(?:^|\\n)${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`).exec(css);
  return m?.[1] ?? "";
};

describe("layout (Req 22.2-22.4)", () => {
  it("never sizes the card from cqh: a size container grown by flex gives its children cqh = 0 (card measured 0x0)", () => {
    const card = rule(".sk-card");
    expect(card).not.toMatch(/cqh/);
  });

  it("sizes the card from the stage's definite height, the --sk-card-max cap and the card ratio", () => {
    const card = rule(".sk-card");
    expect(card).toMatch(/height:\s*min\(100%/);
    expect(card).toContain("var(--sk-card-max)");
    expect(card).toContain("var(--sk-card-ratio)");
    expect(card).toMatch(/aspect-ratio:\s*1\s*\/\s*var\(--sk-card-ratio\)/);
    expect(card).toMatch(/position:\s*absolute/);
  });

  it("gives each stat an equal share of the row", () => {
    const stat = rule(".sk-stat");
    expect(stat).toMatch(/flex:\s*1 1 0/);
    expect(stat).toMatch(/min-width:\s*0/);
  });

  it("still wraps more than four stats into rows of three below 360px", () => {
    expect(css).toMatch(/@media \(max-width: 359px\)\s*\{[^@]*\.sk-stats\[data-many\][^}]*repeat\(3, 1fr\)/);
  });
});

describe("footer row (Req 22.2)", () => {
  it("takes only its own height so the stage shrinks to make room", () => {
    expect(rule(".sk-footer")).toMatch(/flex:\s*none/);
  });
});
