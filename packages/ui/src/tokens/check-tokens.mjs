#!/usr/bin/env node
// Token-contract check for @swiperkit/ui.
//  1. An app theme (<root>/*-app/theme.css) and haunted.css may only set custom properties declared in base.css
//     (plus scene palettes, --sk-scene-<key>-bg|1|2|3), may contain no component selectors, and may not set
//     a property outside the --sk- namespace.
//  2. Each app theme and haunted.css must set every --sk-color-* token (nothing falls back silently).
//  3. Every pair in required-pairs.json meets WCAG AA in: base defaults, each app theme, and each app theme
//     with the variant layer applied.
// Usage: node packages/ui/src/tokens/check-tokens.mjs
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..", "..");
const SCENE = /^--sk-scene-[a-z0-9]+(?:-[a-z0-9]+)*-(?:bg|1|2|3)$/;
const COLOR_PREFIX = "--sk-color-";
const errors = [];
const fail = (msg) => errors.push(msg);

/** Parse CSS into [{ selector, decls: Map, media }]; at-rules are flattened with their prelude kept in `media`. */
function parse(file) {
  const src = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  const walk = (text, media) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      const head = text.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
        j++;
      }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith("@")) walk(body, head);
      else blocks.push({ selector: head.replace(/\s+/g, " "), decls: decls(body), media });
      i = j;
    }
  };
  walk(src, "");
  return blocks;
}

function decls(body) {
  const map = new Map();
  for (const part of body.split(";")) {
    const k = part.indexOf(":");
    if (k < 0) continue;
    const name = part.slice(0, k).trim();
    if (name) map.set(name, part.slice(k + 1).trim());
  }
  return map;
}

const isVariant = (selector) => /data-theme-variant/.test(selector);
const isMotion = (b) => /prefers-reduced-motion/.test(b.media);

// ---- base contract
const baseFile = join(HERE, "base.css");
const baseBlocks = parse(baseFile);
const declared = new Map();
for (const b of baseBlocks) if (!isMotion(b)) for (const [k, v] of b.decls) declared.set(k, v);
for (const b of baseBlocks)
  if (isMotion(b)) for (const k of b.decls.keys()) if (!declared.has(k)) fail(`base.css reduced-motion block sets undeclared ${k}`);
const colorTokens = [...declared.keys()].filter((k) => k.startsWith(COLOR_PREFIX));

// ---- themes
function checkLayer(file, blocks, label) {
  const set = new Set();
  for (const b of blocks) {
    if (!/^(\[data-app[^\]]*\]|\[data-theme-variant[^\]]*\]|:root)([ ,>]|$)/.test(b.selector.split(",")[0].trim()) || /[.#]/.test(b.selector.replace(/"[^"]*"/g, "")))
      fail(`${label}: selector "${b.selector}" is not an app or variant scope (no component selectors)`);
    for (const [k, v] of b.decls) {
      if (!k.startsWith("--sk-")) fail(`${label}: sets "${k}"; only --sk- custom properties are allowed`);
      else if (!declared.has(k) && !SCENE.test(k)) fail(`${label}: ${k} is not declared in base.css`);
      else set.add(k);
      if (SCENE.test(k) && !declared.has(k)) continue;
      if (v === "") fail(`${label}: ${k} has an empty value`);
    }
  }
  return set;
}

const appDirs = readdirSync(ROOT).filter((d) => d.endsWith("-app") && existsSync(join(ROOT, d, "theme.css")) && statSync(join(ROOT, d)).isDirectory());
if (appDirs.length === 0) fail("no <app>/theme.css files found");

const hauntedFile = join(HERE, "haunted.css");
const hauntedBlocks = parse(hauntedFile);
const hauntedSet = checkLayer(hauntedFile, hauntedBlocks, "haunted.css");
for (const b of hauntedBlocks) if (!isVariant(b.selector)) fail(`haunted.css: selector "${b.selector}" must be scoped to data-theme-variant`);
for (const c of colorTokens) if (!hauntedSet.has(c)) fail(`haunted.css does not set ${c}`);

// ---- colour maths
function parseColor(value) {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  if (short) return [...short[1]].map((c) => parseInt(c + c, 16));
  return null;
}
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

function resolve(env, name, depth = 0) {
  let v = env.get(name);
  if (v === undefined || depth > 5) return undefined;
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(v);
  return ref ? resolve(env, ref[1], depth + 1) : v;
}

const spec = JSON.parse(readFileSync(join(HERE, "required-pairs.json"), "utf8"));
const results = [];
function checkContext(name, env) {
  for (const p of spec.pairs) {
    const fgV = resolve(env, `${COLOR_PREFIX}${p.fg}`);
    const bgV = resolve(env, `${COLOR_PREFIX}${p.bg}`);
    const fg = fgV && parseColor(fgV);
    const bg = bgV && parseColor(bgV);
    if (!fg || !bg) {
      fail(`${name}: ${p.fg} on ${p.bg} cannot be resolved to opaque hex colours (${fgV} / ${bgV})`);
      continue;
    }
    const r = ratio(fg, bg);
    const need = spec.minimum[p.kind];
    const ok = r >= need;
    results.push({ name, pair: `${p.fg} on ${p.bg}`, r, need, ok });
    if (!ok) fail(`${name}: ${p.fg} (${fgV}) on ${p.bg} (${bgV}) is ${r.toFixed(2)}:1, needs ${need}:1 (${p.use})`);
  }
}

const apply = (env, blocks, pick) => {
  const out = new Map(env);
  for (const b of blocks) if (pick(b) && !isMotion(b)) for (const [k, v] of b.decls) out.set(k, v);
  return out;
};

const baseEnv = apply(new Map(), baseBlocks, () => true);
checkContext("base defaults", baseEnv);
checkContext("base defaults + haunted", apply(baseEnv, hauntedBlocks, () => true));

for (const dir of appDirs) {
  const file = join(ROOT, dir, "theme.css");
  const label = relative(ROOT, file);
  const blocks = parse(file);
  const set = checkLayer(file, blocks, label);
  for (const c of colorTokens) if (!set.has(c)) fail(`${label} does not set ${c}`);
  for (const b of blocks) if (!isVariant(b.selector) && !/^\[data-app="[a-z0-9-]+"\]$/.test(b.selector)) fail(`${label}: selector "${b.selector}" must be [data-app="..."] or a variant scope`);
  const appEnv = apply(baseEnv, blocks, (b) => !isVariant(b.selector));
  checkContext(`${dir}`, appEnv);
  const hEnv = apply(apply(appEnv, hauntedBlocks, () => true), blocks, (b) => isVariant(b.selector));
  checkContext(`${dir} + haunted`, hEnv);
}

// ---- report
const byContext = new Map();
for (const r of results) byContext.set(r.name, [...(byContext.get(r.name) ?? []), r]);
for (const [name, rows] of byContext) {
  const min = rows.reduce((a, b) => (b.r < a.r ? b : a));
  console.log(`${rows.every((r) => r.ok) ? "pass" : "FAIL"}  ${name}: ${rows.length} pairs, lowest ${min.r.toFixed(2)}:1 (${min.pair})`);
}
if (process.argv.includes("--verbose")) for (const r of results) console.log(`  ${r.ok ? "ok  " : "FAIL"} ${r.name} | ${r.pair} | ${r.r.toFixed(2)}:1 >= ${r.need}`);
console.log(`tokens declared in base.css: ${declared.size}`);

if (errors.length) {
  console.error(`\nToken check failed (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("Token check passed.");
