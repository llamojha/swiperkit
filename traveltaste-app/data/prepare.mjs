#!/usr/bin/env node
// Joins data/raw/wikidata.json, data/traits-by-class.json and data/overlay.json into
// data/records.json (cards) and data/destinations.json (catalog).
// Offline and deterministic: items sorted by QID, keys in a fixed order. Run from traveltaste-app/:
//   node data/prepare.mjs
// Exits non-zero, naming the QID, class or trait, when the sides disagree or a rule is broken.
//
// Weights: per item, the per-trait maximum over its P31 classes in the class table; then the overlay's
// `weights` replace per trait (0 removes a trait). Every override carries a one-line `reason` in the overlay.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(HERE, f), "utf8"));

const raw = read("raw/wikidata.json");
const classTable = read("traits-by-class.json");
const overlay = read("overlay.json");
const sources = read("sources.json");

const TRAITS = ["adventure", "culture", "food", "nature", "nightlife", "relaxation"];
const CARD_LIMITS = { title: 60, short: 24, kind: 20, line: 90 };
const WHY_LIMIT = 90;
const PER_LEAD_MIN = 4; // the deck build keeps 4 cards per lead trait
const errors = [];
const fail = (id, msg) => errors.push(`${id}: ${msg}`);

const byQid = new Map(raw.items.map((it) => [it.qid, it]));

// Pinned lists, raw subset and overlay must name exactly the same items.
const pinned = { card: new Set(sources.cards), destination: new Set(sources.destinations) };
for (const qid of pinned.card) if (pinned.destination.has(qid)) fail(qid, "pinned as both a card and a destination");
for (const [kind, set] of Object.entries(pinned)) {
  for (const qid of set) {
    const it = byQid.get(qid);
    if (!it) fail(qid, `pinned ${kind} missing from the raw subset`);
    else if (it.kind !== kind) fail(qid, `raw subset has it as a ${it.kind}, sources.json pins it as a ${kind}`);
  }
}
for (const [section, kind] of [["cards", "card"], ["destinations", "destination"]]) {
  for (const qid of Object.keys(overlay[section] ?? {})) {
    if (!pinned[kind].has(qid)) fail(qid, `in overlay.${section} but not pinned as a ${kind}`);
  }
  for (const qid of pinned[kind]) if (!(qid in (overlay[section] ?? {}))) fail(qid, `no overlay.${section} entry`);
}

// Every P31 class in the raw subset must be in the class table, with integer weights 0..3 on known traits.
const checkWeights = (id, where, weights) => {
  for (const [t, v] of Object.entries(weights)) {
    if (!TRAITS.includes(t)) fail(id, `${where}: unknown trait "${t}"`);
    else if (!Number.isInteger(v) || v < 0 || v > 3) fail(id, `${where}: ${t} weight ${JSON.stringify(v)} is not an integer 0..3`);
  }
};
for (const [cls, entry] of Object.entries(classTable)) checkWeights(cls, "class table", entry.weights ?? {});
for (const it of raw.items) {
  for (const c of it.instanceOf) if (!(c.id in classTable)) fail(it.qid, `class ${c.id} (${c.label}) is missing from traits-by-class.json`);
}

function weightsFor(it, o) {
  const w = {};
  for (const c of it.instanceOf) {
    for (const [t, v] of Object.entries(classTable[c.id]?.weights ?? {})) w[t] = Math.max(w[t] ?? 0, v);
  }
  if (o.weights) {
    checkWeights(it.qid, "overlay", o.weights);
    if (!o.reason?.trim()) fail(it.qid, "overlay weights without a reason");
    Object.assign(w, o.weights);
  } else if (o.reason) {
    fail(it.qid, "overlay has a reason but no weights");
  }
  const out = Object.fromEntries(TRAITS.filter((t) => w[t] > 0).map((t) => [t, w[t]]));
  if (!Object.keys(out).length) fail(it.qid, "all trait weights are 0");
  return out;
}

const leadOf = (weights) => TRAITS.reduce((best, t) => ((weights[t] ?? 0) > (weights[best] ?? 0) ? t : best), TRAITS[0]);
const text = (id, field, value, max) => {
  if (typeof value !== "string" || !value.trim()) fail(id, `overlay.${field} is empty`);
  else if (value.length > max) fail(id, `overlay.${field} is ${value.length} chars (max ${max})`);
};
const wikivoyageUrl = (title) => `https://en.wikivoyage.org/wiki/${encodeURI(title.replace(/ /g, "_"))}`;
const cmp = (a, b) => (a.qid < b.qid ? -1 : a.qid > b.qid ? 1 : 0);

const cards = [];
const destinations = [];
for (const it of raw.items) {
  if (it.kind === "card") {
    const o = overlay.cards?.[it.qid];
    if (!o) continue;
    for (const [f, max] of Object.entries(CARD_LIMITS)) text(it.qid, f, o[f], max);
    if (!/^[a-z][a-z0-9-]*$/.test(o.art ?? "")) fail(it.qid, `art key "${o.art}" must be lower-case kebab-case`);
    const country = o.country ?? it.country?.label;
    if (!country) fail(it.qid, "no country in Wikidata and no overlay.country");
    const weights = weightsFor(it, o);
    cards.push({
      art: o.art,
      country,
      kind: o.kind,
      lead: leadOf(weights),
      line: o.line,
      place: it.label,
      qid: it.qid,
      short: o.short,
      title: o.title,
      url: `https://www.wikidata.org/wiki/${it.qid}`,
      weights,
    });
  } else {
    const o = overlay.destinations?.[it.qid];
    if (!o) continue;
    text(it.qid, "why", o.why, WHY_LIMIT);
    destinations.push({
      qid: it.qid,
      title: it.label,
      url: wikivoyageUrl(it.wikivoyage),
      weights: weightsFor(it, o),
      why: o.why,
    });
  }
}
cards.sort(cmp);
destinations.sort(cmp);

const titles = cards.map((c) => c.title);
for (const dup of titles.filter((t, i) => titles.indexOf(t) !== i)) fail("*", `duplicate card title "${dup}"`);
const arts = cards.map((c) => c.art);
for (const dup of arts.filter((a, i) => arts.indexOf(a) !== i)) fail("*", `duplicate art key "${dup}"`);

if (cards.length < 30 || cards.length > 36) fail("*", `${cards.length} cards (need 30 to 36)`);
if (destinations.length < 12 || destinations.length > 18) fail("*", `${destinations.length} destinations (need 12 to 18)`);
const lead = Object.fromEntries(TRAITS.map((t) => [t, cards.filter((c) => c.lead === t).length]));
for (const [t, n] of Object.entries(lead)) if (n < PER_LEAD_MIN) fail("*", `only ${n} cards lead with ${t} (need ${PER_LEAD_MIN})`);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
writeFileSync(join(HERE, "records.json"), `${JSON.stringify(cards, null, 2)}\n`);
writeFileSync(join(HERE, "destinations.json"), `${JSON.stringify(destinations, null, 2)}\n`);
console.log(`wrote ${cards.length} cards -> data/records.json (lead: ${TRAITS.map((t) => `${t} ${lead[t]}`).join(", ")})`);
console.log(`wrote ${destinations.length} destinations -> data/destinations.json`);
