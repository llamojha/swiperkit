#!/usr/bin/env node
// Joins data/raw/off-products.json with data/overlay.json into data/records.json.
// Offline and deterministic: records sorted by code, keys in a fixed order. Run from foodsense-app/:
//   node data/prepare.mjs
// Exits non-zero, naming the code or term, when the two sides disagree or an overlay rule is broken.
// product_name and brands are dropped here: a card never shows OFF's own name or brand.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(HERE, f), "utf8"));

const raw = read("raw/off-products.json");
const overlay = read("overlay.json");
const blocklist = read("brand-blocklist.json");

const TOPICS = new Set([
  "Vegetables", "Fruit", "Dairy", "Grains", "Beans and nuts", "Drinks", "Snacks", "Sweets", "Spreads", "Ready meals",
]);
const LIMITS = { name: 40, facts: 60, explanation: 200 };
const JARGON = /nutri-?score|saturated fat|per 100 ?(g|ml)/i;
const norm = (s) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'");
const errors = [];
const fail = (code, msg) => errors.push(`${code}: ${msg}`);

const rawByCode = new Map(raw.products.map((p) => [p.code, p]));
for (const code of Object.keys(overlay)) if (!rawByCode.has(code)) fail(code, "in overlay.json but not in the raw subset");
for (const code of rawByCode.keys()) if (!(code in overlay)) fail(code, "in the raw subset but not in overlay.json");

// The blocklist must cover every brand seen in the raw subset, so a newly fetched product cannot slip in.
const listed = new Set(blocklist.map(norm));
for (const p of raw.products) {
  for (const b of p.brands.split(",").map((s) => norm(s.trim())).filter(Boolean)) {
    if (!listed.has(b)) fail(p.code, `brand "${b}" is missing from brand-blocklist.json`);
  }
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const blocked = blocklist.map((t) => new RegExp(`(^|[^a-z0-9])${escapeRe(norm(t))}($|[^a-z0-9])`));

const records = [];
for (const code of Object.keys(overlay).sort()) {
  const p = rawByCode.get(code);
  const o = overlay[code];
  if (!p) continue;
  for (const [field, max] of Object.entries(LIMITS)) {
    if (typeof o[field] !== "string" || !o[field].trim()) fail(code, `overlay.${field} is empty`);
    else if (o[field].length > max) fail(code, `overlay.${field} is ${o[field].length} chars (max ${max})`);
  }
  if (!TOPICS.has(o.topic)) fail(code, `unknown topic "${o.topic}"`);
  if (!/^[a-z][a-z0-9-]*$/.test(o.art ?? "")) fail(code, `art key "${o.art}" must be lower-case kebab-case`);
  if (!/\b(everyday food|sometimes food)\b/.test(o.explanation ?? "")) {
    fail(code, 'explanation must contain "everyday food" or "sometimes food"');
  }
  for (const field of ["name", "facts", "explanation"]) {
    const text = norm(o[field] ?? "");
    if (JARGON.test(text)) fail(code, `overlay.${field} uses nutrition jargon`);
    blocked.forEach((re, i) => re.test(text) && fail(code, `overlay.${field} contains blocklisted term "${blocklist[i]}"`));
  }
  records.push({
    art: o.art,
    code,
    explanation: o.explanation,
    facts: o.facts,
    name: o.name,
    nutriments: p.nutriments,
    nutriscore_grade: p.nutriscore_grade,
    topic: o.topic,
    url: `https://world.openfoodfacts.org/product/${code}`,
  });
}

const names = records.map((r) => r.name);
for (const dup of names.filter((n, i) => names.indexOf(n) !== i)) fail("*", `duplicate card name "${dup}"`);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
writeFileSync(join(HERE, "records.json"), `${JSON.stringify(records, null, 2)}\n`);
console.log(`wrote ${records.length} records -> data/records.json`);
