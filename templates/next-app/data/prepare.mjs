// Prepare step: data/raw/sample.json -> data/records.json.
// The template joins nothing: it sorts by id and writes canonical JSON (sorted keys, 2 spaces, final newline).
// Replace the body of `prepare` only to flatten, join or clean text; do not invent values.
// Usage: node data/prepare.mjs
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

function prepare(raw) {
  return [...raw].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const raw = JSON.parse(await readFile(join(here, "raw", "sample.json"), "utf8"));
const records = prepare(raw);
await writeFile(join(here, "records.json"), `${JSON.stringify(canonical(records), null, 2)}\n`);
console.log(`wrote data/records.json (${records.length} records)`);
