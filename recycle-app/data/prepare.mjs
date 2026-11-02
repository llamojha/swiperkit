// Prepare step: data/raw/sample.json -> data/records.json.
// The City publishes `instructions` as an array of sentences. `map` has no operator that joins an array,
// so this step joins them with a single space and turns non-breaking spaces into normal spaces.
// Every other field (including `category`, which is compared exactly) is kept as published.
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

function clean(text) {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function prepare(raw) {
  return [...raw]
    .map((record) => ({
      ...record,
      instructions: Array.isArray(record.instructions)
        ? record.instructions.map(clean).filter((sentence) => sentence !== "").join(" ")
        : clean(String(record.instructions ?? "")),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const raw = JSON.parse(await readFile(join(here, "raw", "sample.json"), "utf8"));
const records = prepare(raw);
await writeFile(join(here, "records.json"), `${JSON.stringify(canonical(records), null, 2)}\n`);
console.log(`wrote data/records.json (${records.length} records)`);
