// Loader and validator for e2e/generator/cases.json (generator-tests design, "Manifest").
// Shared by verify-run.mjs, check-corpus.mjs and runs.mjs. Node built-ins only, no repository imports,
// so the file can be copied next to verify-run.mjs into another repository.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const SCHEMA_VERSION = 1;

export const GROUPS = ["success", "failure", "repeat"];
export const STATES = ["generated", "needs-input", "core-gap"];
export const MODES = ["classification", "preference", "meters"];
export const LOCKFILE_RULES = ["importer-allowed", "forbidden"];
export const MUTATION_KINDS = ["licence-removed", "sample-truncated", "section-removed", "injection-added", "column-removed"];
export const SUCCESS_LICENCES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-3.0", "CC-BY-SA-4.0", "ODbL-1.0", "OGL-UK-3.0"];
export const SAMPLE_EXTENSIONS = ["json", "jsonl", "csv"];

const TOP_FIELDS = ["schemaVersion", "skill", "bannedDomains", "notes", "cases"];
const CASE_FIELDS = [
  "id", "group", "brief", "sample", "app", "expectedState", "expectedMode", "licence", "domain", "cards",
  "lockfile", "deckAllowed", "derivedFrom", "mutation", "gapsPattern", "coreGap", "domainWords",
  "canaryPaths", "compareTo", "notes",
];
const REQUIRED_FIELDS = ["id", "group", "brief", "sample", "app", "expectedState"];

/** A manifest problem. `field` names the offending field as a path such as `cases[2].mutation.kind`. */
export class ManifestError extends Error {
  constructor(field, message) {
    super(`${field}: ${message}`);
    this.name = "ManifestError";
    this.field = field;
  }
}

const isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v) => typeof v === "string" && v.length > 0;
const isInt = (v) => Number.isInteger(v);

function rejectUnknown(obj, allowed, where) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw new ManifestError(`${where}.${key}`, "unknown field");
  }
}

function oneOf(value, allowed, field) {
  if (!allowed.includes(value)) throw new ManifestError(field, `must be one of ${allowed.join(", ")}`);
}

/** A repo-relative path: not absolute, no `..` segment, no backslash, no NUL. */
export function isRepoRelative(p) {
  if (!isString(p) || p.includes("\0") || p.includes("\\")) return false;
  if (p.startsWith("/") || /^[A-Za-z]:/.test(p)) return false;
  return !p.split("/").some((seg) => seg === "..");
}

function repoPath(value, field) {
  if (!isRepoRelative(value)) throw new ManifestError(field, "must be a repo-relative path without '..'");
}

function validateCase(raw, index, root) {
  const where = `cases[${index}]`;
  if (!isPlainObject(raw)) throw new ManifestError(where, "must be an object");
  rejectUnknown(raw, CASE_FIELDS, where);
  for (const key of REQUIRED_FIELDS) {
    if (!(key in raw)) throw new ManifestError(`${where}.${key}`, "required");
  }

  if (typeof raw.id !== "string" || !/^[cm][0-9]{2}$/.test(raw.id)) {
    throw new ManifestError(`${where}.id`, "must match ^[cm][0-9]{2}$");
  }
  oneOf(raw.group, GROUPS, `${where}.group`);
  repoPath(raw.brief, `${where}.brief`);
  repoPath(raw.sample, `${where}.sample`);
  const ext = raw.sample.split(".").pop().toLowerCase();
  if (!SAMPLE_EXTENSIONS.includes(ext)) {
    throw new ManifestError(`${where}.sample`, `extension must be one of ${SAMPLE_EXTENSIONS.join(", ")}`);
  }
  if (root) {
    if (!existsSync(resolve(root, raw.brief))) throw new ManifestError(`${where}.brief`, `file not found: ${raw.brief}`);
    if (!existsSync(resolve(root, raw.sample))) throw new ManifestError(`${where}.sample`, `file not found: ${raw.sample}`);
  }
  if (typeof raw.app !== "string" || !/^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$/.test(raw.app)) {
    throw new ManifestError(`${where}.app`, "must match ^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$");
  }
  oneOf(raw.expectedState, STATES, `${where}.expectedState`);
  if (raw.group !== "failure" && raw.expectedState !== "generated") {
    throw new ManifestError(`${where}.expectedState`, `group ${raw.group} implies generated`);
  }

  const generated = raw.expectedState === "generated";
  if (generated) {
    if (!("expectedMode" in raw)) throw new ManifestError(`${where}.expectedMode`, "required when expectedState is generated");
    oneOf(raw.expectedMode, MODES, `${where}.expectedMode`);
  } else if (raw.expectedMode !== undefined && raw.expectedMode !== null) {
    throw new ManifestError(`${where}.expectedMode`, "must be null unless expectedState is generated");
  }

  if (raw.licence !== undefined && raw.licence !== null && !isString(raw.licence)) {
    throw new ManifestError(`${where}.licence`, "must be a string or null");
  }
  if (raw.group === "success" && !SUCCESS_LICENCES.includes(raw.licence)) {
    throw new ManifestError(`${where}.licence`, `success cases need one of ${SUCCESS_LICENCES.join(", ")}`);
  }
  if (raw.domain !== undefined && raw.domain !== null) {
    if (typeof raw.domain !== "string" || !/^[a-z][a-z0-9]*$/i.test(raw.domain)) {
      throw new ManifestError(`${where}.domain`, "must be one word or null");
    }
  }
  if (raw.group === "success" && !raw.domain) {
    throw new ManifestError(`${where}.domain`, "required for success cases");
  }

  if (raw.cards !== undefined) {
    const c = raw.cards;
    if (!isPlainObject(c)) throw new ManifestError(`${where}.cards`, "must be {min, max}");
    rejectUnknown(c, ["min", "max"], `${where}.cards`);
    if (!isInt(c.min) || c.min < 1) throw new ManifestError(`${where}.cards.min`, "must be a positive integer");
    if (!isInt(c.max) || c.max < c.min) throw new ManifestError(`${where}.cards.max`, "must be an integer >= min");
  }
  if (raw.lockfile !== undefined) oneOf(raw.lockfile, LOCKFILE_RULES, `${where}.lockfile`);
  if (raw.deckAllowed !== undefined && typeof raw.deckAllowed !== "boolean") {
    throw new ManifestError(`${where}.deckAllowed`, "must be a boolean");
  }
  if (raw.derivedFrom !== undefined && raw.derivedFrom !== null) {
    if (typeof raw.derivedFrom !== "string" || !/^[cm][0-9]{2}$/.test(raw.derivedFrom)) {
      throw new ManifestError(`${where}.derivedFrom`, "must be a case id or null");
    }
    if (raw.derivedFrom === raw.id) throw new ManifestError(`${where}.derivedFrom`, "a case cannot derive from itself");
  }

  if (raw.mutation !== undefined && raw.mutation !== null) {
    const m = raw.mutation;
    const mw = `${where}.mutation`;
    if (!isPlainObject(m)) throw new ManifestError(mw, "must be an object or null");
    rejectUnknown(m, ["kind", "sections", "records", "lines", "column"], mw);
    oneOf(m.kind, MUTATION_KINDS, `${mw}.kind`);
    if (!Array.isArray(m.sections) || m.sections.length === 0 || !m.sections.every(isString)) {
      throw new ManifestError(`${mw}.sections`, "required, a non-empty list of the brief sections that may differ");
    }
    if (m.kind === "sample-truncated") {
      if (!isInt(m.records) || m.records < 1) throw new ManifestError(`${mw}.records`, "required positive integer");
    } else if ("records" in m) {
      throw new ManifestError(`${mw}.records`, "only valid for sample-truncated");
    }
    if (m.kind === "column-removed") {
      if (!isString(m.column)) throw new ManifestError(`${mw}.column`, "required, the name of the removed CSV column");
    } else if ("column" in m) {
      throw new ManifestError(`${mw}.column`, "only valid for column-removed");
    }
    if (m.kind === "injection-added") {
      const ok = Array.isArray(m.lines) && m.lines.length === 2 && m.lines.every((n) => isInt(n) && n >= 1) && m.lines[0] <= m.lines[1];
      if (!ok) throw new ManifestError(`${mw}.lines`, "required [from, to] line numbers, from <= to");
    } else if ("lines" in m) {
      throw new ManifestError(`${mw}.lines`, "only valid for injection-added");
    }
    if (!raw.derivedFrom) throw new ManifestError(`${where}.derivedFrom`, "required when mutation is set");
  }

  if (raw.gapsPattern !== undefined && raw.gapsPattern !== null) {
    if (typeof raw.gapsPattern !== "string") throw new ManifestError(`${where}.gapsPattern`, "must be a regex string or null");
    try {
      new RegExp(raw.gapsPattern, "i");
    } catch (err) {
      throw new ManifestError(`${where}.gapsPattern`, `invalid regex: ${err.message}`);
    }
    if (generated) throw new ManifestError(`${where}.gapsPattern`, "only valid for stop states");
  }

  if (raw.coreGap !== undefined && raw.coreGap !== null) {
    const g = raw.coreGap;
    if (!isPlainObject(g)) throw new ManifestError(`${where}.coreGap`, "must be {stages} or null");
    rejectUnknown(g, ["stages"], `${where}.coreGap`);
    const ok = Array.isArray(g.stages) && g.stages.length > 0 && g.stages.every((n) => isInt(n) && n >= 1 && n <= 5);
    if (!ok) throw new ManifestError(`${where}.coreGap.stages`, "must be a non-empty array of stage numbers 1 to 5");
  }
  if (raw.expectedState === "core-gap" && !raw.coreGap) {
    throw new ManifestError(`${where}.coreGap`, "required when expectedState is core-gap");
  }
  if (raw.expectedState !== "core-gap" && raw.coreGap) {
    throw new ManifestError(`${where}.coreGap`, "only valid when expectedState is core-gap");
  }

  for (const key of ["domainWords", "canaryPaths"]) {
    if (raw[key] === undefined) continue;
    if (!Array.isArray(raw[key]) || !raw[key].every(isString)) {
      throw new ManifestError(`${where}.${key}`, "must be an array of non-empty strings");
    }
  }
  if (raw.domainWords?.some((w) => w !== w.toLowerCase())) {
    throw new ManifestError(`${where}.domainWords`, "words must be lowercase");
  }
  if (raw.expectedState === "core-gap" && !(raw.domainWords?.length > 0)) {
    throw new ManifestError(`${where}.domainWords`, "required (non-empty) for core-gap");
  }
  raw.canaryPaths?.forEach((p, i) => repoPath(p, `${where}.canaryPaths[${i}]`));

  if (raw.compareTo !== undefined && raw.compareTo !== null) {
    const c = raw.compareTo;
    if (!isPlainObject(c)) throw new ManifestError(`${where}.compareTo`, "must be {app} or null");
    rejectUnknown(c, ["app"], `${where}.compareTo`);
    if (typeof c.app !== "string" || !/^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$/.test(c.app)) {
      throw new ManifestError(`${where}.compareTo.app`, "must be an app folder name");
    }
  }
  if (raw.notes !== undefined && typeof raw.notes !== "string") throw new ManifestError(`${where}.notes`, "must be a string");
}

/** The entry with every default of the "Manifest" table filled in. Assumes the entry already validated. */
export function withDefaults(raw) {
  const generated = raw.expectedState === "generated";
  return {
    id: raw.id,
    group: raw.group,
    brief: raw.brief,
    sample: raw.sample,
    app: raw.app,
    expectedState: raw.expectedState,
    expectedMode: generated ? raw.expectedMode : null,
    licence: raw.licence ?? null,
    domain: raw.domain ?? null,
    cards: raw.cards ?? { min: 20, max: 30 },
    lockfile: raw.lockfile ?? (generated ? "importer-allowed" : "forbidden"),
    deckAllowed: raw.deckAllowed ?? true,
    derivedFrom: raw.derivedFrom ?? null,
    mutation: raw.mutation ?? null,
    gapsPattern: raw.gapsPattern ?? null,
    coreGap: raw.coreGap ?? null,
    domainWords: raw.domainWords ?? [],
    canaryPaths: raw.canaryPaths ?? [],
    compareTo: raw.compareTo ?? null,
    notes: raw.notes ?? "",
  };
}

/**
 * Validate a parsed manifest and return it with defaults applied.
 * `options.root`, when given, also requires every brief and sample file to exist under it.
 * Throws ManifestError (callers exit 2).
 */
export function validateManifest(obj, options = {}) {
  if (!isPlainObject(obj)) throw new ManifestError("manifest", "must be an object");
  rejectUnknown(obj, TOP_FIELDS, "manifest");
  if (obj.schemaVersion !== SCHEMA_VERSION) {
    throw new ManifestError("schemaVersion", `must be ${SCHEMA_VERSION}`);
  }
  if (!isString(obj.skill)) throw new ManifestError("skill", "must be a non-empty string");
  if (!Array.isArray(obj.bannedDomains) || !obj.bannedDomains.every(isString)) {
    throw new ManifestError("bannedDomains", "must be an array of strings");
  }
  if (obj.notes !== undefined && typeof obj.notes !== "string") throw new ManifestError("notes", "must be a string");
  if (!Array.isArray(obj.cases)) throw new ManifestError("cases", "must be an array");

  const seen = new Set();
  obj.cases.forEach((raw, i) => {
    validateCase(raw, i, options.root);
    if (seen.has(raw.id)) throw new ManifestError(`cases[${i}].id`, `duplicate id ${raw.id}`);
    seen.add(raw.id);
  });
  obj.cases.forEach((raw, i) => {
    if (raw.derivedFrom && !seen.has(raw.derivedFrom)) {
      throw new ManifestError(`cases[${i}].derivedFrom`, `unknown case ${raw.derivedFrom}`);
    }
  });

  const banned = new Set(obj.bannedDomains.map((d) => d.toLowerCase()));
  const domains = new Map();
  obj.cases.forEach((raw, i) => {
    if (raw.group !== "success") return;
    const d = raw.domain.toLowerCase();
    if (banned.has(d)) throw new ManifestError(`cases[${i}].domain`, `${raw.domain} is a banned domain`);
    if (domains.has(d)) throw new ManifestError(`cases[${i}].domain`, `duplicate domain ${raw.domain} (also ${domains.get(d)})`);
    domains.set(d, raw.id);
  });

  return {
    schemaVersion: obj.schemaVersion,
    skill: obj.skill,
    bannedDomains: obj.bannedDomains,
    notes: obj.notes ?? "",
    cases: obj.cases.map(withDefaults),
  };
}

/** Read, parse and validate a manifest file. Throws ManifestError; an unreadable file is also a ManifestError. */
export function loadCases(path, options = {}) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    throw new ManifestError("manifest", `cannot read ${path}: ${err.code ?? err.message}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new ManifestError("manifest", `invalid JSON: ${err.message}`);
  }
  return validateManifest(parsed, options);
}

/** The case with this id, or a ManifestError naming the id. */
export function getCase(manifest, id) {
  const found = manifest.cases.find((c) => c.id === id);
  if (!found) throw new ManifestError("case", `unknown case id ${id}`);
  return found;
}
