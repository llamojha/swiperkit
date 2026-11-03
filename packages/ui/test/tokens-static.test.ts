// @vitest-environment node
// Req 20.1, 20.2: components and the stylesheet use design tokens only, and no colour literals.
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { PKG, walk } from "./fs-util";

const SRC = join(PKG, "src");
const files = walk(SRC).filter((f) => /\.(ts|tsx|css)$/.test(f) && !f.includes("/src/tokens/"));
const at = (f: string): string => relative(PKG, f);

/** CSS named colours (keywords like transparent and currentColor are allowed). */
const NAMED = [
  "aliceblue","antiquewhite","aqua","aquamarine","azure","beige","bisque","black","blanchedalmond","blue","blueviolet","brown","burlywood","cadetblue","chartreuse","chocolate","coral","cornflowerblue","cornsilk","crimson","cyan","darkblue","darkcyan","darkgoldenrod","darkgray","darkgreen","darkgrey","darkkhaki","darkmagenta","darkolivegreen","darkorange","darkorchid","darkred","darksalmon","darkseagreen","darkslateblue","darkslategray","darkslategrey","darkturquoise","darkviolet","deeppink","deepskyblue","dimgray","dimgrey","dodgerblue","firebrick","floralwhite","forestgreen","fuchsia","gainsboro","ghostwhite","gold","goldenrod","gray","green","greenyellow","grey","honeydew","hotpink","indianred","indigo","ivory","khaki","lavender","lavenderblush","lawngreen","lemonchiffon","lightblue","lightcoral","lightcyan","lightgoldenrodyellow","lightgray","lightgreen","lightgrey","lightpink","lightsalmon","lightseagreen","lightskyblue","lightslategray","lightslategrey","lightsteelblue","lightyellow","lime","limegreen","linen","magenta","maroon","mediumaquamarine","mediumblue","mediumorchid","mediumpurple","mediumseagreen","mediumslateblue","mediumspringgreen","mediumturquoise","mediumvioletred","midnightblue","mintcream","mistyrose","moccasin","navajowhite","navy","oldlace","olive","olivedrab","orange","orangered","orchid","palegoldenrod","palegreen","paleturquoise","palevioletred","papayawhip","peachpuff","peru","pink","plum","powderblue","purple","rebeccapurple","red","rosybrown","royalblue","saddlebrown","salmon","sandybrown","seagreen","seashell","sienna","silver","skyblue","slateblue","slategray","slategrey","snow","springgreen","steelblue","tan","teal","thistle","tomato","turquoise","violet","wheat","white","whitesmoke","yellow","yellowgreen",
];
const NAMED_RE = new RegExp(`(^|[^\\w-])(${NAMED.join("|")})(?![\\w-])`, "i");
const FUNCTION_RE = /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const HEX_RE = /#[0-9a-fA-F]{3,8}\b/;

/** Declaration values of a stylesheet, without comments and without @import urls. */
function cssValues(css: string): string[] {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;/g, "");
  return [...stripped.matchAll(/(?:^|[;{\s])[a-z-]+\s*:\s*([^;{}]+)(?=[;}])/gi)].map((m) => m[1] ?? "");
}

describe("no colour literals outside src/tokens/ (Req 20.2)", () => {
  it("has files to check", () => {
    expect(files.some((f) => f.endsWith("swiperkit.css"))).toBe(true);
    expect(files.some((f) => f.endsWith("Card.tsx"))).toBe(true);
  });

  it("the stylesheet has no hex, colour function or named colour", () => {
    const css = files.filter((f) => f.endsWith(".css"));
    for (const f of css) {
      for (const v of cssValues(readFileSync(f, "utf8"))) {
        expect(HEX_RE.test(v) || FUNCTION_RE.test(v) || NAMED_RE.test(v), `${at(f)}: ${v}`).toBe(false);
      }
    }
  });

  it("components and modules have no hex or colour function in code", () => {
    const code = files.filter((f) => !f.endsWith(".css"));
    const bad = code.filter((f) => {
      const text = readFileSync(f, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
      return /["'`]\s*#[0-9a-fA-F]{3,8}\b/.test(text) || FUNCTION_RE.test(text);
    });
    expect(bad.map(at)).toEqual([]);
  });

  it("catches what it should (self-check)", () => {
    expect(HEX_RE.test("1px solid #fff")).toBe(true);
    expect(FUNCTION_RE.test("rgb(0 0 0 / 0.3)")).toBe(true);
    expect(NAMED_RE.test("1px solid red")).toBe(true);
    expect(NAMED_RE.test("var(--sk-color-accent)")).toBe(false);
    expect(NAMED_RE.test("currentColor")).toBe(false);
  });
});

describe("every var(--sk-*) used is declared in the token contract (Req 20.1)", () => {
  const base = readFileSync(join(SRC, "tokens", "base.css"), "utf8");
  const declared = new Set([...base.matchAll(/(--sk-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));

  it("reads the contract", () => {
    expect(declared.size).toBeGreaterThan(50);
  });

  it("uses only declared tokens", () => {
    const used = new Map<string, string>();
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/var\(\s*(--sk-[a-z0-9-]+)/g)) used.set(m[1] ?? "", at(f));
      for (const m of text.matchAll(/getPropertyValue\(\s*["'](--sk-[a-z0-9-]+)/g)) used.set(m[1] ?? "", at(f));
      for (const m of text.matchAll(/["'`](--sk-[a-z0-9-]+)["'`]/g)) used.set(m[1] ?? "", at(f));
    }
    const unknown = [...used].filter(([name]) => !declared.has(name));
    expect(unknown).toEqual([]);
    expect(used.size).toBeGreaterThan(20);
  });
});

describe("class names are prefixed sk- (Req 20.3)", () => {
  it("every class selector in the stylesheet starts with sk-", () => {
    const css = readFileSync(join(SRC, "styles", "swiperkit.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;/g, "");
    const selectors = [...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1] ?? "");
    const bad = selectors.filter((c) => !c.startsWith("sk-") && !/^(is-|has-)/.test(c) && !/^\d/.test(c));
    expect(bad).toEqual([]);
  });
});

describe("stylesheet structure (Req 19.5, 20.3)", () => {
  const css = readFileSync(join(SRC, "styles", "swiperkit.css"), "utf8");
  it("imports the base tokens and has a reduced-motion block", () => {
    expect(css).toContain('@import "../tokens/base.css"');
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
  it("styles focus with the focus tokens and keeps targets at the touch-target token", () => {
    expect(css).toContain("var(--sk-focus-width)");
    expect(css).toContain("var(--sk-color-focus)");
    expect(css).toContain("var(--sk-touch-target)");
  });
  it("reads the gauge colour for empty gauges", () => {
    expect(/\.sk-gauge\s*\{[^}]*var\(--sk-color-gauge\)/.test(css)).toBe(true);
  });
});
