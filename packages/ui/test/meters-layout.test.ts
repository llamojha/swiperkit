// @vitest-environment node
// Layout guards for the bars (Req 9.2, 9.3, 9.6, 9.9). jsdom has no layout, so these read the stylesheet.
// The 390x844 and 320x568 browser run happens on the proof app (group 6).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PKG } from "./fs-util";

const css = readFileSync(join(PKG, "src", "styles", "swiperkit.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (selector: string): string => {
  const esc = selector.replace(/[.[\]="()*^$:-]/g, "\\$&");
  return new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
};

describe("bars layout (Req 9.2, 9.3)", () => {
  it("keeps up to six bars in one even row, also below 360px (no wrapping into rows)", () => {
    expect(css).toMatch(/\.sk-stats\[data-many\]:not\(\[data-meters\]\)\s*\{[^}]*repeat\(3, 1fr\)/);
    expect(rule(".sk-stats[data-meters]")).toMatch(/gap:\s*var\(--sk-space-1\)/);
  });

  it("cuts a long label on one line with an ellipsis", () => {
    const lab = rule(".sk-stats[data-meters] .sk-lab");
    expect(lab).toMatch(/overflow:\s*hidden/);
    expect(lab).toMatch(/text-overflow:\s*ellipsis/);
    expect(lab).toMatch(/max-width:\s*100%/);
  });

  it("turns 7 or more bars into a snap strip with a minimum column width from a token", () => {
    const strip = rule(".sk-stats[data-strip]");
    expect(strip).toMatch(/overflow-x:\s*auto/);
    expect(strip).toMatch(/scroll-snap-type:\s*x proximity/);
    const col = rule(".sk-stats[data-strip] .sk-stat");
    expect(col).toMatch(/flex:\s*0 0 calc\(var\(--sk-touch-target\)/);
    expect(col).toMatch(/scroll-snap-align:\s*start/);
  });

  it("reserves a slot for the change number above the icon, also on short screens (D1)", () => {
    expect(css).toMatch(/\.sk-stats\[data-meters\] \.sk-stat-visual\s*\{[^}]*padding-top:\s*calc\(var\(--sk-space-unit\) \* 5\)/);
    expect(css).toMatch(/\.sk-stats:not\(\[data-meters\]\) \.sk-stat-visual\s*\{[^}]*padding-top/);
    expect(rule(".sk-stats[data-meters] .sk-delta")).toMatch(/top:\s*var\(--sk-space-1\)/);
  });

  it("draws the loss tick from existing tokens only, as a shape past the gauge end", () => {
    expect(rule(".sk-gauge-tick")).toMatch(/background:\s*var\(--sk-color-bad\)/);
    expect(rule(".sk-gauge-tick--min")).toMatch(/bottom:\s*-/);
    expect(rule(".sk-gauge-tick--max")).toMatch(/top:\s*-/);
  });
});

describe("bars and reduced motion (Req 9.6)", () => {
  it("has no fill transition under reduced motion, in the media query and in the data attribute", () => {
    expect(css).toMatch(/\.sk-stats\[data-reduced\] \.sk-mgauge-fill\s*\{\s*transition:\s*none/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*\.sk-mgauge-fill/);
  });
});
