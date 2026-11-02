#!/usr/bin/env node
// Fetches the pinned Open Food Facts products (data/sources.json) into data/raw/off-products.json.
// Manual and networked: run `node data/fetch.mjs` from foodsense-app/. Node 18+, no dependencies.
// Polite by design: descriptive User-Agent, sequential requests, at least 1 s apart, field list only,
// no images. A product that is missing or lacks a required field is left out and reported, never filled in.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCES = "data/sources.json";
const OUT = join(HERE, "raw", "off-products.json");
const USER_AGENT = "SwiperKit-FoodSense/0.1 (+https://github.com/llamojha/kiroween2026)";
const DELAY_MS = 1500;
const GRADES = new Set(["a", "b", "c", "d", "e"]);
// Fields the expected rules read. A product without all of them cannot be classified honestly.
const REQUIRED_NUTRIMENTS = ["sugars_100g", "saturated-fat_100g", "salt_100g"];

const sources = JSON.parse(readFileSync(join(HERE, "sources.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
  }
  return value;
}

async function fetchProduct(code) {
  const url = `${sources.api.replace("{code}", encodeURIComponent(code))}?fields=${sources.fields.join(",")}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (res.ok) return res.json();
    if (res.status === 404) return { status: 0 };
    if (attempt === 3) throw new Error(`HTTP ${res.status} for ${code}`);
    await sleep(DELAY_MS * 4 * attempt);
  }
}

function pickRecord(code, body) {
  if (body.status === 0 || !body.product) return { reason: "product not found" };
  const p = body.product;
  const grade = p.nutriscore_grade;
  if (!GRADES.has(grade)) return { reason: `no usable nutriscore_grade (${JSON.stringify(grade)})` };
  const n = p.nutriments ?? {};
  const missing = REQUIRED_NUTRIMENTS.filter((k) => typeof n[k] !== "number");
  if (missing.length) return { reason: `missing nutriments: ${missing.join(", ")}` };
  const nutriments = Object.fromEntries(
    [...REQUIRED_NUTRIMENTS, "fiber_100g"].filter((k) => typeof n[k] === "number").map((k) => [k, n[k]]),
  );
  return {
    record: {
      brands: p.brands ?? "",
      categories_tags: p.categories_tags ?? [],
      code: String(p.code ?? code),
      lang: p.lang ?? "",
      nutriments,
      nutriscore_grade: grade,
      pnns_groups_1: p.pnns_groups_1 ?? "",
      product_name: p.product_name ?? "",
    },
  };
}

const products = [];
const skipped = [];
for (const [i, code] of sources.codes.entries()) {
  if (i > 0) await sleep(DELAY_MS);
  try {
    const { record, reason } = pickRecord(code, await fetchProduct(code));
    if (record) products.push(record);
    else skipped.push({ code, reason });
  } catch (err) {
    skipped.push({ code, reason: String(err.message ?? err) });
  }
}
products.sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));

const out = {
  source: {
    contents: "DbCL-1.0",
    licence: "ODbL-1.0",
    pinned: SOURCES,
    request: `GET ${sources.api}?fields=${sources.fields.join(",")}`,
    retrieved: new Date().toISOString().slice(0, 10),
    url: "https://world.openfoodfacts.org",
  },
  products,
};
mkdirSync(dirname(OUT), { recursive: true });
// `source` stays first so a reader sees the licence before the data; keys inside each part are sorted.
writeFileSync(OUT, `${JSON.stringify({ source: sortKeys(out.source), products: sortKeys(out.products) }, null, 2)}\n`);

console.log(`kept ${products.length} of ${sources.codes.length} products -> data/raw/off-products.json`);
for (const s of skipped) console.log(`SKIPPED ${s.code}: ${s.reason}`);
if (skipped.length) process.exitCode = 1;
