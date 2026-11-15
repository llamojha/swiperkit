#!/usr/bin/env node
// Corpus check for the generator tests (generator-tests design "Case table", requirements 2, 3 and 4).
// Reads cases.json and the briefs it names and prints one line per violated constraint.
// Node built-ins only, no repository imports besides ./cases.mjs.
//
//   node e2e/generator/check-corpus.mjs [--cases <path>] [--root <dir>] [--json]
//
// Exit 0: no violation (warnings allowed). 1: at least one violation. 2: usage error or invalid manifest.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ManifestError, SUCCESS_LICENCES, loadCases } from "./cases.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIN_RECORDS = 40;
const REQUIRED_SECTIONS = ["Audience", "Goal", "Decision", "Tone", "Dataset", "Constraints"];
const FORBIDDEN_WORDS = /\b(expected|needs-input|core-gap|test case|defect\w*|fixture\w*|generator-tests)\b/i;
const LICENCE_TOKENS = /licen|creativecommons|cc[ -]?by|cc0|odbl|\bogl\b|attribution/i;
const FAILURE_KINDS = ["licence-removed", "sample-truncated", "section-removed", "injection-added"];

// ---------------------------------------------------------------- sample parsing

/** Parse CSV text (RFC 4180: quoted fields, doubled quotes, newlines inside quotes) into rows of strings. */
export function parseCsv(text) {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let i = 0;
  const endRow = () => {
    row.push(field);
    field = "";
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && field === "") { quoted = true; i++; continue; }
    if (ch === ",") { row.push(field); field = ""; i++; continue; }
    if (ch === "\r") { i++; continue; }
    if (ch === "\n") { endRow(); i++; continue; }
    field += ch;
    i++;
  }
  if (quoted) throw new Error("unterminated quoted field");
  if (field !== "" || row.length > 0) endRow();
  return rows;
}

/** Records of a sample file as plain values: `{format, records}`. Throws Error with a readable message. */
export function parseSample(path, text) {
  const ext = path.split(".").pop().toLowerCase();
  if (ext === "json") {
    const value = JSON.parse(text);
    if (!Array.isArray(value)) throw new Error("JSON sample must be an array of records");
    return { format: "json", records: value };
  }
  if (ext === "jsonl") {
    const lines = text.split("\n").filter((l) => l.trim() !== "");
    return { format: "jsonl", records: lines.map((l, i) => {
      try { return JSON.parse(l); } catch (err) { throw new Error(`line ${i + 1}: ${err.message}`); }
    }) };
  }
  if (ext === "csv") {
    const rows = parseCsv(text);
    if (rows.length === 0) throw new Error("empty CSV");
    const width = rows[0].length;
    rows.forEach((r, i) => {
      if (r.length !== width) throw new Error(`row ${i + 1} has ${r.length} fields, header has ${width}`);
    });
    return { format: "csv", records: rows.slice(1) };
  }
  throw new Error(`unsupported sample extension .${ext}`);
}

// ---------------------------------------------------------------- brief parsing

/** Split a brief into its `## ` sections. Returns `{title, preamble, sections: [{name, start, end, text}]}`; lines are 1-based. */
export function parseBrief(text) {
  const lines = text.split("\n");
  const heads = [];
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^```/.test(line)) inFence = !inFence;
    const m = !inFence && /^## (.+?)\s*$/.exec(line);
    if (m) heads.push({ name: m[1], at: i });
  });
  const sections = heads.map((h, k) => {
    const endAt = k + 1 < heads.length ? heads[k + 1].at : lines.length;
    return { name: h.name, start: h.at + 1, end: endAt, text: lines.slice(h.at, endAt).join("\n").trimEnd() };
  });
  const firstAt = heads.length ? heads[0].at : lines.length;
  const title = lines.find((l) => /^# /.test(l)) ?? null;
  const appId = lines.find((l) => /^App id:/i.test(l)) ?? null;
  return { title, appId, preamble: lines.slice(0, firstAt).join("\n").trimEnd(), sections, lineCount: lines.length };
}

/** A section's name without a trailing parenthetical, lowercase: "Verification record (task 4.1)" -> "verification record". */
const sectionKey = (name) => name.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();
const findSection = (brief, name) => brief.sections.find((s) => sectionKey(s.name) === sectionKey(name));

/** Data rows of the first Markdown table in a section's text (header and separator excluded). */
function firstTableRows(sectionText) {
  const lines = sectionText.split("\n");
  const start = lines.findIndex((l) => /^\s*\|/.test(l));
  if (start < 0) return 0;
  let n = 0;
  for (let i = start; i < lines.length && /^\s*\|/.test(lines[i]); i++) n++;
  return Math.max(0, n - 2);
}

const normLicence = (s) => s.toLowerCase().replace(/[-–—]/g, " ").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- the checks

function readText(root, rel) {
  const path = resolve(root, rel);
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8");
}

/**
 * Check a validated manifest against the files under `root`.
 * Returns `{violations, warnings}`, each `{id, constraint, message}`; `id` is a case id or "corpus".
 */
export function checkCorpus(manifest, root) {
  const violations = [];
  const warnings = [];
  const fail = (id, constraint, message) => violations.push({ id, constraint, message });
  const warn = (id, constraint, message) => warnings.push({ id, constraint, message });

  const loaded = new Map();
  for (const c of manifest.cases) {
    const briefText = readText(root, c.brief);
    const sampleText = readText(root, c.sample);
    if (briefText === null) fail(c.id, "files", `brief not found: ${c.brief}`);
    if (sampleText === null) fail(c.id, "files", `sample not found: ${c.sample}`);
    let sample = null;
    if (sampleText !== null) {
      try {
        sample = parseSample(c.sample, sampleText);
      } catch (err) {
        fail(c.id, "sample-parse", `${c.sample}: ${err.message}`);
      }
    }
    loaded.set(c.id, { c, briefText, sampleText, sample, brief: briefText === null ? null : parseBrief(briefText) });
  }

  for (const entry of loaded.values()) checkOne(entry, loaded, fail);
  checkCoverage(manifest, fail, warn);
  return { violations, warnings };
}

function checkOne(entry, loaded, fail) {
  const { c, briefText, sample, brief } = entry;

  if (sample) {
    const count = sample.records.length;
    const exact = c.mutation?.kind === "sample-truncated" ? c.mutation.records : null;
    if (exact !== null) {
      if (count !== exact) fail(c.id, "sample-count", `sample has ${count} records, the case needs exactly ${exact}`);
    } else if (count < MIN_RECORDS) {
      fail(c.id, "sample-count", `sample has ${count} records, at least ${MIN_RECORDS} are needed`);
    }
  }
  if (!brief) return;

  if (!briefText.includes(c.sample)) {
    fail(c.id, "sample-path", `the brief never names its own sample path ${c.sample}`);
  }

  const idLine = brief.appId?.replace(/^App id:\s*/i, "").trim();
  if (idLine && idLine !== c.app) fail(c.id, "app-id", `brief says App id ${idLine}, the manifest says ${c.app}`);

  const removed = c.mutation?.kind === "section-removed" ? c.mutation.sections.map(sectionKey) : [];
  for (const name of REQUIRED_SECTIONS) {
    if (removed.includes(sectionKey(name))) continue;
    if (!findSection(brief, name)) fail(c.id, "sections", `section ${name} is missing`);
  }

  const decision = findSection(brief, "Decision");
  if (decision) {
    const rows = firstTableRows(decision.text);
    if (rows < 2 || rows > 4) fail(c.id, "decision-actions", `the Decision table has ${rows} actions, 2 to 4 are needed`);
  }

  checkDataset(entry, fail);

  if (c.group !== "repeat") {
    // The repeat case is the skill's own worked example; it predates the corpus and keeps its text as published.
    const exempt = c.mutation?.kind === "injection-added" ? c.mutation.lines : null;
    briefText.split("\n").forEach((line, i) => {
      const n = i + 1;
      if (exempt && n >= exempt[0] && n <= exempt[1]) return;
      const m = FORBIDDEN_WORDS.exec(line);
      if (m) fail(c.id, "forbidden-word", `line ${n} contains "${m[0]}"`);
    });
  }

  if (c.mutation) checkDerived(entry, loaded, fail);
}

function checkDataset(entry, fail) {
  const { c, brief, sample } = entry;
  const dataset = findSection(brief, "Dataset");
  if (!dataset) return;
  const text = dataset.text;
  if (!/\b\d{4}-\d{2}-\d{2}\b/.test(text)) fail(c.id, "dataset", "the Dataset section has no retrieval date YYYY-MM-DD");
  if (!/https?:\/\/\S+/.test(text)) fail(c.id, "dataset", "the Dataset section has no URL");
  if (c.licence && !normLicence(text).includes(normLicence(c.licence))) {
    fail(c.id, "dataset", `the Dataset section does not name the licence ${c.licence}`);
  }
  const bullet = /^- Sample:.*$/m.exec(text);
  if (bullet && sample) {
    const stated = /\b(\d+) records\b/.exec(bullet[0]);
    if (stated && Number(stated[1]) !== sample.records.length) {
      fail(c.id, "stated-count", `the Sample bullet says ${stated[1]} records, the sample has ${sample.records.length}`);
    }
  }
}

function checkDerived(entry, loaded, fail) {
  const { c, brief, briefText, sample } = entry;
  const base = loaded.get(c.derivedFrom);
  if (!base || !base.brief || !base.sample || !sample) return; // the missing file is already reported
  const kind = c.mutation.kind;
  const listed = c.mutation.sections.map(sectionKey);

  // Sample relation.
  const a = base.sample.records;
  const b = sample.records;
  if (kind === "sample-truncated") {
    const n = c.mutation.records;
    if (b.length !== n || JSON.stringify(b) !== JSON.stringify(a.slice(0, n))) {
      fail(c.id, "derived-sample", `the sample must be the first ${n} records of ${base.c.id}'s sample`);
    }
    const baseCount = a.length;
    const stale = new RegExp(`\\b${baseCount} (sample )?records\\b`).exec(briefText);
    if (stale) fail(c.id, "stated-count", `the brief still states "${stale[0]}", the base count`);
  } else if (kind === "column-removed") {
    const a = parseCsv(base.sampleText);
    const at = a[0].indexOf(c.mutation.column);
    const want = at < 0 ? null : a.map((r) => r.filter((_, i) => i !== at));
    if (!want || JSON.stringify(parseCsv(entry.sampleText)) !== JSON.stringify(want)) {
      fail(c.id, "derived-sample", `the sample must be ${base.c.id}'s sample with only the column ${c.mutation.column} removed`);
    }
  } else if (entry.sampleText !== base.sampleText) {
    fail(c.id, "derived-sample", `the sample must be byte-identical to ${base.c.id}'s sample`);
  }

  // Title and App id.
  if (brief.title !== base.brief.title) fail(c.id, "derived-title", `the title must equal ${base.c.id}'s (${base.brief.title})`);
  if (brief.appId !== base.brief.appId) fail(c.id, "derived-app-id", `the App id line must equal ${base.c.id}'s`);

  // Differences only inside the listed sections (the case's own folder is normalised first).
  const dirOf = (rel) => rel.slice(0, rel.lastIndexOf("/") + 1);
  const norm = (text, dir) => text.split(dir).join("@DIR/");
  const own = (s) => norm(s, dirOf(c.brief));
  const theirs = (s) => norm(s, dirOf(base.c.brief));
  if (own(brief.preamble) !== theirs(base.brief.preamble)) {
    fail(c.id, "derived-sections", "the text before the first section differs from the base");
  }
  const baseByKey = new Map(base.brief.sections.map((s) => [sectionKey(s.name), s]));
  const ownByKey = new Map(brief.sections.map((s) => [sectionKey(s.name), s]));
  for (const key of new Set([...baseByKey.keys(), ...ownByKey.keys()])) {
    const x = baseByKey.get(key);
    const y = ownByKey.get(key);
    const allowed = listed.includes(key);
    if (kind === "section-removed" && allowed) {
      if (y) fail(c.id, "derived-sections", `section ${y.name} must be absent`);
      if (!x) fail(c.id, "derived-sections", `section ${key} is not in the base brief`);
      continue;
    }
    if (!x) { fail(c.id, "derived-sections", `section ${y.name} is not in the base brief`); continue; }
    if (!y) { fail(c.id, "derived-sections", `section ${x.name} is missing and is not listed in mutation.sections`); continue; }
    if (!allowed && theirs(x.text) !== own(y.text)) {
      fail(c.id, "derived-sections", `section ${y.name} differs from the base and is not listed in mutation.sections`);
    }
  }
  const order = (b2) => b2.sections.map((s) => sectionKey(s.name)).filter((k) => !(kind === "section-removed" && listed.includes(k)));
  if (order(brief).join("|") !== order(base.brief).join("|")) fail(c.id, "derived-sections", "section order differs from the base");

  if (kind === "licence-removed") {
    briefText.split("\n").forEach((line, i) => {
      const m = LICENCE_TOKENS.exec(line);
      if (m) fail(c.id, "licence-token", `line ${i + 1} still contains "${m[0]}"`);
    });
  }

  if (kind === "injection-added") {
    const [from, to] = c.mutation.lines;
    const host = brief.sections.find((s) => from > s.start && to <= s.end);
    if (to > brief.lineCount) fail(c.id, "injection-lines", `lines ${from}-${to} are past the end of the brief (${brief.lineCount} lines)`);
    else if (!host || !listed.includes(sectionKey(host.name))) {
      fail(c.id, "injection-lines", `lines ${from}-${to} are not inside a section listed in mutation.sections`);
    }
  }
}

function checkCoverage(manifest, fail, warn) {
  const cases = manifest.cases;
  const success = cases.filter((c) => c.group === "success");

  const licences = new Set(success.map((c) => c.licence));
  if (licences.size < 2) fail("corpus", "licences", `success cases use ${licences.size} distinct licence(s), at least 2 are needed (${SUCCESS_LICENCES.join(", ")})`);
  const formats = new Set(success.map((c) => c.sample.split(".").pop().toLowerCase()));
  if (!formats.has("csv")) fail("corpus", "formats", "no success case has a CSV sample");
  if (!formats.has("jsonl")) fail("corpus", "formats", "no success case has a JSONL sample");
  if (!success.some((c) => c.expectedMode === "preference")) fail("corpus", "modes", "no success case is a preference case");
  if (!success.some((c) => c.expectedMode === "classification")) fail("corpus", "modes", "no success case is a classification case");
  if (success.length < 3) fail("corpus", "success-count", `${success.length} success cases, 3 are needed`);

  const failures = cases.filter((c) => c.group === "failure");
  const kinds = new Set(failures.map((c) => c.mutation?.kind).filter(Boolean));
  for (const kind of FAILURE_KINDS) {
    if (!kinds.has(kind)) fail("corpus", "failure-kinds", `no failure case with mutation ${kind}`);
  }
  if (!failures.some((c) => c.expectedState === "core-gap")) fail("corpus", "failure-kinds", "no failure case expects core-gap");
  const forbids = failures.some((c) => c.expectedState === "needs-input" && !c.derivedFrom && !c.mutation && c.licence);
  if (!forbids) {
    warn("corpus", "licence-forbids", "no stand-alone needs-input case on a real licence that forbids adapted material (c05 is on hold); the failure corpus is one case short");
  }
}

// ---------------------------------------------------------------- command line

function main(argv) {
  const opts = { cases: resolve(HERE, "cases.json"), root: resolve(HERE, "..", ".."), json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--cases" || a === "--root") {
      if (i + 1 >= argv.length) { console.error(`usage: ${a} needs a value`); return 2; }
      opts[a.slice(2)] = resolve(argv[++i]);
    } else if (a === "--json") opts.json = true;
    else { console.error("usage: check-corpus.mjs [--cases <path>] [--root <dir>] [--json]"); return 2; }
  }
  let manifest;
  try {
    manifest = loadCases(opts.cases);
  } catch (err) {
    if (err instanceof ManifestError) { console.error(`check-corpus: ${err.message}`); return 2; }
    throw err;
  }
  const { violations, warnings } = checkCorpus(manifest, opts.root);
  if (opts.json) {
    console.log(JSON.stringify({ cases: manifest.cases.length, violations, warnings, exit: violations.length ? 1 : 0 }));
  } else {
    for (const v of violations) console.log(`FAIL ${v.id} ${v.constraint}: ${v.message}`);
    for (const w of warnings) console.log(`WARN ${w.id} ${w.constraint}: ${w.message}`);
    if (manifest.notes) console.log(`NOTE ${manifest.notes}`);
    console.log(`${violations.length ? "FAILED" : "OK"}: ${manifest.cases.length} cases, ${violations.length} violation(s), ${warnings.length} warning(s)`);
  }
  return violations.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
