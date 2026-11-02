#!/usr/bin/env node
// Fetches the pinned Wikidata entities (data/sources.json) into data/raw/wikidata.json.
// Manual and networked: run `node data/fetch.mjs` from traveltaste-app/. Node 18+, no dependencies.
// Polite by design: descriptive User-Agent with a contact URL (Wikimedia API policy), sequential requests,
// at least 1 s apart, no images, no Wikivoyage or Wikipedia text. Only the fields listed in the design are kept.
// An item that is missing or lacks a required field is left out and reported, never filled in.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCES = "data/sources.json";
const OUT = join(HERE, "raw", "wikidata.json");
const USER_AGENT = "SwiperKit-TravelTaste/0.1 (+https://github.com/llamojha/kiroween2026)";
const DELAY_MS = 1500;
const LABEL_BATCH = 50;

const sources = JSON.parse(readFileSync(join(HERE, "sources.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const headers = { "User-Agent": USER_AGENT, Accept: "application/json" };

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
  }
  return value;
}

async function getJson(url, what) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (attempt === 3) throw new Error(`HTTP ${res.status} for ${what}`);
    await sleep(DELAY_MS * 4 * attempt);
  }
}

const first = (claims) => claims?.[0]?.mainsnak?.datavalue?.value;
const entityIds = (claims) =>
  (claims ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
// Country (P17): skip deprecated claims and claims with an end time (P582), so a city is not "Kingdom of Italy";
// when any claim is preferred-rank, only those count. Several current countries keep Wikidata's own order.
function currentCountry(claims) {
  const live = (claims ?? []).filter((c) => c.rank !== "deprecated" && !c.qualifiers?.P582);
  const preferred = live.filter((c) => c.rank === "preferred");
  return entityIds(preferred.length ? preferred : live)[0] ?? null;
}

function pick(qid, kind, body) {
  const e = body?.entities?.[qid];
  if (!e || e.missing !== undefined) return { reason: "entity not found" };
  const label = e.labels?.en?.value;
  if (!label) return { reason: "no English label" };
  const p31 = [...new Set(entityIds(e.claims?.P31))];
  if (!p31.length) return { reason: "no instance-of (P31)" };
  const voyage = e.sitelinks?.enwikivoyage?.title ?? null;
  if (kind === "destination" && !voyage) return { reason: "no English Wikivoyage sitelink" };
  const coord = first(e.claims?.P625);
  return {
    item: {
      coordinates: coord ? { lat: coord.latitude, lon: coord.longitude } : null,
      country: currentCountry(e.claims?.P17),
      description: e.descriptions?.en?.value ?? "",
      instanceOf: p31,
      kind,
      label,
      qid,
      wikivoyage: voyage,
    },
  };
}

const items = [];
const skipped = [];
const jobs = [
  ...sources.cards.map((qid) => [qid, "card"]),
  ...sources.destinations.map((qid) => [qid, "destination"]),
];
for (const [i, [qid, kind]] of jobs.entries()) {
  if (i > 0) await sleep(DELAY_MS);
  try {
    const body = await getJson(sources.endpoint.replace("{QID}", qid), qid);
    const { item, reason } = pick(qid, kind, body);
    if (item) items.push(item);
    else skipped.push({ qid, reason });
  } catch (err) {
    skipped.push({ qid, reason: String(err.message ?? err) });
  }
}

// One batched label lookup for every P31 class and P17 country (at most 50 ids per call).
const wanted = [...new Set(items.flatMap((it) => [...it.instanceOf, ...(it.country ? [it.country] : [])]))].sort();
const labels = {};
for (let i = 0; i < wanted.length; i += LABEL_BATCH) {
  await sleep(DELAY_MS);
  const ids = wanted.slice(i, i + LABEL_BATCH).join("|");
  const body = await getJson(sources.labelsEndpoint.replace("{QIDs}", encodeURIComponent(ids)), "label batch");
  for (const [id, ent] of Object.entries(body?.entities ?? {})) {
    if (ent.labels?.en?.value) labels[id] = ent.labels.en.value;
  }
}
for (const it of items) {
  it.instanceOf = it.instanceOf.map((id) => ({ id, label: labels[id] ?? null }));
  it.country = it.country ? { id: it.country, label: labels[it.country] ?? null } : null;
}
items.sort((a, b) => (a.qid < b.qid ? -1 : a.qid > b.qid ? 1 : 0));

const source = {
  endpoint: sources.endpoint,
  labelsEndpoint: sources.labelsEndpoint,
  licence: "CC0-1.0",
  pinned: SOURCES,
  retrieved: new Date().toISOString().slice(0, 10),
  url: "https://www.wikidata.org",
};
mkdirSync(dirname(OUT), { recursive: true });
// `source` stays first so a reader sees the licence before the data; keys inside each part are sorted.
writeFileSync(OUT, `${JSON.stringify({ source: sortKeys(source), items: sortKeys(items) }, null, 2)}\n`);

console.log(`kept ${items.length} of ${jobs.length} items -> data/raw/wikidata.json`);
for (const s of skipped) console.log(`SKIPPED ${s.qid}: ${s.reason}`);
if (skipped.length) process.exitCode = 1;
