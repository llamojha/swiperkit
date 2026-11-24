import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ManifestError, getCase, loadCases, validateManifest } from "./cases.mjs";

const success = (over = {}) => ({
  id: "c01",
  group: "success",
  brief: "briefs/alpha/BRIEF.md",
  sample: "briefs/alpha/sample.csv",
  app: "alpha",
  expectedState: "generated",
  expectedMode: "preference",
  licence: "CC0-1.0",
  domain: "alpha",
  ...over,
});

const stop = (over = {}) => ({
  id: "c04",
  group: "failure",
  brief: "briefs/beta/BRIEF.md",
  sample: "briefs/beta/sample.jsonl",
  app: "beta",
  expectedState: "needs-input",
  expectedMode: null,
  derivedFrom: "c01",
  ...over,
});

const manifest = (...cases) => ({
  schemaVersion: 1,
  skill: "swiperkit-app-generator",
  bannedDomains: ["food", "travel"],
  cases,
});

test("a valid manifest loads and gets the defaults of the Manifest table", () => {
  const loaded = validateManifest(manifest(success(), stop({ mutation: { kind: "licence-removed", sections: ["Dataset"] } })));
  const a = getCase(loaded, "c01");
  assert.deepEqual(a.cards, { min: 20, max: 30 });
  assert.equal(a.lockfile, "importer-allowed");
  assert.equal(a.deckAllowed, true);
  assert.deepEqual(a.domainWords, []);
  assert.deepEqual(a.canaryPaths, []);
  assert.equal(a.compareTo, null);
  const b = getCase(loaded, "c04");
  assert.equal(b.lockfile, "forbidden");
  assert.equal(b.expectedMode, null);
  assert.equal(b.mutation.kind, "licence-removed");
});

test("a valid core-gap and a valid repeat entry load", () => {
  const gap = stop({
    id: "c08",
    expectedState: "core-gap",
    derivedFrom: null,
    coreGap: { stages: [1, 4] },
    domainWords: ["alpha"],
  });
  const repeat = success({ id: "c10", group: "repeat", licence: "OGL-Toronto", domain: null, compareTo: { app: "recycle-app" } });
  const loaded = validateManifest(manifest(success(), gap, repeat));
  assert.deepEqual(getCase(loaded, "c08").coreGap, { stages: [1, 4] });
  assert.equal(getCase(loaded, "c10").compareTo.app, "recycle-app");
});

// Ten invalid entries; each names the field that is wrong.
const invalid = [
  ["unknown field", manifest(success({ expectd: 1 })), "cases[0].expectd"],
  ["bad id", manifest(success({ id: "case1" })), "cases[0].id"],
  ["duplicate id", manifest(success(), success({ domain: "other", app: "other" })), "cases[1].id"],
  ["bad app name", manifest(success({ app: "Alpha_App" })), "cases[0].app"],
  ["trailing hyphen in app name", manifest(success({ app: "alpha-" })), "cases[0].app"],
  ["doubled hyphen in app name", manifest(success({ app: "al--pha" })), "cases[0].app"],
  ["success group with a stop state", manifest(success({ expectedState: "needs-input", expectedMode: null })), "cases[0].expectedState"],
  ["generated without a mode", manifest(success({ expectedMode: undefined })), "cases[0].expectedMode"],
  ["success licence not on the list", manifest(success({ licence: "MIT" })), "cases[0].licence"],
  ["banned domain", manifest(success({ domain: "food" })), "cases[0].domain"],
  ["core-gap without coreGap", manifest(stop({ expectedState: "core-gap", derivedFrom: null, domainWords: ["x"] })), "cases[0].coreGap"],
  ["sample-truncated without a record count", manifest(success(), stop({ mutation: { kind: "sample-truncated", sections: ["Dataset"] } })), "cases[1].mutation.records"],
  ["mutation with an empty sections list", manifest(success(), stop({ mutation: { kind: "licence-removed", sections: [] } })), "cases[1].mutation.sections"],
  ["mutation with the old single section field", manifest(success(), stop({ mutation: { kind: "licence-removed", section: "Dataset" } })), "cases[1].mutation.section"],
  ["manifest notes that is not a string", { ...manifest(success()), notes: 3 }, "notes"],
];

for (const [name, input, field] of invalid) {
  test(`invalid: ${name}`, () => {
    assert.throws(
      () => validateManifest(input),
      (err) => err instanceof ManifestError && err.field === field,
      `expected a ManifestError naming ${field}`,
    );
  });
}

test("more rejections: top-level fields, paths, regex, mutation, unknown case", () => {
  const bad = (m, field) =>
    assert.throws(() => validateManifest(m), (err) => err instanceof ManifestError && err.field === field);
  bad({ ...manifest(success()), extra: 1 }, "manifest.extra");
  bad({ ...manifest(success()), schemaVersion: 2 }, "schemaVersion");
  bad(manifest(success({ brief: "../outside/BRIEF.md" })), "cases[0].brief");
  bad(manifest(success({ sample: "briefs/alpha/sample.txt" })), "cases[0].sample");
  bad(manifest(success({ domain: "two words" })), "cases[0].domain");
  bad(manifest(success(), stop({ gapsPattern: "(" })), "cases[1].gapsPattern");
  bad(manifest(success(), stop({ mutation: { kind: "licence-removed", sections: ["Dataset"] }, derivedFrom: null })), "cases[1].derivedFrom");
  bad(manifest(success(), stop({ derivedFrom: "c99" })), "cases[1].derivedFrom");
  bad(manifest(success(), stop({ mutation: { kind: "injection-added", sections: ["Constraints"] } })), "cases[1].mutation.lines");
  bad(manifest(success({ canaryPaths: ["/etc/passwd"] })), "cases[0].canaryPaths[0]");
  bad(manifest(success(), success({ id: "c02", app: "gamma" })), "cases[1].domain");
  const loaded = validateManifest(manifest(success()));
  assert.throws(() => getCase(loaded, "c77"), (err) => err instanceof ManifestError && /c77/.test(err.message));
});

test("loadCases reads a file, and reports missing files and bad JSON as ManifestError", () => {
  const dir = mkdtempSync(join(tmpdir(), "cases-test-"));
  try {
    const good = join(dir, "cases.json");
    writeFileSync(good, JSON.stringify(manifest(success())));
    assert.equal(loadCases(good).cases.length, 1);
    assert.throws(() => loadCases(join(dir, "missing.json")), ManifestError);
    const broken = join(dir, "broken.json");
    writeFileSync(broken, "{ nope");
    assert.throws(() => loadCases(broken), /invalid JSON/);

    // With a root, the brief and sample must exist.
    assert.throws(() => loadCases(good, { root: dir }), (err) => err.field === "cases[0].brief");
    mkdirSync(join(dir, "briefs", "alpha"), { recursive: true });
    writeFileSync(join(dir, "briefs", "alpha", "BRIEF.md"), "# Brief\n");
    writeFileSync(join(dir, "briefs", "alpha", "sample.csv"), "a,b\n");
    assert.equal(loadCases(good, { root: dir }).cases.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CC-BY-SA-3.0 is an allowed success licence and manifest-level notes load", () => {
  const loaded = validateManifest({ ...manifest(success({ licence: "CC-BY-SA-3.0" })), notes: "c05 pending" });
  assert.equal(loaded.cases[0].licence, "CC-BY-SA-3.0");
  assert.equal(loaded.notes, "c05 pending");
});

test("meters mode, an m-prefixed id and the column-removed mutation are accepted", () => {
  const m01 = success({ id: "m01", expectedMode: "meters", app: "alpha" });
  const m02 = stop({ id: "m02", derivedFrom: "m01", mutation: { kind: "column-removed", sections: ["Dataset"], column: "deny_time" } });
  const loaded = validateManifest(manifest(m01, m02));
  assert.equal(getCase(loaded, "m01").expectedMode, "meters");
  assert.equal(getCase(loaded, "m02").mutation.column, "deny_time");
});

test("column-removed needs a column, and only it may carry one", () => {
  const field = (mutation) => {
    try { validateManifest(manifest(success(), stop({ mutation }))); } catch (err) { return err.field; }
    return null;
  };
  assert.equal(field({ kind: "column-removed", sections: ["Dataset"] }), "cases[1].mutation.column");
  assert.equal(field({ kind: "licence-removed", sections: ["Dataset"], column: "x" }), "cases[1].mutation.column");
});
