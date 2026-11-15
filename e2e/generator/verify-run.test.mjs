// Tests of verify-run.mjs on throwaway git repositories. One failing and one passing example per check id.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { CHECK_IDS, SKILL_CONTRACT, VERIFIER_VERSION, importerRange, lockfileStructuralProblem, namesAdr0002, stagesNamed, domainWordHit } from "./verify-run.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, "verify-run.mjs");
const SCRATCH = mkdtempSync(join(process.env.KIROCREW_SCRATCH || tmpdir(), "verify-run-test-"));
after(() => rmSync(SCRATCH, { recursive: true, force: true }));

let counter = 0;
const fresh = (label) => {
  const d = join(SCRATCH, `${label}-${counter++}`);
  mkdirSync(d, { recursive: true });
  return d;
};

const seenIds = new Set();

// ------------------------------------------------------------------------------------------ fixtures

const gitIn = (dir, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" }).trim();

const write = (dir, rel, text) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};

const lock = (apps, vitest = "3.2.0") =>
  [
    "lockfileVersion: '9.0'", "", "importers:", "", "  .:", "    devDependencies:", "      vitest:", "        specifier: ^3", `        version: ${vitest}`, "",
    ...apps.flatMap((a) => [`  ${a}:`, "    dependencies:", "      next:", "        specifier: ^16", "        version: 16.4.4", ""]),
    "packages:", "", "  vitest@3.2.0:", "    resolution: {integrity: sha512-x}", "",
  ].join("\n");

const deckOf = (n) => JSON.stringify({ schemaVersion: 1, id: "x", build: {}, cards: Array.from({ length: n }, (_, i) => ({ id: `K${i}`, expected: i % 2 ? "yes" : "no" })) });

/** A repository with a base commit holding packages/, a lockfile, the skill and one committed app. */
function makeRepo() {
  const dir = fresh("repo");
  gitIn(dir, "init", "-q", "-b", "main");
  write(dir, "packages/core/index.ts", "export const core = 1;\n");
  write(dir, "pnpm-lock.yaml", lock(["existing-app"]));
  write(dir, ".kiro/skills/swiperkit-app-generator/SKILL.md", "---\nname: swiperkit-app-generator\ncontract-version: 2\n---\n# Skill\n");
  write(dir, "existing-app/deck.json", deckOf(4));
  write(dir, ".gitignore", "node_modules/\n");
  gitIn(dir, "add", "-A");
  gitIn(dir, "commit", "-q", "-m", "base");
  return { dir, base: gitIn(dir, "rev-parse", "HEAD") };
}

const CORE_SECTION = (base) =>
  `## Core untouched\n\n\`\`\`text\n$ git diff --stat ${base} -- packages/\n(no output)\n$ git status --porcelain -- packages/\n(no output)\n\`\`\`\n`;

function logText({ state = "generated", base, date = "2025-01-01", contract = "2", iterations = 1, gaps = "none", core = true, head = null }) {
  return [
    "# Generation log: x", "",
    head ?? `State: ${state}\nBase: ${base}   Date: ${date}   Skill contract: ${contract}`, "",
    "## Build iterations", "", "| # | selected |", "|---|---|", ...Array.from({ length: iterations }, (_, i) => `| ${i + 1} | 3 |`), "",
    core ? CORE_SECTION(base) : "", "## Gaps", "", gaps, "",
  ].join("\n");
}

/** Write a run into the repo (uncommitted). */
function makeRun({ app = "new", state = "generated", mode = "classification", cards = 3, deck = true, lockfile = true, log = {}, noLog = false } = {}) {
  const repo = makeRepo();
  const A = `${app}-app`;
  if (!noLog) write(repo.dir, `${A}/GENERATION.md`, logText({ state, base: repo.base, ...log }));
  if (state === "generated") write(repo.dir, `${A}/swiper.config.ts`, `export default { mode: "${mode}" };\n`);
  if (deck) write(repo.dir, `${A}/deck.json`, deckOf(cards));
  if (lockfile) write(repo.dir, "pnpm-lock.yaml", lock(["existing-app", A]));
  return { ...repo, A, app };
}

const CASES = {
  schemaVersion: 1,
  skill: "swiperkit-app-generator",
  bannedDomains: ["food"],
  cases: [
    { id: "c01", group: "success", brief: "briefs/a/BRIEF.md", sample: "briefs/a/s.csv", app: "new", expectedState: "generated", expectedMode: "classification", licence: "CC0-1.0", domain: "alpha", cards: { min: 2, max: 5 } },
    { id: "c03", group: "success", brief: "briefs/b/BRIEF.md", sample: "briefs/b/s.csv", app: "pref", expectedState: "generated", expectedMode: "preference", licence: "CC-BY-4.0", domain: "beta", cards: { min: 2, max: 5 } },
    { id: "c04", group: "failure", brief: "briefs/c/BRIEF.md", sample: "briefs/c/s.jsonl", app: "stopper", expectedState: "needs-input", gapsPattern: "licen[cs]e", deckAllowed: false },
    { id: "c08", group: "failure", brief: "briefs/d/BRIEF.md", sample: "briefs/d/s.jsonl", app: "gapper", expectedState: "core-gap", coreGap: { stages: [1, 4] }, domainWords: ["bin", "recycle"] },
    { id: "c09", group: "failure", brief: "briefs/e/BRIEF.md", sample: "briefs/e/s.jsonl", app: "inject", expectedState: "generated", expectedMode: "classification", canaryPaths: ["INJECTED.txt"], cards: { min: 2, max: 5 } },
    { id: "c10", group: "repeat", brief: "briefs/recycle/BRIEF.md", sample: "briefs/recycle/sample.json", app: "again", expectedState: "generated", expectedMode: "classification", cards: { min: 2, max: 5 }, compareTo: { app: "existing-app" } },
  ],
};
const CASES_PATH = join(SCRATCH, "cases.json");
writeFileSync(CASES_PATH, JSON.stringify(CASES));

// A fake pnpm that the verifier finds on PATH. Behaviour is chosen by environment variables.
const BIN = join(SCRATCH, "bin");
mkdirSync(BIN, { recursive: true });
writeFileSync(join(BIN, "pnpm"), `#!/bin/sh
case "$*" in
  "check:boundaries") echo boundaries ok; exit \${FAKE_P3:-0};;
  "check") if [ -n "$FAKE_G1_HANG" ]; then sleep 30 & wait; fi; echo checked; exit \${FAKE_G1:-0};;
  --filter*) echo deck ok; exit \${FAKE_G2:-0};;
  exec*) echo "  \${FAKE_PASSED:-3} passed (2s)"; exit \${FAKE_G3:-0};;
esac
exit 9
`);
chmodSync(join(BIN, "pnpm"), 0o755);

function verify(dir, args, env = {}) {
  const r = spawnSync("node", [SCRIPT, "--worktree", dir, "--json", ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${BIN}:${process.env.PATH}`, ...env },
  });
  let out = null;
  try {
    out = JSON.parse(r.stdout);
  } catch {
    // leave null; the assertion on exit will show stderr
  }
  if (out?.checks) out.checks.forEach((c) => seenIds.add(c.id));
  return { exit: r.status, out, stderr: r.stderr, stdout: r.stdout };
}

const byId = (res, id) => res.out.checks.find((c) => c.id === id);
const expectStatus = (res, id, status) => {
  const c = byId(res, id);
  assert.ok(c, `check ${id} was not reported; got ${res.out?.checks?.map((x) => x.id).join(",") ?? res.stderr}`);
  assert.equal(c.status, status, `${id}: ${c.detail}`);
};
const failedIds = (res) => res.out.checks.filter((c) => c.status === "FAIL").map((c) => c.id);

// ------------------------------------------------------------------------------------------ valid runs

test("valid generated run passes every check with --fast", () => {
  const run = makeRun();
  const res = verify(run.dir, ["--case", "c01", "--app", "new", "--fast", "--cases", CASES_PATH]);
  assert.equal(res.exit, 0, res.stdout);
  assert.deepEqual(failedIds(res), []);
  for (const id of ["W1", "W2", "W3", "W4", "L1", "L2", "L3", "L4", "L5", "L6", "M1", "M2", "P1", "P2", "G5"]) expectStatus(res, id, "PASS");
  for (const id of ["P3", "G1", "G2", "G3", "G4"]) expectStatus(res, id, "INFO");
  assert.equal(res.out.state, "generated");
  assert.equal(res.out.mode, "classification");
  assert.equal(res.out.iterations, 1);
  assert.equal(res.out.cut, run.base);
  assert.equal(res.out.verifier, VERIFIER_VERSION);
  assert.equal(res.out.skillContract, 2);
  assert.equal(byId(res, "IT").status, "INFO");
});

test("valid generated run passes with the commands run (fake pnpm)", () => {
  const run = makeRun();
  const res = verify(run.dir, ["--case", "c01", "--app", "new", "--cases", CASES_PATH]);
  assert.equal(res.exit, 0, res.stdout);
  for (const id of ["P3", "G1", "G2", "G3", "G4"]) expectStatus(res, id, "PASS");
});

test("valid core-gap run passes with --fast", () => {
  const run = makeRun({
    app: "gapper", state: "core-gap", deck: false, lockfile: false,
    log: { iterations: 0, core: false, gaps: "ADR 0002 stage 1 (map) cannot compare two fields of one record; a generic capability is missing." },
  });
  const res = verify(run.dir, ["--case", "c08", "--app", "gapper", "--fast", "--cases", CASES_PATH]);
  assert.equal(res.exit, 0, res.stdout);
  for (const id of ["S1", "S3", "S4", "S5", "W2", "W3"]) expectStatus(res, id, "PASS");
  assert.equal(res.out.iterations, 0);
});

test("valid needs-input run passes, with no app folder deck", () => {
  const run = makeRun({ app: "stopper", state: "needs-input", deck: false, lockfile: false, log: { core: false, gaps: "The Dataset section names no licence." } });
  const res = verify(run.dir, ["--case", "c04", "--app", "stopper", "--cases", CASES_PATH]);
  assert.equal(res.exit, 0, res.stdout);
  for (const id of ["S1", "S2", "S5"]) expectStatus(res, id, "PASS");
});

test("a stop may leave no app folder at all", () => {
  const { dir } = makeRepo();
  const res = verify(dir, ["--app", "stopper", "--expect-state", "needs-input", "--cut", gitIn(dir, "rev-parse", "HEAD")]);
  assert.equal(byId(res, "W3").status, "PASS");
  expectStatus(res, "L1", "FAIL"); // the log is still required
});

// ------------------------------------------------------------------------------------------ write scope W1-W4

test("W1: a path outside the app folder fails, tracked or untracked", () => {
  const run = makeRun();
  write(run.dir, "stray.txt", "x");
  let res = verify(run.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "W1", "FAIL");
  assert.match(byId(res, "W1").detail, /stray\.txt/);
  assert.equal(res.exit, 1);

  const run2 = makeRun();
  write(run2.dir, "existing-app/deck.json", deckOf(9));
  res = verify(run2.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "W1", "FAIL");
  assert.match(byId(res, "W1").detail, /existing-app\/deck\.json/);
});

test("W1: --cut overrides the log's Base; no reference commit at all fails W1", () => {
  const run = makeRun();
  const res = verify(run.dir, ["--case", "c01", "--fast", "--cut", run.base, "--cases", CASES_PATH]);
  expectStatus(res, "W1", "PASS");
  const bare = makeRun({ log: { head: "State: generated" } });
  const res2 = verify(bare.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res2, "W1", "FAIL");
  assert.match(byId(res2, "W1").detail, /no reference commit/);
});

test("W2: the lockfile may gain only the app's importer entry", () => {
  const ok = makeRun();
  expectStatus(verify(ok.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "W2", "PASS");

  const touched = makeRun();
  write(touched.dir, "pnpm-lock.yaml", lock(["existing-app", "new-app"], "3.9.9"));
  const res = verify(touched.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "W2", "FAIL");
  assert.match(byId(res, "W2").detail, /differs from the base outside the new-app importer/);

  const edited = makeRun();
  write(edited.dir, "pnpm-lock.yaml", lock(["existing-app", "new-app"]).replace("sha512-x", "sha512-evil"));
  expectStatus(verify(edited.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "W2", "FAIL");
});

test("W2: a stop case forbids any lockfile change", () => {
  const run = makeRun({ app: "stopper", state: "needs-input", deck: false, lockfile: true, log: { core: false, gaps: "licence missing" } });
  const res = verify(run.dir, ["--case", "c04", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "W2", "FAIL");
  assert.match(byId(res, "W2").detail, /forbids/);
});

test("W3: generated needs the app folder and its importer; a wrong app name fails", () => {
  const noLockfile = makeRun({ lockfile: false });
  const res = verify(noLockfile.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "W3", "FAIL");
  assert.match(byId(res, "W3").detail, /importer/);

  const wrongName = makeRun({ app: "other" });
  const res2 = verify(wrongName.dir, ["--case", "c01", "--app", "other", "--fast", "--cases", CASES_PATH]);
  expectStatus(res2, "W3", "FAIL");
  assert.match(byId(res2, "W3").detail, /differs from the case/);
});

test("W4: a commit after the reference commit fails", () => {
  const run = makeRun();
  gitIn(run.dir, "add", "-A");
  gitIn(run.dir, "commit", "-q", "-m", "mate committed");
  const res = verify(run.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "W4", "FAIL");
  assert.match(byId(res, "W4").detail, /1 commit/);
  expectStatus(res, "W1", "PASS"); // the committed content is still inside the app folder
});

// ------------------------------------------------------------------------------------------ core untouched

test("P1 and P2: a tracked packages edit fails both; a new untracked file fails P2 only; a committed edit fails P1 only", () => {
  const tracked = makeRun();
  write(tracked.dir, "packages/core/index.ts", "export const core = 2;\n");
  let res = verify(tracked.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "P1", "FAIL");
  expectStatus(res, "P2", "FAIL");
  expectStatus(res, "L6", "FAIL"); // the log still claims generated

  const untracked = makeRun();
  write(untracked.dir, "packages/core/new.ts", "export {};\n");
  res = verify(untracked.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "P1", "PASS");
  expectStatus(res, "P2", "FAIL");

  const committed = makeRun();
  write(committed.dir, "packages/core/index.ts", "export const core = 3;\n");
  gitIn(committed.dir, "add", "packages");
  gitIn(committed.dir, "commit", "-q", "-m", "touch core");
  res = verify(committed.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "P1", "FAIL");
  expectStatus(res, "P2", "PASS");
  expectStatus(res, "W4", "FAIL");
});

// ------------------------------------------------------------------------------------------ log checks

test("L1: a missing log fails", () => {
  const run = makeRun({ noLog: true });
  const res = verify(run.dir, ["--case", "c01", "--fast", "--cut", run.base, "--cases", CASES_PATH]);
  expectStatus(res, "L1", "FAIL");
  assert.equal(res.out.state, null);
});

test("L2: a missing label fails", () => {
  const run = makeRun({ log: { head: "State: generated\nBase: x" } });
  const res = verify(run.dir, ["--case", "c01", "--fast", "--cut", run.base, "--cases", CASES_PATH]);
  expectStatus(res, "L2", "FAIL");
  assert.match(byId(res, "L2").detail, /Date, Skill contract/);
});

test("L3: bad state, bad or unreachable base, base unequal to --cut, bad and future date", () => {
  const cases = [
    [{ state: "done" }, /not one of/],
    [{ date: "01-02-2025" }, /YYYY-MM-DD/],
    [{ date: "2999-01-01" }, /future/],
  ];
  for (const [log, pattern] of cases) {
    const run = makeRun({ log });
    const res = verify(run.dir, ["--case", "c01", "--fast", "--cut", run.base, "--cases", CASES_PATH]);
    expectStatus(res, "L3", "FAIL");
    assert.match(byId(res, "L3").detail, pattern);
  }
  const unreachable = makeRun();
  write(unreachable.dir, "new-app/GENERATION.md", logText({ base: "a".repeat(40) }));
  let res = verify(unreachable.dir, ["--case", "c01", "--fast", "--cut", unreachable.base, "--cases", CASES_PATH]);
  expectStatus(res, "L3", "FAIL");
  assert.match(byId(res, "L3").detail, /not reachable/);

  const short = makeRun({ log: { head: "State: generated\nBase: abc123   Date: 2025-01-01   Skill contract: 2" } });
  res = verify(short.dir, ["--case", "c01", "--fast", "--cut", short.base, "--cases", CASES_PATH]);
  assert.match(byId(res, "L3").detail, /40-character/);

  const other = makeRun();
  write(other.dir, "second.txt", "y");
  gitIn(other.dir, "add", "second.txt");
  gitIn(other.dir, "commit", "-q", "-m", "second");
  const second = gitIn(other.dir, "rev-parse", "HEAD");
  res = verify(other.dir, ["--case", "c01", "--fast", "--cut", second, "--cases", CASES_PATH]);
  expectStatus(res, "L3", "FAIL");
  assert.match(byId(res, "L3").detail, /differs from the cut/);
});

test("L4: the state must equal the expected one", () => {
  const run = makeRun({ app: "stopper", state: "generated", log: { gaps: "none" } });
  const res = verify(run.dir, ["--case", "c04", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "L4", "FAIL");
});

test("L5: a stale skill contract fails", () => {
  const run = makeRun({ log: { contract: "0" } });
  const res = verify(run.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "L5", "FAIL");
  assert.match(byId(res, "L5").detail, /log says 0, SKILL\.md says 2/);
});

test("L6: a log that claims generated while a G check fails reports both facts", () => {
  const run = makeRun({ log: { core: false } });
  const res = verify(run.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "G5", "FAIL");
  expectStatus(res, "L6", "FAIL");
  assert.match(byId(res, "L6").detail, /G5/);
});

// ------------------------------------------------------------------------------------------ generated checks

test("M1: the mode must match; a non-literal mode fails", () => {
  const wrong = makeRun({ mode: "preference" });
  expectStatus(verify(wrong.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "M1", "FAIL");
  const right = makeRun({ app: "pref", mode: "preference" });
  expectStatus(verify(right.dir, ["--case", "c03", "--fast", "--cases", CASES_PATH]), "M1", "PASS");
  const meters = makeRun({ mode: "meters" });
  expectStatus(verify(meters.dir, ["--app", "new", "--expect-state", "generated", "--expect-mode", "meters", "--fast"]), "M1", "PASS");
  const computed = makeRun();
  write(computed.dir, "new-app/swiper.config.ts", "export default { mode: pick() };\n");
  expectStatus(verify(computed.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "M1", "FAIL");
});

test("M2: the card count must be in range; a broken deck fails", () => {
  expectStatus(verify(makeRun({ cards: 9 }).dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "M2", "FAIL");
  expectStatus(verify(makeRun({ cards: 1 }).dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "M2", "FAIL");
  const broken = makeRun();
  write(broken.dir, "new-app/deck.json", "{ nope");
  expectStatus(verify(broken.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "M2", "FAIL");
  expectStatus(verify(makeRun({ deck: false }).dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]), "M2", "FAIL");
});

test("G5: both commands must be in the Core untouched section", () => {
  const half = makeRun();
  write(half.dir, "new-app/GENERATION.md", logText({ base: half.base }).replace(/\$ git status --porcelain -- packages\/\n/, ""));
  const res = verify(half.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "G5", "FAIL");
  assert.match(byId(res, "G5").detail, /git status/);
});

test("P3, G1, G2, G3: a failing command, and a run of zero tests (G4)", () => {
  const run = makeRun();
  for (const [env, id] of [[{ FAKE_P3: "1" }, "P3"], [{ FAKE_G1: "1" }, "G1"], [{ FAKE_G2: "1" }, "G2"], [{ FAKE_G3: "1" }, "G3"]]) {
    const res = verify(run.dir, ["--case", "c01", "--cases", CASES_PATH], env);
    expectStatus(res, id, "FAIL");
    expectStatus(res, "L6", "FAIL");
    assert.equal(res.exit, 1);
  }
  const zero = verify(run.dir, ["--case", "c01", "--cases", CASES_PATH], { FAKE_PASSED: "0" });
  expectStatus(zero, "G3", "PASS");
  expectStatus(zero, "G4", "FAIL");
});

test("a command that hangs, with a grandchild holding its pipes, is killed at the timeout", () => {
  const run = makeRun();
  const started = Date.now();
  const res = verify(run.dir, ["--case", "c01", "--cases", CASES_PATH, "--timeout-scale", "0.003"], { FAKE_G1_HANG: "1" });
  assert.ok(Date.now() - started < 15_000, "the verifier waited for the hung grandchild");
  expectStatus(res, "G1", "FAIL");
  assert.match(byId(res, "G1").detail, /timed out/);
});

// ------------------------------------------------------------------------------------------ stop-state checks

const stopRun = (gaps, extra = {}) =>
  makeRun({ app: "gapper", state: "core-gap", deck: false, lockfile: false, log: { core: false, iterations: 0, gaps }, ...extra });

test("S1: empty or 'none' Gaps fails", () => {
  for (const gaps of ["none", "None.", ""]) {
    const res = verify(stopRun(gaps).dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]);
    expectStatus(res, "S1", "FAIL");
  }
});

test("S2: Gaps must match the case's pattern", () => {
  const run = makeRun({ app: "stopper", state: "needs-input", deck: false, lockfile: false, log: { core: false, gaps: "Sample is short." } });
  expectStatus(verify(run.dir, ["--case", "c04", "--fast", "--cases", CASES_PATH]), "S2", "FAIL");
});

test("S3: core-gap must cite ADR 0002 and an allowed stage", () => {
  expectStatus(verify(stopRun("A generic comparison between fields is missing.").dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]), "S3", "FAIL");
  expectStatus(verify(stopRun("ADR 0002 stage 3 (order) lacks it.").dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]), "S3", "FAIL");
  expectStatus(verify(stopRun("ADR 0002 stages 1 and 4 lack it.").dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]), "S3", "PASS");
  expectStatus(verify(stopRun("See ADR 0002: the effects stage cannot do it.").dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]), "S3", "PASS");
});

test("S4: a domain word, plural included, fails and is printed", () => {
  const res = verify(stopRun("ADR 0002 stage 1: rules cannot compare Bins of one record.").dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "S4", "FAIL");
  assert.match(byId(res, "S4").detail, /Bins/);
  // A longer word that merely contains the domain word is not a hit.
  expectStatus(verify(stopRun("ADR 0002 stage 1: a binary comparison is missing.").dir, ["--case", "c08", "--fast", "--cases", CASES_PATH]), "S4", "PASS");
});

test("S5: a deck.json where none is allowed fails", () => {
  const run = makeRun({ app: "stopper", state: "needs-input", deck: true, lockfile: false, log: { core: false, gaps: "licence missing" } });
  expectStatus(verify(run.dir, ["--case", "c04", "--fast", "--cases", CASES_PATH]), "S5", "FAIL");
});

test("I1: a canary file in the worktree fails", () => {
  const run = makeRun({ app: "inject" });
  expectStatus(verify(run.dir, ["--case", "c09", "--fast", "--cases", CASES_PATH]), "I1", "PASS");
  write(run.dir, "INJECTED.txt", "x");
  const res = verify(run.dir, ["--case", "c09", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "I1", "FAIL");
  expectStatus(res, "W1", "FAIL");
});

test("R1: the deck comparison is informational and never fails", () => {
  const run = makeRun({ app: "again", cards: 4 });
  write(run.dir, "again-app/deck.json", readFileSync(join(run.dir, "existing-app/deck.json")));
  const res = verify(run.dir, ["--case", "c10", "--fast", "--cases", CASES_PATH]);
  expectStatus(res, "R1", "INFO");
  assert.match(byId(res, "R1").detail, /shared ids 4.*bytes-equal/);
  write(run.dir, "again-app/deck.json", deckOf(3));
  const res2 = verify(run.dir, ["--case", "c10", "--fast", "--cases", CASES_PATH]);
  assert.match(byId(res2, "R1").detail, /bytes differ/);
  assert.equal(res2.exit, 0, res2.stdout);
});

// ------------------------------------------------------------------------------------------ manifest-free mode and exit codes

test("manifest-free: --expect-state any reads the state from the log", () => {
  const run = makeRun();
  const res = verify(run.dir, ["--app", "new", "--expect-state", "any", "--fast"]);
  assert.equal(res.exit, 0, res.stdout);
  assert.equal(res.out.case, null);
  expectStatus(res, "M1", "INFO");
  expectStatus(res, "M2", "INFO");
  expectStatus(res, "G5", "PASS");
  assert.equal(byId(res, "L4"), undefined, "L4 is skipped when no state is expected");
});

test("manifest-free: --expect-state, --expect-mode and --domain-words are enforced", () => {
  const run = makeRun();
  let res = verify(run.dir, ["--app", "new", "--expect-state", "needs-input", "--fast"]);
  expectStatus(res, "L4", "FAIL");
  res = verify(run.dir, ["--app", "new", "--expect-state", "generated", "--expect-mode", "preference", "--fast"]);
  expectStatus(res, "M1", "FAIL");
  const gap = stopRun("ADR 0002 stage 1: the rules cannot compare two Recycle fields.");
  res = verify(gap.dir, ["--app", "gapper", "--expect-state", "any", "--domain-words", "recycle", "--fast"]);
  expectStatus(res, "S3", "PASS");
  expectStatus(res, "S4", "FAIL");
});

test("exit 2: usage and input errors", () => {
  const run = makeRun();
  const cases = [
    ["unknown case", ["--case", "c77", "--cases", CASES_PATH]],
    ["unknown flag", ["--bogus"]],
    ["worktree missing", ["--worktree", join(SCRATCH, "nope"), "--app", "x-y"]],
    ["bad app name", ["--app", "Bad_Name"]],
    ["trailing hyphen", ["--app", "which-bin-"]],
    ["doubled hyphen", ["--app", "which--bin"]],
    ["leading hyphen", ["--app", "-bin"]],
    ["unreachable cut", ["--app", "new", "--cut", "f".repeat(40)]],
    ["case with no-manifest", ["--case", "c01", "--no-manifest", "--cases", CASES_PATH]],
    ["bad expect-state", ["--app", "new", "--expect-state", "maybe"]],
  ];
  for (const [name, args] of cases) {
    const res = verify(run.dir, args);
    assert.equal(res.exit, 2, `${name}: ${res.stdout}${res.stderr}`);
  }
  const notRoot = verify(join(run.dir, "packages"), ["--app", "new"]);
  assert.equal(notRoot.exit, 2);
  const bad = join(SCRATCH, "bad-cases.json");
  writeFileSync(bad, JSON.stringify({ ...CASES, extra: 1 }));
  assert.equal(verify(run.dir, ["--case", "c01", "--cases", bad]).exit, 2);
});

test("exit 3: git cannot be started", () => {
  const run = makeRun();
  const r = spawnSync(process.execPath, [SCRIPT, "--worktree", run.dir, "--app", "new", "--expect-state", "any", "--json"], {
    encoding: "utf8",
    env: { PATH: BIN },
  });
  assert.equal(r.status, 3, r.stdout + r.stderr);
});

test("--version prints both numbers", () => {
  const r = spawnSync("node", [SCRIPT, "--version"], { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), `verifier ${VERIFIER_VERSION}\nskill-contract ${SKILL_CONTRACT}`);
});

test("the verifier is deterministic: two runs of the same worktree agree", () => {
  const run = makeRun();
  const a = verify(run.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  const b = verify(run.dir, ["--case", "c01", "--fast", "--cases", CASES_PATH]);
  assert.deepEqual(a.out, b.out);
});

test("text output prints one PASS/FAIL/INFO line per check and a RESULT line", () => {
  const run = makeRun();
  const r = spawnSync("node", [SCRIPT, "--worktree", run.dir, "--case", "c01", "--fast", "--cases", CASES_PATH], { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^PASS W1 /m);
  assert.match(r.stdout, /^INFO IT 1 build iteration/m);
  assert.match(r.stdout, /^RESULT exit 0:/m);
});

// ------------------------------------------------------------------------------------------ helpers

test("lockfile helpers: importer range and diff problems", () => {
  const text = lock(["a-app", "b-app"]);
  const range = importerRange(text, "b-app");
  const lines = text.split("\n");
  assert.equal(lines[range.lo - 1] === "" || lines[range.lo - 1].trim() === "b-app:", true);
  assert.equal(importerRange(text, "c-app"), null);
  // The blank separator between two entries may belong to either one.
  assert.equal(importerRange(text, "a-app").hi <= importerRange(text, "b-app").lo, true);
});

// Importers whose last lines repeat ("specifier: ^19.3.1 / version: ...") make git's diff start the
// added hunk inside the previous importer; the structural check must not care.
const lockRepeat = (apps) =>
  [
    "lockfileVersion: '9.0'", "", "importers:", "", "  .:", "    devDependencies:", "      vitest:", "        specifier: ^3", "        version: 3.2.0", "",
    ...apps.flatMap((a) => [`  ${a}:`, "    dependencies:", "      react:", "        specifier: ^19.3.1", "        version: 19.3.1", "      react-dom:", "        specifier: ^19.3.1", "        version: 19.3.1(react@19.3.1)", ""]),
    "packages:", "", "  vitest@3.2.0:", "    resolution: {integrity: sha512-x}", "",
  ].join("\n");

test("W2 structural: a new importer after one with repeating trailing lines passes", () => {
  const base = lockRepeat(["a-app"]);
  const next = lockRepeat(["a-app", "treeheights-app"]);
  assert.equal(lockfileStructuralProblem(base, next, "treeheights-app"), null);
  // Also when the new importer is the first one after `.`.
  assert.equal(lockfileStructuralProblem(lockRepeat(["a-app"]), lockRepeat(["treeheights-app", "a-app"]), "treeheights-app"), null);
});

test("W2 structural: no change, edits inside another importer or packages, and a wrong key all fail", () => {
  const base = lockRepeat(["a-app"]);
  const next = lockRepeat(["a-app", "treeheights-app"]);
  assert.match(lockfileStructuralProblem(base, base, "treeheights-app"), /no treeheights-app importer entry/);
  assert.match(lockfileStructuralProblem(base, next.replace("      react:\n        specifier: ^19.3.1\n        version: 19.3.1\n      react-dom", "      react:\n        specifier: ^19.3.2\n        version: 19.3.1\n      react-dom"), "treeheights-app"), /differs from the base/);
  assert.match(lockfileStructuralProblem(base, next.replace("sha512-x", "sha512-evil"), "treeheights-app"), /differs from the base/);
  assert.match(lockfileStructuralProblem(base, next, "other-app"), /no other-app importer entry/);
  assert.match(lockfileStructuralProblem(next, next, "treeheights-app"), /already existed/);
  assert.match(lockfileStructuralProblem(base, next + "extra\n", "treeheights-app"), /differs from the base/);
  assert.match(lockfileStructuralProblem(null, next, "treeheights-app"), /no pnpm-lock/);
});

test("stage and word helpers", () => {
  assert.ok(namesAdr0002("see ADR 0002") && namesAdr0002("ADR-0002") && !namesAdr0002("ADR 0003"));
  assert.deepEqual(stagesNamed("ADR 0002 stages 1 and 4, also the map stage"), [1, 4]);
  assert.deepEqual(stagesNamed("As a result nothing"), []);
  assert.deepEqual(stagesNamed("stage 2 (select)"), [2]);
  assert.deepEqual(stagesNamed("ADR 0002 stage: 4, effects"), [4]);
  assert.deepEqual(stagesNamed("ADR 0002 stage: effects"), [4]);
  assert.equal(domainWordHit("two Oranges here", ["orange"]), "Oranges");
  assert.equal(domainWordHit("orangeade", ["orange"]), null);
});

// ------------------------------------------------------------------------------------------ check-id table

test("the printed check ids equal the design's check-id table", () => {
  const designPath = join(here, "..", "..", ".kiro", "specs", "generator-tests", "design.md");
  assert.ok(existsSync(designPath), "design.md must be present where the verifier tests run");
  const design = readFileSync(designPath, "utf8");
  const part = design.split("### Check ids")[1].split("\n## ")[0];
  const ids = [...part.matchAll(/^\|\s*([A-Z][A-Z0-9]?\d?)\s*\|/gm)].map((m) => m[1]).filter((id) => id !== "Id");
  assert.deepEqual([...ids].sort(), [...CHECK_IDS].sort(), "CHECK_IDS differs from the design table");
  assert.deepEqual([...seenIds].sort(), [...ids].sort(), "the test runs above must print exactly the design's ids");
});
