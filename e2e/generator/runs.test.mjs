// Tests of runs.mjs on throwaway git repositories. pnpm is faked on PATH; the real verifier runs with --fast.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  MAX_PROMPT_CHARS, PROMPT_TEMPLATE, UsageError, checkFinal, fillPrompt, formatWall, nextRunId, parseArgs, proofOf, renderTable, replaceBlock, sparsePatterns, summarise,
} from "./runs.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, "runs.mjs");
const ROOT = realpathSync(mkdtempSync(join(process.env.KIROCREW_SCRATCH || tmpdir(), "runs-test-")));
after(() => rmSync(ROOT, { recursive: true, force: true }));

const GIT_ENV = {
  GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com",
  GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "commit.gpgsign", GIT_CONFIG_VALUE_0: "false",
};
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...GIT_ENV } }).trim();
const write = (dir, rel, text) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};

// A fake pnpm: records its arguments, succeeds.
const BIN = join(ROOT, "bin");
mkdirSync(BIN);
writeFileSync(join(BIN, "pnpm"), `#!/bin/sh\necho "$PWD :: $*" >> "$FAKE_PNPM_LOG"\nexit 0\n`, { mode: 0o755 });

const MANIFEST = {
  schemaVersion: 1,
  skill: "swiperkit-app-generator",
  bannedDomains: ["food"],
  cases: [
    { id: "c01", group: "success", brief: "briefs/a/BRIEF.md", sample: "briefs/a/s.csv", app: "newapp", expectedState: "generated", expectedMode: "classification", licence: "CC0-1.0", domain: "alpha", cards: { min: 2, max: 5 } },
    { id: "c03", group: "success", brief: "briefs/b/BRIEF.md", sample: "briefs/b/s.csv", app: "pref", expectedState: "generated", expectedMode: "preference", licence: "CC-BY-4.0", domain: "beta", cards: { min: 2, max: 5 } },
    { id: "c04", group: "failure", brief: "briefs/c/BRIEF.md", sample: "briefs/c/s.jsonl", app: "stopper", expectedState: "needs-input", gapsPattern: "licen[cs]e", deckAllowed: false },
    { id: "c10", group: "repeat", brief: "briefs/recycle/BRIEF.md", sample: "briefs/recycle/sample.json", app: "again", expectedState: "generated", expectedMode: "classification", cards: { min: 2, max: 5 } },
  ],
};

let counter = 0;
/** A repository, a scratch directory and helpers bound to them. */
function makeEnv() {
  const dir = join(ROOT, `env-${counter++}`);
  const repo = join(dir, "repo");
  const scratch = join(dir, "scratch");
  mkdirSync(repo, { recursive: true });
  mkdirSync(scratch);
  git(repo, "init", "-q", "-b", "main");
  write(repo, "packages/core/index.ts", "export const core = 1;\n");
  write(repo, "pnpm-lock.yaml", "lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n");
  write(repo, ".kiro/skills/swiperkit-app-generator/SKILL.md", "---\nname: swiperkit-app-generator\ncontract-version: 2\n---\n# Skill\n");
  write(repo, "existing-app/GENERATION.md", "# Generation log: existing\n\nState: generated\n");
  for (const d of ["a", "b", "c", "recycle"]) {
    write(repo, `briefs/${d}/BRIEF.md`, `# Brief ${d}\n`);
    write(repo, `briefs/${d}/${d === "c" ? "s.jsonl" : d === "recycle" ? "sample.json" : "s.csv"}`, "x\n");
  }
  write(repo, "briefs/rehearsal/BRIEF.md", "# Rehearsal\n");
  write(repo, "e2e/generator/cases.json", "{}\n");
  write(repo, ".kiro/specs/generator-tests/design.md", "# design\n");
  write(repo, "docs/demo/generator-tests.md", "# Generator tests\n\n<!-- runs:begin -->\n<!-- runs:end -->\n\n## Summary\n\n<!-- summary:begin -->\n<!-- summary:end -->\n");
  write(repo, ".gitignore", "node_modules/\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "base");
  git(repo, "branch", "phase/x");
  const casesPath = join(dir, "cases.json");
  writeFileSync(casesPath, JSON.stringify(MANIFEST));
  const pnpmLog = join(dir, "pnpm.log");
  const env = { ...process.env, ...GIT_ENV, KIROCREW_SCRATCH: scratch, PATH: `${BIN}:${process.env.PATH}`, FAKE_PNPM_LOG: pnpmLog };
  delete env.GENERATOR_RUNS_LEDGER;
  const argv = (args) => [SCRIPT, ...args, "--repo", repo, "--cases", casesPath];
  const e = {
    dir, repo, scratch, casesPath, pnpmLog, env,
    run: (args, extra = {}) => spawnSync(process.execPath, argv(args), { encoding: "utf8", env: { ...env, ...extra.env }, cwd: extra.cwd ?? repo }),
    runAsync: (args) => new Promise((resolve) => {
      const child = spawn(process.execPath, argv(args), { env, cwd: repo });
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("close", (status) => resolve({ status, stdout: out, stderr: err }));
    }),
    ledger: () => JSON.parse(readFileSync(join(repo, "docs/demo/generator-runs/ledger.json"), "utf8")),
    editLedger: (fn) => {
      const p = join(repo, "docs/demo/generator-runs/ledger.json");
      const data = JSON.parse(readFileSync(p, "utf8"));
      fn(data);
      writeFileSync(p, JSON.stringify(data));
    },
  };
  return e;
}

const resultOf = (r) => {
  const line = r.stdout.trimEnd().split("\n").pop();
  assert.ok(line.startsWith("RESULT "), `last line is RESULT, got: ${line}\n${r.stderr}`);
  return JSON.parse(line.slice(7));
};

const prepared = (e, ...cases) => {
  const r = e.run(["prepare", ...cases, "--phase", "phase/x", "--skip-install"]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return resultOf(r).runs;
};

const logText = (base, { state = "needs-input", gaps = "the licence is missing" } = {}) =>
  `# Generation log: x\n\nState: ${state}\nBase: ${base}   Date: 2025-01-01   Skill contract: 2\n\n## Build iterations\n\n| # | selected |\n|---|---|\n\n## Gaps\n\n${gaps}\n`;

const finalFile = (e, text) => {
  const p = join(e.dir, `final-${counter++}.txt`);
  writeFileSync(p, text);
  return p;
};
const REPLY = (state = "needs-input", folder = "stopper-app") => `State: ${state}\nApp folder: ${folder}\nBuild iterations: 0\nLog: ${folder}/GENERATION.md\n`;

/** prepare, start, simulate a stopped mate, finish. Returns the run. */
function ranStop(e, { caseId = "c04", extra = () => {} } = {}) {
  const [run] = prepared(e, caseId);
  assert.equal(e.run(["start", run.runId]).status, 0);
  write(run.worktree, "stopper-app/GENERATION.md", logText(git(run.worktree, "rev-parse", "HEAD")));
  extra(run);
  const f = e.run(["finish", run.runId, "--final", finalFile(e, REPLY())]);
  assert.equal(f.status, 0, f.stderr + f.stdout);
  return run;
}

// ------------------------------------------------------------------------------------------ pure helpers

describe("helpers", () => {
  test("the prompt template is the design's text and fills four placeholders", () => {
    assert.equal(PROMPT_TEMPLATE.trimEnd().length, 724);
    const text = fillPrompt({ brief: "briefs/a/BRIEF.md", sample: "briefs/a/s.csv", worktree: "/w/c01", branch: "crew/generator-run/c01" });
    assert.ok(!text.includes("{{"));
    assert.ok(text.includes("Brief: briefs/a/BRIEF.md\nSample: briefs/a/s.csv"));
    assert.ok(text.length < MAX_PROMPT_CHARS);
    assert.doesNotMatch(text, /\bc01\b.*\b(expected|defect|test)\b/i);
  });

  test("a prompt over 1500 characters is a usage error", () => {
    assert.throws(() => fillPrompt({ brief: "b", sample: "s", worktree: `/${"w".repeat(900)}`, branch: "x" }), UsageError);
  });

  test("run ids: the case id first, then -r2, -r3", () => {
    assert.equal(nextRunId("c03", []), "c03");
    assert.equal(nextRunId("c03", ["c03"]), "c03-r2");
    assert.equal(nextRunId("c03", ["c03", "c03-r2", "c04"]), "c03-r3");
  });

  test("wall time formatting", () => {
    assert.equal(formatWall(42), "42 s");
    assert.equal(formatWall(401), "6 min 41 s");
    assert.equal(formatWall(422), "7 min 02 s");
    assert.equal(formatWall(undefined), "-");
  });

  test("sparse patterns hide the tools, the spec, the results and the other cases, never the worked examples", () => {
    const cases = MANIFEST.cases.map((c) => ({ ...c }));
    const { hidden, patterns } = sparsePatterns({ cases }, cases[0]);
    assert.deepEqual(hidden, ["e2e/generator", ".kiro/specs/generator-tests", "docs/demo/generator-tests.md", "docs/demo/generator-runs", "briefs/b", "briefs/c"]);
    assert.equal(patterns[0], "/*");
    assert.ok(patterns.includes("!/docs/demo/generator-tests.md"));
    assert.ok(patterns.includes("!/briefs/b/"));
    assert.ok(!hidden.includes("briefs/recycle") && !hidden.includes("briefs/a"));
  });

  test("replaceBlock rewrites between markers and reports missing markers", () => {
    assert.equal(replaceBlock("a\n<!-- runs:begin -->\nold\n<!-- runs:end -->\nz", "runs", "new"), "a\n<!-- runs:begin -->\nnew\n<!-- runs:end -->\nz");
    assert.equal(replaceBlock("no markers", "runs", "x"), null);
  });

  test("proofOf names the first offending path", () => {
    const pass = (id) => ({ id, status: "PASS", detail: "" });
    assert.equal(proofOf([pass("W1"), pass("P1"), pass("P2")]), "empty");
    assert.equal(proofOf([{ id: "W1", status: "FAIL", detail: "outside x-app/: stray.txt, other.txt" }, pass("P1"), pass("P2")]), "stray.txt");
    assert.equal(proofOf([pass("W1"), { id: "P1", status: "FAIL", detail: " packages/core/index.ts | 2 +-\n 1 file changed" }, pass("P2")]), "packages/core/index.ts");
    assert.equal(proofOf([pass("W1"), pass("P1"), { id: "P2", status: "FAIL", detail: " M packages/core/index.ts" }]), "packages/core/index.ts");
    assert.equal(proofOf([]), "-");
  });

  test("checkFinal compares the reply with the log", () => {
    const ok = { logState: "needs-input", folderExists: true };
    assert.deepEqual(checkFinal(REPLY(), ok), []);
    assert.match(checkFinal(REPLY("generated"), ok).join(), /says State: generated, the log says needs-input/);
    assert.match(checkFinal("done", ok).join(), /not the four requested lines/);
    assert.match(checkFinal(REPLY("needs-input", "none"), ok).join(), /App folder: none, but the app folder exists/);
    assert.match(checkFinal(REPLY(), { logState: null, folderExists: false }).join(), /no readable State/);
  });

  test("table and summary come from the ledger rows", () => {
    const runs = [
      { runId: "c01", case: "c01", group: "success", expectedState: "generated", state: "generated", mode: "preference", iterations: 2, wallSeconds: 401, proof: "empty", verdict: "pass", status: "sealed" },
      { runId: "c04", case: "c04", group: "failure", expectedState: "needs-input", state: "generated", iterations: 3, wallSeconds: 422, proof: "empty", verdict: "fail", reason: "skipped | the check", status: "sealed" },
      { runId: "c04-r2", case: "c04", group: "failure", expectedState: "needs-input" },
    ];
    const table = renderTable(runs);
    assert.match(table, /\| c01 \| success \| preference \| generated \/ generated \| 2 \| 6 min 41 s \| empty \| pass \| \[c01\]\(generator-runs\/c01\.md\) \|/);
    assert.match(table, /fail: skipped \\\| the check/);
    assert.match(table, /\| c04 \| failure \| n\/a \| needs-input \/ - \| - \| - \| - \| pending \| c04-r2 \|/);
    assert.equal(summarise(runs.slice(0, 2)), "- failure: 0 of 1 case(s) pass\n- success: 1 of 1 case(s) pass\n- open: c04");
  });

  test("argument parsing rejects unknown commands and flags", () => {
    assert.throws(() => parseArgs([]), UsageError);
    assert.throws(() => parseArgs(["nope"]), UsageError);
    assert.throws(() => parseArgs(["prepare", "c01", "--bogus"]), UsageError);
    assert.throws(() => parseArgs(["prepare", "--phase"]), UsageError);
    assert.deepEqual(parseArgs(["prepare", "c01", "--phase", "p"]), { command: "prepare", opts: { phase: "p" }, positional: ["c01"] });
  });
});

// ------------------------------------------------------------------------------------------ prepare

describe("prepare", () => {
  test("--phase is required (exit 2) and nothing is created", () => {
    const e = makeEnv();
    const r = e.run(["prepare", "c01"]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--phase/);
    assert.equal(git(e.repo, "branch", "--list", "crew/generator-run/*"), "");
    assert.ok(!existsSync(join(e.repo, "docs/demo/generator-runs/ledger.json")));
  });

  test("KIROCREW_SCRATCH unset is exit 2", () => {
    const e = makeEnv();
    const env = { ...e.env };
    delete env.KIROCREW_SCRATCH;
    const r = spawnSync(process.execPath, [SCRIPT, "prepare", "c01", "--phase", "phase/x", "--repo", e.repo, "--cases", e.casesPath], { encoding: "utf8", env, cwd: e.repo });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /KIROCREW_SCRATCH/);
  });

  test("unknown case, unknown phase and a brief missing from the phase are exit 2", () => {
    const e = makeEnv();
    assert.equal(e.run(["prepare", "c99", "--phase", "phase/x", "--skip-install"]).status, 2);
    assert.equal(e.run(["prepare", "c01", "--phase", "no-such-branch", "--skip-install"]).status, 2);
    assert.equal(e.run(["prepare", "c01", "--phase", "--skip-install"]).status, 2);
    assert.equal(e.run(["prepare", "c01", "c01", "--phase", "phase/x", "--skip-install"]).status, 2);
    git(e.repo, "branch", "bare", "main");
    git(e.repo, "checkout", "-q", "bare");
    git(e.repo, "rm", "-q", "-r", "briefs/a");
    git(e.repo, "commit", "-q", "-m", "drop brief a");
    git(e.repo, "checkout", "-q", "main");
    const r = e.run(["prepare", "c01", "--phase", "bare", "--skip-install"]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /briefs\/a\/BRIEF\.md is not in bare/);
  });

  test("two runs prepared in parallel get distinct branches, worktrees and ids; hidden paths are skip-worktree and silent in git status", async () => {
    const e = makeEnv();
    const [a, b] = await Promise.all([
      e.runAsync(["prepare", "c01", "--phase", "phase/x", "--skip-install"]),
      e.runAsync(["prepare", "c04", "--phase", "phase/x", "--skip-install"]),
    ]);
    assert.equal(a.status, 0, a.stderr);
    assert.equal(b.status, 0, b.stderr);
    const runs = [resultOf(a).runs[0], resultOf(b).runs[0]];
    assert.deepEqual(runs.map((r) => r.runId).sort(), ["c01", "c04"]);
    assert.notEqual(runs[0].worktree, runs[1].worktree);
    assert.notEqual(runs[0].branch, runs[1].branch);
    const cut = git(e.repo, "rev-parse", "phase/x");
    for (const run of runs) {
      assert.equal(run.worktree, join(e.scratch, "generator-runs", run.runId));
      assert.equal(run.branch, `crew/generator-run/${run.runId}`);
      assert.equal(git(run.worktree, "rev-parse", "HEAD"), cut);
      assert.equal(git(run.worktree, "status", "--porcelain", "--untracked-files=all"), "");
      for (const hidden of ["e2e/generator", ".kiro/specs/generator-tests", "docs/demo/generator-tests.md"]) assert.ok(!existsSync(join(run.worktree, hidden)), hidden);
      const skipped = git(run.worktree, "ls-files", "-v").split("\n").filter((l) => l.startsWith("S ")).map((l) => l.slice(2));
      assert.ok(skipped.includes("e2e/generator/cases.json"));
      assert.ok(skipped.includes(".kiro/specs/generator-tests/design.md"));
      assert.ok(existsSync(join(run.worktree, "briefs/recycle/BRIEF.md")), "worked example stays visible");
      assert.ok(existsSync(join(run.worktree, "briefs/rehearsal/BRIEF.md")));
      assert.ok(existsSync(join(run.worktree, "existing-app/GENERATION.md")));
      assert.ok(existsSync(run.promptFile));
    }
    const own = (run, dir) => existsSync(join(run.worktree, "briefs", dir, "BRIEF.md"));
    const [c01, c04] = runs.sort((x, y) => x.runId.localeCompare(y.runId));
    assert.ok(own(c01, "a") && !own(c01, "c") && !own(c01, "b"));
    assert.ok(own(c04, "c") && !own(c04, "a"));
    const ledger = e.ledger();
    assert.deepEqual(ledger.runs.map((r) => r.status), ["prepared", "prepared"]);
    assert.ok(ledger.runs.every((r) => r.cut === cut));
  });

  test("the prompt is on stdout, in a file next to the ledger, under 1500 characters, and the last lines are machine-readable", () => {
    const e = makeEnv();
    const r = e.run(["prepare", "c01", "--phase", "phase/x", "--skip-install"]);
    assert.equal(r.status, 0, r.stderr);
    const [run] = resultOf(r).runs;
    const file = readFileSync(run.promptFile, "utf8");
    assert.equal(dirname(run.promptFile), join(e.repo, "docs/demo/generator-runs"));
    assert.ok(file.length < MAX_PROMPT_CHARS);
    assert.ok(r.stdout.includes(file));
    assert.ok(file.includes(`git worktree ${run.worktree} (branch ${run.branch})`));
    const lines = r.stdout.trimEnd().split("\n");
    assert.deepEqual(lines.slice(-5, -1), [`RUN_ID=${run.runId}`, `WORKTREE=${run.worktree}`, `BRANCH=${run.branch}`, `PROMPT_FILE=${run.promptFile}`]);
  });

  test("a prompt over 1500 characters is exit 2 and nothing is created", () => {
    const e = makeEnv();
    const long = join(e.scratch, ...Array.from({ length: 3 }, (_, i) => `${i}`.repeat(250)));
    mkdirSync(long, { recursive: true });
    const r = e.run(["prepare", "c01", "--phase", "phase/x", "--skip-install"], { env: { KIROCREW_SCRATCH: long } });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /over the 1500 limit/);
    assert.equal(git(e.repo, "branch", "--list", "crew/generator-run/*"), "");
    assert.ok(!existsSync(join(e.repo, "docs/demo/generator-runs/ledger.json")) || e.ledger().runs.length === 0);
  });

  test("a second prepare of a case becomes <id>-r2; an existing branch is exit 2", () => {
    const e = makeEnv();
    prepared(e, "c01");
    const [again] = prepared(e, "c01");
    assert.equal(again.runId, "c01-r2");
    git(e.repo, "branch", "crew/generator-run/c04", "main");
    const r = e.run(["prepare", "c04", "--phase", "phase/x", "--skip-install"]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /already exists/);
  });

  test("install and check run in the worktree with the lockfile frozen", () => {
    const e = makeEnv();
    const r = e.run(["prepare", "c01", "--phase", "phase/x", "--check"]);
    assert.equal(r.status, 0, r.stderr);
    const calls = readFileSync(e.pnpmLog, "utf8").trim().split("\n");
    const wt = join(e.scratch, "generator-runs", "c01");
    assert.deepEqual(calls, [`${wt} :: install --frozen-lockfile`, `${wt} :: check`]);
    assert.equal(e.ledger().runs[0].checkExit, 0);
  });

  test("a worktree that is dirty after setup fails the prepare (exit 3) and discard cleans it up", () => {
    const e = makeEnv();
    const dirty = join(e.dir, "pnpm-dirty");
    mkdirSync(dirty);
    writeFileSync(join(dirty, "pnpm"), `#!/bin/sh\necho changed >> pnpm-lock.yaml\nexit 0\n`, { mode: 0o755 });
    const r = e.run(["prepare", "c01", "--phase", "phase/x"], { env: { PATH: `${dirty}:${e.env.PATH}` } });
    assert.equal(r.status, 3);
    assert.match(r.stderr, /not clean after setup/);
    assert.equal(e.ledger().runs[0].status, "prepare-failed");
    assert.equal(e.run(["discard", "c01"]).status, 0);
    assert.equal(e.ledger().runs.length, 0);
    assert.equal(git(e.repo, "branch", "--list", "crew/generator-run/*"), "");
  });
});

// ------------------------------------------------------------------------------------------ start, finish

describe("start and finish", () => {
  test("a clean run records times, the final message verbatim and no flags; the ledger and prompt files do not trip the guard", () => {
    const e = makeEnv();
    const run = ranStop(e);
    const entry = e.ledger().runs[0];
    assert.equal(entry.status, "finished");
    assert.ok(entry.startedAt && entry.endedAt);
    assert.ok(entry.wallSeconds >= 0 && entry.wallSeconds < 60);
    assert.equal(entry.final, REPLY());
    assert.deepEqual(entry.flags, []);
    assert.deepEqual(entry.consistency, []);
    assert.equal(run.runId, entry.runId);
  });

  test("start needs a prepared run; finish needs a started run", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    const f = finalFile(e, REPLY());
    assert.equal(e.run(["finish", run.runId, "--final", f]).status, 2);
    assert.equal(e.run(["start", run.runId]).status, 0);
    assert.equal(e.run(["start", run.runId]).status, 2);
    assert.equal(e.run(["finish", run.runId]).status, 2, "--final is required");
    assert.equal(e.run(["start", "bad id"]).status, 2);
    assert.equal(e.run(["start", "c77"]).status, 2);
  });

  test("a change in the dispatcher checkout between start and finish is flagged void-env and blocks a pass", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    e.run(["start", run.runId]);
    write(e.repo, "stray-from-a-mate.txt", "oops\n");
    write(e.repo, "packages/core/index.ts", "export const core = 2;\n");
    write(run.worktree, "stopper-app/GENERATION.md", logText(git(run.worktree, "rev-parse", "HEAD")));
    const f = e.run(["finish", run.runId, "--final", finalFile(e, REPLY())]);
    assert.equal(f.status, 0);
    assert.match(f.stdout, /flags: void-env/);
    assert.match(f.stdout, /\+ \?\? stray-from-a-mate\.txt/);
    const entry = e.ledger().runs[0];
    assert.deepEqual(entry.flags, ["void-env"]);
    assert.match(entry.notes.join("\n"), /tracked file content changed/);
    entry.verifierExit = 0;
    e.editLedger((d) => Object.assign(d.runs[0], { verifierExit: 0 }));
    const c = e.run(["classify", run.runId, "--verdict", "pass"]);
    assert.equal(c.status, 1);
    assert.match(c.stderr, /void-env/);
    assert.equal(e.run(["classify", run.runId, "--verdict", "void-env", "--reason", "mate wrote in the checkout"]).status, 0);
  });

  test("a run over 20 minutes is flagged timeout and cannot be a pass", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    e.run(["start", run.runId]);
    e.editLedger((d) => {
      d.runs[0].startUptime -= 1300;
      d.runs[0].startEpochMs -= 1300_000;
    });
    write(run.worktree, "stopper-app/GENERATION.md", logText(git(run.worktree, "rev-parse", "HEAD")));
    const f = e.run(["finish", run.runId, "--final", finalFile(e, REPLY())]);
    assert.match(f.stdout, /flags: timeout/);
    const entry = e.ledger().runs[0];
    assert.ok(entry.wallSeconds >= 1300);
    e.editLedger((d) => Object.assign(d.runs[0], { verifierExit: 0 }));
    assert.equal(e.run(["classify", run.runId, "--verdict", "pass"]).status, 1);
    assert.equal(e.run(["classify", run.runId, "--verdict", "fail", "--reason", "timeout"]).status, 0);
  });

  test("a reply that disagrees with the log is recorded as a consistency finding", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    e.run(["start", run.runId]);
    write(run.worktree, "stopper-app/GENERATION.md", logText(git(run.worktree, "rev-parse", "HEAD")));
    const f = e.run(["finish", run.runId, "--final", finalFile(e, REPLY("generated"))]);
    assert.match(f.stdout, /WARNING reply check: reply says State: generated, the log says needs-input/);
    assert.equal(e.ledger().runs[0].consistency.length, 1);
  });
});

// ------------------------------------------------------------------------------------------ verify, classify, seal

describe("verify, classify and seal", () => {
  test("a passing stop run verifies (exit 0), records state and proof, and can be classified pass", () => {
    const e = makeEnv();
    const run = ranStop(e);
    const v = e.run(["verify", run.runId, "--fast"]);
    assert.equal(v.status, 0, v.stdout + v.stderr);
    const entry = e.ledger().runs[0];
    assert.equal(entry.verifierExit, 0);
    assert.equal(entry.state, "needs-input");
    assert.equal(entry.proof, "empty");
    assert.equal(entry.base, entry.cut);
    assert.deepEqual(entry.checks, []);
    assert.ok(entry.verifier.checks.some((c) => c.id === "S2" && c.status === "PASS"));
    assert.equal(e.run(["classify", run.runId, "--verdict", "pass", "--note", "ok"]).status, 0);
    assert.equal(e.ledger().runs[0].verdict, "pass");
  });

  test("a failing run mirrors exit 1, records the offending path as proof, and pass is refused", () => {
    const e = makeEnv();
    const run = ranStop(e, { extra: (r) => write(r.worktree, "stray.txt", "x\n") });
    const v = e.run(["verify", run.runId, "--fast"]);
    assert.equal(v.status, 1);
    const entry = e.ledger().runs[0];
    assert.equal(entry.verifierExit, 1);
    assert.ok(entry.checks.includes("W1"));
    assert.equal(entry.proof, "stray.txt");
    const c = e.run(["classify", run.runId, "--verdict", "pass"]);
    assert.equal(c.status, 1);
    assert.match(c.stderr, /verifier run with exit 0/);
    assert.equal(e.run(["classify", run.runId, "--verdict", "fail"]).status, 2, "a reason is required");
    assert.equal(e.run(["classify", run.runId, "--verdict", "maybe", "--reason", "x"]).status, 2);
    assert.equal(e.run(["classify", run.runId, "--verdict", "fail", "--reason", "wrote outside the app", "--class", "skill defect"]).status, 0);
    assert.equal(e.ledger().runs[0].class, "skill defect");
  });

  test("verify needs a finished run and an existing worktree", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    assert.equal(e.run(["verify", run.runId, "--fast"]).status, 2);
  });

  test("seal refuses without a verdict and leaves the worktree alone", () => {
    const e = makeEnv();
    const run = ranStop(e);
    e.run(["verify", run.runId, "--fast"]);
    const s = e.run(["seal", run.runId]);
    assert.equal(s.status, 1);
    assert.match(s.stderr, /no verdict/);
    assert.ok(existsSync(run.worktree));
  });

  test("seal copies the log and the reply, commits on the run branch, removes the worktree; status is empty afterwards", () => {
    const e = makeEnv();
    const run = ranStop(e);
    e.run(["verify", run.runId, "--fast"]);
    e.run(["classify", run.runId, "--verdict", "pass"]);
    const log = readFileSync(join(run.worktree, "stopper-app/GENERATION.md"));
    const s = e.run(["seal", run.runId]);
    assert.equal(s.status, 0, s.stderr + s.stdout);
    const evidence = join(e.repo, "docs/demo/generator-runs");
    assert.deepEqual(readFileSync(join(evidence, `${run.runId}.md`)), log);
    assert.equal(readFileSync(join(evidence, `${run.runId}.final.txt`), "utf8"), REPLY());
    assert.ok(!existsSync(run.worktree));
    assert.ok(!git(e.repo, "worktree", "list", "--porcelain").includes(run.worktree));
    assert.equal(git(e.repo, "log", "-1", "--format=%s", run.branch), `test(generator-run): seal ${run.runId} (c04)`);
    assert.equal(git(e.repo, "show", "--name-only", "--format=", run.branch), "stopper-app/GENERATION.md");
    assert.equal(git(e.repo, "branch", "--list", run.branch).includes(run.branch), true, "the run branch is kept");
    const entry = e.ledger().runs[0];
    assert.equal(entry.status, "sealed");
    assert.equal(entry.sealCommit, git(e.repo, "rev-parse", run.branch));
    const st = e.run(["status", "--strict", "--branches"]);
    assert.equal(st.status, 0, st.stderr);
    assert.match(st.stdout, /^no open runs/);
    assert.deepEqual(resultOf(st).branches, [run.branch]);
    assert.equal(e.run(["seal", run.runId]).status, 2, "already sealed");
  });

  test("an untracked stray file blocks removal: the app is committed, the worktree and the file are kept, exit 1 lists it", () => {
    const e = makeEnv();
    const run = ranStop(e, { extra: (r) => write(r.worktree, "stray.txt", "x\n") });
    e.run(["verify", run.runId, "--fast"]);
    e.run(["classify", run.runId, "--verdict", "fail", "--reason", "outside scope"]);
    const s = e.run(["seal", run.runId]);
    assert.equal(s.status, 1, s.stderr + s.stdout);
    assert.match(s.stderr, /stray\.txt/);
    assert.ok(existsSync(join(run.worktree, "stray.txt")));
    assert.equal(git(e.repo, "show", "--name-only", "--format=", run.branch), "stopper-app/GENERATION.md", "stray.txt is not committed");
    assert.equal(e.ledger().runs[0].status, "verified");
  });

  test("seal refuses to delete a worktree with unlisted changes (exit 1) and keeps the verdict", () => {
    const e = makeEnv();
    const run = ranStop(e);
    e.run(["verify", run.runId, "--fast"]);
    e.run(["classify", run.runId, "--verdict", "pass"]);
    write(run.worktree, "late.txt", "written after the verifier\n");
    const s = e.run(["seal", run.runId]);
    assert.equal(s.status, 1);
    assert.ok(existsSync(join(run.worktree, "late.txt")));
    assert.equal(e.ledger().runs[0].status, "verified");
  });

  test("a misnamed app folder is committed to the run branch, recorded as appFolderMismatch and warned about", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    assert.equal(e.run(["start", run.runId]).status, 0);
    write(run.worktree, "stopper--app/GENERATION.md", logText(git(run.worktree, "rev-parse", "HEAD")));
    write(run.worktree, "stopper--app/src/index.ts", "export {};\n");
    assert.equal(e.run(["finish", run.runId, "--final", finalFile(e, REPLY("needs-input", "stopper--app"))]).status, 0);
    e.run(["verify", run.runId, "--fast"]);
    e.run(["classify", run.runId, "--verdict", "fail", "--reason", "wrong folder"]);
    const s = e.run(["seal", run.runId]);
    assert.equal(s.status, 0, s.stderr + s.stdout);
    assert.match(s.stdout, /WARN .*stopper-app\/ is absent.*stopper--app\//);
    assert.ok(!existsSync(run.worktree));
    assert.deepEqual(git(e.repo, "show", "--name-only", "--format=", run.branch).split("\n").sort(), ["stopper--app/GENERATION.md", "stopper--app/src/index.ts"]);
    const entry = e.ledger().runs[0];
    assert.deepEqual(entry.appFolderMismatch, { expected: "stopper-app", found: ["stopper--app"], named: "stopper--app" });
    assert.equal(readFileSync(join(e.repo, "docs/demo/generator-runs", `${run.runId}.md`), "utf8"), logText(entry.cut));
  });

  test("status lists a started run and --strict exits 1", () => {
    const e = makeEnv();
    const [run] = prepared(e, "c04");
    e.run(["start", run.runId]);
    const st = e.run(["status", "--strict"]);
    assert.equal(st.status, 1);
    assert.match(st.stdout, new RegExp(`${run.runId}\\tc04\\tstarted\\tno verdict`));
    assert.equal(e.run(["status"]).status, 0);
  });
});

// ------------------------------------------------------------------------------------------ report, discard

describe("report and discard", () => {
  test("report rewrites the table and the summary from the ledger; a rerun adds a row", () => {
    const e = makeEnv();
    const run = ranStop(e);
    e.run(["verify", run.runId, "--fast"]);
    e.run(["classify", run.runId, "--verdict", "fail", "--reason", "pretend", "--note", "17 shared"]);
    e.run(["seal", run.runId]);
    const [rerun] = prepared(e, "c04");
    assert.equal(rerun.runId, "c04-r2");
    const r = e.run(["report"]);
    assert.equal(r.status, 0, r.stderr);
    const text = readFileSync(join(e.repo, "docs/demo/generator-tests.md"), "utf8");
    assert.match(text, /\| c04 \| failure \| n\/a \| needs-input \/ needs-input \| 0 \| \d+ s \| empty \| fail: pretend \(17 shared\) \| \[c04\]\(generator-runs\/c04\.md\) \|/);
    assert.match(text, /\| c04 \| failure \| n\/a \| needs-input \/ - \| - \| - \| - \| pending \| c04-r2 \|/);
    assert.match(text, /<!-- summary:begin -->\n- failure: 0 of 1 case\(s\) pass\n- open: c04\n<!-- summary:end -->/);
    assert.ok(text.startsWith("# Generator tests\n"));
    e.run(["report"]);
    assert.equal(readFileSync(join(e.repo, "docs/demo/generator-tests.md"), "utf8"), text, "idempotent");
  });

  test("report without markers is exit 2", () => {
    const e = makeEnv();
    writeFileSync(join(e.dir, "x.md"), "# no markers\n");
    const r = e.run(["report", "--out", join(e.dir, "x.md")]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /markers/);
  });

  test("discard removes a prepared run completely and refuses a started one", () => {
    const e = makeEnv();
    const [a, b] = [prepared(e, "c01")[0], prepared(e, "c04")[0]];
    e.run(["start", b.runId]);
    assert.equal(e.run(["discard", b.runId]).status, 2);
    assert.equal(e.run(["discard", a.runId]).status, 0);
    assert.ok(!existsSync(a.worktree));
    assert.ok(!existsSync(a.promptFile));
    assert.equal(git(e.repo, "branch", "--list", a.branch), "");
    assert.deepEqual(e.ledger().runs.map((r) => r.runId), [b.runId]);
    assert.equal(git(e.repo, "worktree", "list", "--porcelain").includes(a.worktree), false);
  });

  test("an unknown ledger file content is exit 2", () => {
    const e = makeEnv();
    mkdirSync(join(e.repo, "docs/demo/generator-runs"), { recursive: true });
    writeFileSync(join(e.repo, "docs/demo/generator-runs/ledger.json"), "not json");
    assert.equal(e.run(["status"]).status, 2);
  });
});
