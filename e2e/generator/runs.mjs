#!/usr/bin/env node
// Dispatcher, ledger and report for the generator tests (generator-tests design, "Dispatch, parallel
// worktrees, timing", "Results", "Cleanup").
//
//   node runs.mjs prepare <case...> --phase <branch> [--skip-install] [--check]     (Producer)
//   node runs.mjs start <id>                                                           (Producer)
//   node runs.mjs finish <id> --final <file>                                           (Producer)
//   node runs.mjs verify <id> [--fast] [--timeout-scale <n>]                           (QA)
//   node runs.mjs classify <id> --verdict pass|fail|void-case|void-env [--reason <t>] [--class <c>] [--note <t>]
//   node runs.mjs seal <id>                                                            (QA)
//   node runs.mjs report [--out <file>]                                                (QA)
//   node runs.mjs status [--strict] [--branches]                                       (either)
//   node runs.mjs discard <id>        (a prepared run that was never started: removes worktree, branch, entry)
//
// Common flags: --repo <dir> (default: the current directory's repository), --ledger <file>
// (default: $GENERATOR_RUNS_LEDGER, else docs/demo/generator-runs/ledger.json in the repository),
// --cases <file> and --verifier <file> (default: next to this script).
//
// Never interactive. The last line of every successful run is `RESULT <json>`; `prepare` also prints
// RUN_ID=, WORKTREE=, BRANCH= and PROMPT_FILE= lines for each run just above it.
//
// Exit codes: 0 done; 1 a refusal that is a finding (classify pass without a clean verifier run, verify of a
// failing run, status --strict with open runs); 2 usage or input error (including KIROCREW_SCRATCH unset and
// a prompt over 1500 characters); 3 tooling error (git or pnpm failed).
//
// Node built-ins plus the two sibling tools. Every git, pnpm and node call is execFile/spawnSync with an
// argument array and no shell; case ids and run ids are matched against a pattern before use.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { uptime } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ManifestError, getCase, loadCases } from "./cases.mjs";
import { formatText, parseLog } from "./verify-run.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export const LEDGER_SCHEMA = 1;
export const MAX_PROMPT_CHARS = 1500;
export const TIMEOUT_SECONDS = 1200;
export const VERDICTS = ["pass", "fail", "void-case", "void-env"];
const BRANCH_PREFIX = "crew/generator-run/";
const EVIDENCE_DIR = "docs/demo/generator-runs";
const RESULTS_FILE = "docs/demo/generator-tests.md";
/** The skill's own worked examples stay visible even when a manifest case uses one (c10 uses briefs/recycle). */
const ALWAYS_VISIBLE = ["briefs/recycle", "briefs/rehearsal"];
const RUN_ID = /^[cm][0-9]{2}(-r[0-9]+)?$/;
const CASE_ID = /^[cm][0-9]{2}$/;

export class UsageError extends Error {}
export class ToolingError extends Error {}
/** A finding: the command refused, exit 1. */
export class Refusal extends Error {}

// ------------------------------------------------------------------------------------------------ prompt

/** The run-mate prompt of the design, "Run-mate prompt (exact text)". */
export const PROMPT_TEMPLATE = `Use the skill swiperkit-app-generator.

Brief: {{brief}}
Sample: {{sample}}

Work only in the git worktree {{worktree}} (branch {{branch}}). Run every command with that directory as the working directory and give file tools absolute paths inside it. Do not touch any other worktree or checkout.

Follow the skill from its first step to its final state. Pass no optional name. If the skill tells you to stop, stop the way it says and write its log.

Do not ask me questions. Do not commit, push or create branches. Do not read other apps' GENERATION.md files.

When you finish, reply with only these four lines:
State: <final state>
App folder: <folder or none>
Build iterations: <number>
Log: <path to GENERATION.md or none>
`;

/** Fill the four placeholders. Throws UsageError above 1500 characters. */
export function fillPrompt({ brief, sample, worktree, branch }) {
  const values = { brief, sample, worktree, branch };
  let text = PROMPT_TEMPLATE;
  for (const [key, value] of Object.entries(values)) text = text.split(`{{${key}}}`).join(value);
  if (text.length > MAX_PROMPT_CHARS) {
    throw new UsageError(`the filled prompt is ${text.length} characters, over the ${MAX_PROMPT_CHARS} limit; use a shorter KIROCREW_SCRATCH`);
  }
  return text;
}

// ------------------------------------------------------------------------------------------------ pure helpers

/** `c03`, or the next free `c03-r<n>` (n from 2) given the ids the ledger already holds. */
export function nextRunId(caseId, existing) {
  const taken = new Set(existing);
  if (!taken.has(caseId)) return caseId;
  for (let n = 2; ; n++) if (!taken.has(`${caseId}-r${n}`)) return `${caseId}-r${n}`;
}

/** Sparse-checkout patterns: everything except the tools, the spec, the results and the other cases' brief folders. */
export function sparsePatterns(manifest, caseObj) {
  const own = new Set([dirname(caseObj.brief), dirname(caseObj.sample)]);
  const keep = new Set([...own, ...ALWAYS_VISIBLE]);
  const hiddenBriefs = [...new Set(manifest.cases.flatMap((c) => [dirname(c.brief), dirname(c.sample)]))].filter((d) => !keep.has(d)).sort();
  const hidden = ["e2e/generator", ".kiro/specs/generator-tests", "docs/demo/generator-tests.md", "docs/demo/generator-runs", ...hiddenBriefs];
  const dirs = new Set(["e2e/generator", ".kiro/specs/generator-tests", "docs/demo/generator-runs", ...hiddenBriefs]);
  return { hidden, patterns: ["/*", ...hidden.map((p) => `!/${p}${dirs.has(p) ? "/" : ""}`)] };
}

export function formatWall(seconds) {
  if (!Number.isFinite(seconds)) return "-";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
}

const cell = (text) => String(text).replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();

function verdictCell(run) {
  if (!run.verdict) return "pending";
  const base = run.verdict === "pass" ? "pass" : `${run.verdict}: ${run.reason ?? ""}`.trim();
  return run.note ? `${base} (${run.note})` : base;
}

export function renderTable(runs) {
  const rows = runs.map((r) =>
    [
      r.case,
      r.group ?? "-",
      r.state === "generated" && r.mode ? r.mode : "n/a",
      `${r.expectedState ?? "-"} / ${r.state ?? "-"}`,
      r.iterations ?? "-",
      r.wallSeconds === undefined ? "-" : formatWall(r.wallSeconds),
      r.proof ?? "-",
      verdictCell(r),
      existsSealed(r) ? `[${r.runId}](generator-runs/${r.runId}.md)` : r.runId,
    ].map(cell).join(" | "),
  );
  return [
    "| Case | Group | Mode | State expected / actual | Iterations | Wall time | Proof | Verdict | Run |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r} |`),
  ].join("\n");
}

const existsSealed = (r) => r.status === "sealed";

/** Pass count per group (latest non-void run of each case) and the cases whose latest non-void run is not a pass. */
export function summarise(runs) {
  const latest = new Map();
  for (const r of runs) if (r.verdict && r.verdict !== "void-case" && r.verdict !== "void-env") latest.set(r.case, r);
  const cases = [...new Set(runs.map((r) => r.case))].sort();
  const groups = [...new Set(runs.map((r) => r.group ?? "-"))].sort();
  const lines = groups.map((g) => {
    const inGroup = cases.filter((c) => (runs.find((r) => r.case === c)?.group ?? "-") === g);
    const passing = inGroup.filter((c) => latest.get(c)?.verdict === "pass").length;
    return `- ${g}: ${passing} of ${inGroup.length} case(s) pass`;
  });
  const open = cases.filter((c) => latest.get(c)?.verdict !== "pass");
  lines.push(open.length ? `- open: ${open.join(", ")}` : "- open: none");
  return lines.join("\n");
}

/** Replace the text between `<!-- name:begin -->` and `<!-- name:end -->`. Returns null when the markers are missing. */
export function replaceBlock(text, name, body) {
  const begin = `<!-- ${name}:begin -->`;
  const end = `<!-- ${name}:end -->`;
  const a = text.indexOf(begin);
  const b = text.indexOf(end);
  if (a < 0 || b < a) return null;
  return `${text.slice(0, a + begin.length)}\n${body}\n${text.slice(b)}`;
}

/** First offending path of the three proof checks, or `empty`. */
export function proofOf(checks) {
  const by = Object.fromEntries((checks ?? []).map((c) => [c.id, c]));
  const bad = ["W1", "P1", "P2"].map((id) => by[id]).find((c) => c && c.status === "FAIL");
  if (!bad) return by.W1 || by.P1 || by.P2 ? "empty" : "-";
  const first = String(bad.detail).split("\n")[0];
  if (bad.id === "W1") {
    const m = /^outside [^:]*:\s*([^,]+)/.exec(first);
    return m ? m[1].trim() : first;
  }
  const stat = /^\s*(\S.*?)\s+\|/.exec(first);
  if (stat) return stat[1];
  return first.replace(/^\s*\S{1,2}\s+/, "").trim() || first;
}

/** Cross-check of the mate's four-line reply against the log the dispatcher reads itself. */
export function checkFinal(finalText, { logState, folderExists }) {
  const notes = [];
  const lines = finalText.replace(/\r\n/g, "\n").split("\n").filter((l) => l.trim() !== "");
  const labels = ["State:", "App folder:", "Build iterations:", "Log:"];
  if (lines.length !== 4 || !labels.every((l, i) => lines[i]?.startsWith(l))) notes.push(`reply is not the four requested lines (${lines.length} non-empty line(s))`);
  const field = (label) => lines.find((l) => l.startsWith(label))?.slice(label.length).trim() ?? null;
  const state = field("State:");
  if (logState === null) notes.push("no readable State in GENERATION.md to compare with the reply");
  else if (state !== null && state.replace(/[`*]/g, "") !== logState) notes.push(`reply says State: ${state}, the log says ${logState}`);
  const folder = field("App folder:");
  if (folder !== null) {
    const none = /^none$/i.test(folder);
    if (none && folderExists) notes.push("reply says App folder: none, but the app folder exists");
    if (!none && !folderExists) notes.push(`reply names App folder: ${folder}, but the expected app folder is absent`);
  }
  return notes;
}

// ------------------------------------------------------------------------------------------------ process helpers

const MAX_BUFFER = 256 * 1024 * 1024;

function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: MAX_BUFFER, ...options });
  if (r.error) throw new ToolingError(`cannot run ${cmd}: ${r.error.message}`);
  return r;
}

const tail = (text, n = 20) => String(text).trimEnd().split("\n").slice(-n).join("\n");

function git(dir, args, { allowFail = false } = {}) {
  const r = run("git", args, { cwd: dir });
  if (r.status !== 0 && !allowFail) throw new ToolingError(`git ${args.join(" ")} failed in ${dir}: ${tail(r.stderr || r.stdout, 6)}`);
  return r;
}

const gitOut = (dir, args) => git(dir, args).stdout.trim();

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// ------------------------------------------------------------------------------------------------ ledger

function ledgerPath(ctx) {
  return resolve(ctx.opts.ledger ?? process.env.GENERATOR_RUNS_LEDGER ?? join(ctx.repo, EVIDENCE_DIR, "ledger.json"));
}

function readLedger(path) {
  if (!existsSync(path)) return { schemaVersion: LEDGER_SCHEMA, runs: [] };
  let data;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new UsageError(`ledger ${path} is not valid JSON: ${err.message}`);
  }
  if (!data || !Array.isArray(data.runs)) throw new UsageError(`ledger ${path} has no runs array`);
  return data;
}

function writeLedger(path, data) {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(tmp, path);
}

/** Run `fn(ledger)` holding a lock directory beside the ledger, then save. `fn` may return a value. */
function withLedger(path, fn) {
  mkdirSync(dirname(path), { recursive: true });
  const lock = `${path}.lock`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      try {
        if (Date.now() - statSync(lock).mtimeMs > 300_000) rmSync(lock, { recursive: true, force: true });
      } catch { /* released meanwhile */ }
      if (Date.now() > deadline) throw new ToolingError(`ledger lock ${lock} is held; remove it if no runs.mjs is running`);
      sleepSync(40);
    }
  }
  try {
    const data = readLedger(path);
    const result = fn(data);
    writeLedger(path, data);
    return result;
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

function findRun(data, id) {
  if (!RUN_ID.test(id ?? "")) throw new UsageError(`run id must look like c03 or c03-r2, got: ${id}`);
  const entry = data.runs.find((r) => r.runId === id);
  if (!entry) throw new UsageError(`no run ${id} in the ledger`);
  return entry;
}

// ------------------------------------------------------------------------------------------------ context

const VALUE_FLAGS = ["repo", "ledger", "cases", "verifier", "phase", "final", "timeout-scale", "verdict", "reason", "class", "note", "out"];
const BOOL_FLAGS = ["skip-install", "check", "fast", "strict", "branches"];
const COMMANDS = ["prepare", "start", "finish", "verify", "classify", "seal", "report", "status", "discard"];

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!COMMANDS.includes(command ?? "")) throw new UsageError(`usage: runs.mjs <${COMMANDS.join("|")}> ...`);
  const opts = {};
  const positional = [];
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const name = arg.slice(2);
    if (BOOL_FLAGS.includes(name)) opts[name] = true;
    else if (VALUE_FLAGS.includes(name)) {
      const value = rest[++i];
      if (value === undefined || value.startsWith("--")) throw new UsageError(`--${name} needs a value`);
      opts[name] = value;
    } else throw new UsageError(`unknown flag: ${arg}`);
  }
  return { command, opts, positional };
}

function makeContext(opts) {
  const start = resolve(opts.repo ?? process.cwd());
  const r = run("git", ["rev-parse", "--show-toplevel"], { cwd: start });
  if (r.status !== 0) throw new UsageError(`${start} is not inside a git repository`);
  const repo = realpathSync(r.stdout.trim());
  return {
    opts,
    repo,
    casesPath: resolve(opts.cases ?? join(here, "cases.json")),
    verifierPath: resolve(opts.verifier ?? join(here, "verify-run.mjs")),
  };
}

function loadManifest(ctx) {
  try {
    return loadCases(ctx.casesPath);
  } catch (err) {
    if (err instanceof ManifestError) throw new UsageError(`manifest error: ${err.message}`);
    throw err;
  }
}

function caseOf(manifest, id) {
  try {
    return getCase(manifest, id);
  } catch (err) {
    if (err instanceof ManifestError) throw new UsageError(err.message);
    throw err;
  }
}

function scratchRoot() {
  const base = process.env.KIROCREW_SCRATCH;
  if (!base) throw new UsageError("KIROCREW_SCRATCH is not set; the run worktrees live under $KIROCREW_SCRATCH/generator-runs");
  mkdirSync(join(base, "generator-runs"), { recursive: true });
  return realpathSync(join(base, "generator-runs"));
}

const scratchLogs = () => {
  if (!process.env.KIROCREW_SCRATCH) return null;
  const dir = join(scratchRoot(), "_logs");
  mkdirSync(dir, { recursive: true });
  return dir;
};

// ------------------------------------------------------------------------------------------------ guard

function guardSnapshot(repo) {
  const status = git(repo, ["status", "--porcelain", "--untracked-files=all"]).stdout
    .split("\n")
    .filter((l) => l.trim() !== "")
    .filter((l) => {
      const path = l.slice(3).replace(/^"|"$/g, "");
      return !(path.startsWith(`${EVIDENCE_DIR}/`) || path === RESULTS_FILE);
    });
  const diff = git(repo, ["diff", "HEAD", "--", `:(exclude)${EVIDENCE_DIR}`, `:(exclude)${RESULTS_FILE}`]).stdout;
  return { status, diffHash: createHash("sha256").update(diff).digest("hex") };
}

function guardChanges(before, after) {
  const a = new Set(before.status);
  const b = new Set(after.status);
  const changes = [...after.status.filter((l) => !a.has(l)).map((l) => `+ ${l}`), ...before.status.filter((l) => !b.has(l)).map((l) => `- ${l}`)];
  if (before.diffHash !== after.diffHash) changes.push("tracked file content changed");
  return changes;
}

// ------------------------------------------------------------------------------------------------ prepare

function runLogged(cmd, args, cwd, logFile, timeoutMs) {
  const r = run(cmd, args, { cwd, timeout: timeoutMs, killSignal: "SIGKILL" });
  const out = `$ ${cmd} ${args.join(" ")}\n${r.stdout ?? ""}${r.stderr ?? ""}\nexit ${r.status}${r.signal ? ` (${r.signal})` : ""}\n`;
  if (logFile) writeFileSync(logFile, out);
  return { status: r.status, out };
}

function cmdPrepare(ctx, caseIds) {
  const { opts } = ctx;
  if (!opts.phase) throw new UsageError("--phase <branch> is required (the phase branch the runs are cut from)");
  if (opts.phase.startsWith("-")) throw new UsageError("--phase must be a branch or commit, not a flag");
  if (caseIds.length === 0) throw new UsageError("name at least one case, for example: prepare c07 --phase phase/1-foundation");
  if (new Set(caseIds).size !== caseIds.length) throw new UsageError("a case is named twice");
  for (const id of caseIds) if (!CASE_ID.test(id)) throw new UsageError(`not a case id: ${id}`);
  const root = scratchRoot();
  const manifest = loadManifest(ctx);
  const cases = caseIds.map((id) => caseOf(manifest, id));
  const cutRes = git(ctx.repo, ["rev-parse", "--verify", "--quiet", `${opts.phase}^{commit}`], { allowFail: true });
  if (cutRes.status !== 0) throw new UsageError(`--phase ${opts.phase} does not name a commit in ${ctx.repo}`);
  const cut = cutRes.stdout.trim();
  for (const c of cases) {
    for (const path of [c.brief, c.sample]) {
      if (git(ctx.repo, ["cat-file", "-e", `${cut}:${path}`], { allowFail: true }).status !== 0) {
        throw new UsageError(`${c.id}: ${path} is not in ${opts.phase} (${cut.slice(0, 9)})`);
      }
    }
  }
  const ledger = ledgerPath(ctx);
  const logs = scratchLogs();
  const prepared = [];
  for (const c of cases) prepared.push(prepareOne(ctx, { c, manifest, root, cut, ledger, logs }));
  for (const p of prepared) {
    console.log(`--- prompt ${p.runId} ---\n${p.prompt}--- end prompt ${p.runId} ---`);
  }
  for (const p of prepared) {
    console.log(`RUN_ID=${p.runId}\nWORKTREE=${p.worktree}\nBRANCH=${p.branch}\nPROMPT_FILE=${p.promptFile}`);
  }
  return { command: "prepare", cut, runs: prepared.map(({ runId, case: id, worktree, branch, promptFile }) => ({ runId, case: id, worktree, branch, promptFile })) };
}

function prepareOne(ctx, { c, manifest, root, cut, ledger, logs }) {
  const { opts } = ctx;
  const { hidden, patterns } = sparsePatterns(manifest, c);
  let entry;
  let prompt;
  let failure = null;
  // Reserve the run id and create the worktree under the ledger lock: concurrent prepares serialise here, so
  // two processes never choose the same id and never race on git's shared config.
  withLedger(ledger, (data) => {
    const runId = nextRunId(c.id, data.runs.map((r) => r.runId));
    const branch = `${BRANCH_PREFIX}${runId}`;
    const worktree = join(root, runId);
    if (git(ctx.repo, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { allowFail: true }).status === 0) {
      throw new UsageError(`branch ${branch} already exists`);
    }
    if (existsSync(worktree)) throw new UsageError(`worktree path ${worktree} already exists`);
    prompt = fillPrompt({ brief: c.brief, sample: c.sample, worktree, branch });
    entry = {
      runId, case: c.id, group: c.group, expectedState: c.expectedState, app: c.app, branch, worktree, cut, phase: opts.phase,
      status: "preparing", hidden,
    };
    data.runs.push(entry);
    try {
      git(ctx.repo, ["worktree", "add", "-q", "-b", branch, worktree, cut]);
      git(worktree, ["sparse-checkout", "set", "--no-cone", "--", ...patterns]);
      const present = hidden.filter((p) => existsSync(join(worktree, p)));
      if (present.length) throw new ToolingError(`hidden paths still present in the worktree: ${present.join(", ")}`);
      for (const p of [c.brief, c.sample]) if (!existsSync(join(worktree, p))) throw new ToolingError(`${p} is not visible in the worktree`);
      entry.status = "sparse";
    } catch (err) {
      // Keep the entry (saved after this callback) so `discard` can clean up what was created.
      entry.status = "prepare-failed";
      entry.error = err.message;
      failure = err;
    }
  });
  if (failure) throw failure;

  const fail = (message) => {
    withLedger(ledger, (data) => Object.assign(findRun(data, entry.runId), { status: "prepare-failed", error: message }));
    throw new ToolingError(`${entry.runId}: ${message}\n  worktree kept for inspection; remove it with: runs.mjs discard ${entry.runId}`);
  };
  const log = (name) => (logs ? join(logs, `${entry.runId}.${name}.log`) : null);
  let checkExit = null;
  if (!opts["skip-install"]) {
    const r = runLogged("pnpm", ["install", "--frozen-lockfile"], entry.worktree, log("install"), 900_000);
    if (r.status !== 0) fail(`pnpm install --frozen-lockfile failed:\n${tail(r.out, 12)}`);
  }
  const dirty = git(entry.worktree, ["status", "--porcelain", "--untracked-files=all"]).stdout.trim();
  if (dirty) fail(`the worktree is not clean after setup (hidden paths or the lockfile moved):\n${tail(dirty, 12)}`);
  if (opts.check) {
    const r = runLogged("pnpm", ["check"], entry.worktree, log("check"), 1_500_000);
    checkExit = r.status;
    if (r.status !== 0) fail(`pnpm check failed in the sparse worktree:\n${tail(r.out, 20)}`);
  }
  const promptFile = join(dirname(ledger), `${entry.runId}.prompt.txt`);
  writeFileSync(promptFile, prompt);
  withLedger(ledger, (data) => Object.assign(findRun(data, entry.runId), { status: "prepared", promptFile, checkExit, preparedAt: new Date().toISOString() }));
  return { ...entry, promptFile, prompt };
}

// ------------------------------------------------------------------------------------------------ start, finish

function cmdStart(ctx, id) {
  const ledger = ledgerPath(ctx);
  return withLedger(ledger, (data) => {
    const entry = findRun(data, id);
    if (entry.status !== "prepared") throw new UsageError(`${id} is ${entry.status}; start needs a prepared run`);
    Object.assign(entry, {
      status: "started",
      startedAt: new Date().toISOString(),
      startEpochMs: Date.now(),
      startUptime: uptime(),
      guardRepo: ctx.repo,
      guard: guardSnapshot(ctx.repo),
    });
    console.log(`started ${id} at ${entry.startedAt}; do not touch ${ctx.repo} until \`runs.mjs finish ${id}\``);
    return { command: "start", runId: id, startedAt: entry.startedAt };
  });
}

function cmdFinish(ctx, id) {
  const { opts } = ctx;
  if (!opts.final) throw new UsageError("--final <file> is required (the mate's final message)");
  if (!existsSync(opts.final)) throw new UsageError(`--final ${opts.final} does not exist`);
  const finalText = readFileSync(opts.final, "utf8");
  const endedAt = new Date().toISOString();
  const endEpochMs = Date.now();
  const endUptime = uptime();
  const manifest = loadManifest(ctx);
  return withLedger(ledgerPath(ctx), (data) => {
    const entry = findRun(data, id);
    if (entry.status !== "started") throw new UsageError(`${id} is ${entry.status}; finish needs a started run`);
    const c = caseOf(manifest, entry.case);
    const byUptime = endUptime - entry.startUptime;
    const byEpoch = (endEpochMs - entry.startEpochMs) / 1000;
    const monotonic = Number.isFinite(byUptime) && byUptime >= 0;
    const wallSeconds = Math.round((monotonic ? byUptime : byEpoch) * 10) / 10;
    const flags = [];
    const notes = [];
    if (wallSeconds > TIMEOUT_SECONDS) flags.push("timeout");
    if (!monotonic || Math.abs(byUptime - byEpoch) > 5) notes.push(`clocks disagree: uptime ${byUptime.toFixed(1)} s, wall clock ${byEpoch.toFixed(1)} s`);
    const changes = guardChanges(entry.guard, guardSnapshot(entry.guardRepo ?? ctx.repo));
    if (changes.length) {
      flags.push("void-env");
      notes.push(`the dispatcher checkout changed during the run:\n${changes.join("\n")}`);
    }
    const appDir = join(entry.worktree, `${c.app}-app`);
    const logFile = join(appDir, "GENERATION.md");
    const logState = existsSync(logFile) ? parseLog(readFileSync(logFile, "utf8")).state : null;
    const consistency = checkFinal(finalText, { logState, folderExists: existsSync(appDir) });
    Object.assign(entry, { status: "finished", endedAt, endEpochMs, endUptime, wallSeconds, final: finalText, flags, notes, consistency });
    console.log(`finished ${id}: ${formatWall(wallSeconds)}${flags.length ? `; flags: ${flags.join(", ")}` : ""}`);
    for (const n of [...notes, ...consistency.map((x) => `reply check: ${x}`)]) console.log(`WARNING ${n}`);
    return { command: "finish", runId: id, wallSeconds, flags, consistency };
  });
}

// ------------------------------------------------------------------------------------------------ verify, classify

function cmdVerify(ctx, id) {
  const { opts } = ctx;
  const manifest = loadManifest(ctx);
  const ledger = ledgerPath(ctx);
  const entry = findRun(readLedger(ledger), id);
  if (!["finished", "verified"].includes(entry.status)) throw new UsageError(`${id} is ${entry.status}; verify needs a finished run`);
  if (!existsSync(entry.worktree)) throw new UsageError(`worktree ${entry.worktree} is gone; nothing to verify`);
  const c = caseOf(manifest, entry.case);
  const args = [ctx.verifierPath, "--worktree", entry.worktree, "--case", entry.case, "--app", c.app, "--cut", entry.cut, "--cases", ctx.casesPath, "--json"];
  if (opts.fast) args.push("--fast");
  if (opts["timeout-scale"]) args.push("--timeout-scale", opts["timeout-scale"]);
  const r = run(process.execPath, args, { cwd: ctx.repo });
  let result = null;
  try {
    result = JSON.parse(r.stdout);
  } catch { /* exit 2 or 3 without a report */ }
  const logs = scratchLogs();
  if (logs) writeFileSync(join(logs, `${id}.verify.json`), r.stdout);
  const logFile = join(entry.worktree, `${c.app}-app`, "GENERATION.md");
  const base = existsSync(logFile) ? parseLog(readFileSync(logFile, "utf8")).base : null;
  const exit = r.status ?? 3;
  withLedger(ledger, (data) => {
    const e = findRun(data, id);
    Object.assign(e, {
      status: "verified",
      verifierExit: exit,
      verifier: result ?? { error: tail(r.stderr || r.stdout, 6), exit },
      base,
      state: result?.state ?? null,
      mode: result?.mode ?? null,
      iterations: result?.iterations ?? null,
      checks: (result?.checks ?? []).filter((x) => x.status === "FAIL").map((x) => x.id),
      proof: result?.checks ? proofOf(result.checks) : "-",
    });
  });
  console.log(result?.checks ? formatText(result) : `verifier error (exit ${exit}): ${tail(r.stderr || r.stdout, 6)}`);
  return { command: "verify", runId: id, exit, state: result?.state ?? null, failed: (result?.checks ?? []).filter((x) => x.status === "FAIL").map((x) => x.id) };
}

function cmdClassify(ctx, id) {
  const { opts } = ctx;
  if (!VERDICTS.includes(opts.verdict ?? "")) throw new UsageError(`--verdict must be one of ${VERDICTS.join(", ")}`);
  if (opts.verdict !== "pass" && !(opts.reason ?? "").trim()) throw new UsageError(`--reason is required for a ${opts.verdict} verdict`);
  return withLedger(ledgerPath(ctx), (data) => {
    const entry = findRun(data, id);
    if (["preparing", "prepare-failed", "sealed"].includes(entry.status)) throw new UsageError(`${id} is ${entry.status}; it cannot be classified`);
    if (opts.verdict === "pass") {
      if (entry.verifierExit !== 0) throw new Refusal(`${id}: pass needs a verifier run with exit 0 (ledger: ${entry.verifierExit ?? "not verified"}); run \`runs.mjs verify ${id}\``);
      const flags = entry.flags ?? [];
      if (flags.length) throw new Refusal(`${id}: flagged ${flags.join(", ")}; a timeout is a failed run and a dispatcher-checkout change is void-env`);
      for (const n of entry.consistency ?? []) console.log(`WARNING reply check: ${n}`);
    }
    Object.assign(entry, { verdict: opts.verdict, reason: opts.verdict === "pass" ? undefined : opts.reason.trim(), classifiedAt: new Date().toISOString() });
    if (opts.class !== undefined) entry.class = opts.class;
    if (opts.note !== undefined) entry.note = opts.note;
    console.log(`${id}: ${opts.verdict}${entry.reason ? ` (${entry.reason})` : ""}`);
    return { command: "classify", runId: id, verdict: opts.verdict };
  });
}

// ------------------------------------------------------------------------------------------------ seal, discard

/** Paths `git status` still reports (untracked files individually, ignored files excluded). */
function worktreeLeftovers(worktree) {
  return git(worktree, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]).stdout.split("\0").filter(Boolean).map((l) => l.slice(3));
}

/** Top-level `*-app` directories holding paths that are not in the cut (untracked or added). */
function newAppFolders(worktree) {
  const tops = worktreeLeftovers(worktree).map((p) => p.split("/")[0]);
  return [...new Set(tops)].filter((d) => d.endsWith("-app") && existsSync(join(worktree, d))).sort();
}

function cmdSeal(ctx, id) {
  const ledger = ledgerPath(ctx);
  const entry = findRun(readLedger(ledger), id);
  if (entry.status === "sealed") throw new UsageError(`${id} is already sealed`);
  if (!entry.verdict) throw new Refusal(`${id}: no verdict recorded; run \`runs.mjs classify ${id} --verdict ...\` first`);
  if (!existsSync(entry.worktree)) throw new ToolingError(`worktree ${entry.worktree} is gone; nothing to seal`);
  const app = `${entry.app}-app`;
  const evidence = join(ctx.repo, EVIDENCE_DIR);
  mkdirSync(evidence, { recursive: true });
  // App folders: the expected one, the one the mate's reply names, and any new top-level `*-app/` dir.
  const newApps = newAppFolders(entry.worktree);
  const named = /^App folder:\s*`?([^\s`/]+-app)\/?`?\s*$/m.exec(entry.final ?? "")?.[1];
  const expectedPresent = existsSync(join(entry.worktree, app));
  const others = newApps.filter((d) => d !== app);
  const mismatch = !expectedPresent && others.length > 0 ? { expected: app, found: others, named: named ?? null } : null;
  if (mismatch) console.log(`WARN ${id}: expected ${app}/ is absent but ${others.map((d) => `${d}/`).join(", ")} exist${others.length === 1 ? "s" : ""}${named ? ` (reply names ${named}/)` : ""}; committing ${others.length === 1 ? "it" : "them"} too`);
  const folders = [...new Set([expectedPresent ? app : null, ...(mismatch ? others : [])].filter(Boolean))];
  const logFolder = expectedPresent ? app : folders.find((d) => existsSync(join(entry.worktree, d, "GENERATION.md"))) ?? app;
  const src = join(entry.worktree, logFolder, "GENERATION.md");
  if (existsSync(src)) copyFileSync(src, join(evidence, `${id}.md`));
  else console.log(`WARNING ${app}/GENERATION.md is absent; no log copied`);
  writeFileSync(join(evidence, `${id}.final.txt`), entry.final ?? "");
  git(entry.worktree, ["add", "-A", "--", ...folders, "pnpm-lock.yaml"]);
  git(entry.worktree, ["commit", "-q", "--allow-empty", "-m", `test(generator-run): seal ${id} (${entry.case})`]);
  const sealCommit = gitOut(entry.worktree, ["rev-parse", "HEAD"]);
  if (mismatch) withLedger(ledger, (data) => Object.assign(findRun(data, id), { appFolderMismatch: mismatch }));
  // Never force: whatever the commit left behind (untracked or modified) is only reachable in this worktree.
  const left = worktreeLeftovers(entry.worktree);
  if (left.length) {
    throw new Refusal(`${id}: sealed as ${sealCommit.slice(0, 9)} on ${entry.branch}, but the worktree ${entry.worktree} was kept: it holds paths that were not committed:\n${left.map((p) => `  ${p}`).join("\n")}\n  move or delete them (or commit them by hand), then run seal again`);
  }
  const removal = git(ctx.repo, ["worktree", "remove", entry.worktree], { allowFail: true });
  if (removal.status !== 0) {
    throw new ToolingError(`${id}: sealed as ${sealCommit.slice(0, 9)} but the worktree was not removed (${tail(removal.stderr, 3)})`);
  }
  git(ctx.repo, ["worktree", "prune"]);
  withLedger(ledger, (data) => Object.assign(findRun(data, id), { status: "sealed", sealCommit, sealedAt: new Date().toISOString() }));
  console.log(`sealed ${id} as ${sealCommit.slice(0, 9)} on ${entry.branch}; worktree removed; evidence in ${EVIDENCE_DIR}/`);
  return { command: "seal", runId: id, sealCommit, branch: entry.branch };
}

function cmdDiscard(ctx, id) {
  const ledger = ledgerPath(ctx);
  const entry = findRun(readLedger(ledger), id);
  if (!["prepared", "prepare-failed", "sparse"].includes(entry.status)) throw new UsageError(`${id} is ${entry.status}; discard only removes a run that was never started`);
  if (existsSync(entry.worktree)) {
    const r = git(ctx.repo, ["worktree", "remove", "--force", entry.worktree], { allowFail: true });
    if (r.status !== 0) throw new ToolingError(`git worktree remove failed: ${tail(r.stderr, 3)}`);
  }
  git(ctx.repo, ["worktree", "prune"]);
  const tip = git(ctx.repo, ["rev-parse", "--verify", "--quiet", `refs/heads/${entry.branch}`], { allowFail: true });
  if (tip.status === 0) {
    if (tip.stdout.trim() !== entry.cut) throw new Refusal(`${entry.branch} has moved past its cut commit; delete it by hand if that work is not needed`);
    git(ctx.repo, ["update-ref", "-d", `refs/heads/${entry.branch}`, entry.cut]);
  }
  rmSync(entry.promptFile ?? "", { force: true });
  withLedger(ledger, (data) => {
    data.runs = data.runs.filter((r) => r.runId !== id);
  });
  console.log(`discarded ${id}: worktree, branch ${entry.branch} and ledger entry removed`);
  return { command: "discard", runId: id };
}

// ------------------------------------------------------------------------------------------------ report, status

function cmdReport(ctx) {
  const out = resolve(ctx.opts.out ?? join(ctx.repo, RESULTS_FILE));
  if (!existsSync(out)) throw new UsageError(`${out} does not exist`);
  const data = readLedger(ledgerPath(ctx));
  let text = readFileSync(out, "utf8");
  const withTable = replaceBlock(text, "runs", renderTable(data.runs));
  if (withTable === null) throw new UsageError(`${out} lacks the <!-- runs:begin --> / <!-- runs:end --> markers`);
  text = replaceBlock(withTable, "summary", summarise(data.runs)) ?? withTable;
  writeFileSync(out, text);
  console.log(`wrote ${data.runs.length} row(s) to ${out}`);
  return { command: "report", rows: data.runs.length, out };
}

function cmdStatus(ctx) {
  const { opts } = ctx;
  const data = readLedger(ledgerPath(ctx));
  const listed = git(ctx.repo, ["worktree", "list", "--porcelain"]).stdout.split("\n\n").map((block) => {
    const get = (k) => block.split("\n").find((l) => l.startsWith(`${k} `))?.slice(k.length + 1) ?? null;
    return { path: get("worktree"), branch: get("branch") };
  }).filter((w) => w.branch?.startsWith(`refs/heads/${BRANCH_PREFIX}`));
  const open = data.runs.filter((r) => r.status !== "sealed");
  const known = new Set(open.map((r) => r.branch));
  const orphans = listed.filter((w) => !known.has(w.branch.replace("refs/heads/", "")) && !data.runs.some((r) => r.branch === w.branch.replace("refs/heads/", "") && r.status === "sealed" && !existsSync(r.worktree)));
  const rows = open.map((r) => `${r.runId}\t${r.case}\t${r.status}\t${r.verdict ?? "no verdict"}\t${r.worktree}`);
  for (const w of orphans) rows.push(`-\t-\torphan worktree\t-\t${w.path}`);
  console.log(rows.length ? `${["run", "case", "status", "verdict", "worktree"].join("\t")}\n${rows.join("\n")}` : "no open runs");
  const result = { command: "status", open: open.map((r) => r.runId), orphans: orphans.map((w) => w.path) };
  if (opts.branches) {
    result.branches = git(ctx.repo, ["for-each-ref", "--format=%(refname:short)", `refs/heads/${BRANCH_PREFIX}`]).stdout.split("\n").filter(Boolean);
    console.log(`kept branches (${result.branches.length}): ${result.branches.join(", ") || "none"}`);
  }
  if (opts.strict && (open.length || orphans.length)) {
    console.log(`RESULT ${JSON.stringify(result)}`);
    throw new Refusal("open runs remain");
  }
  return result;
}

// ------------------------------------------------------------------------------------------------ main

export async function main(argv) {
  let parsed;
  try {
    parsed = parseArgs(argv);
    const ctx = makeContext(parsed.opts);
    const [first] = parsed.positional;
    const one = () => {
      if (parsed.positional.length !== 1) throw new UsageError(`${parsed.command} takes exactly one run id`);
      return first;
    };
    let result;
    switch (parsed.command) {
      case "prepare": result = cmdPrepare(ctx, parsed.positional); break;
      case "start": result = cmdStart(ctx, one()); break;
      case "finish": result = cmdFinish(ctx, one()); break;
      case "verify": result = cmdVerify(ctx, one()); break;
      case "classify": result = cmdClassify(ctx, one()); break;
      case "seal": result = cmdSeal(ctx, one()); break;
      case "discard": result = cmdDiscard(ctx, one()); break;
      case "report": result = cmdReport(ctx); break;
      case "status": result = cmdStatus(ctx); break;
      default: throw new UsageError("unreachable");
    }
    console.log(`RESULT ${JSON.stringify(result)}`);
    return parsed.command === "verify" ? result.exit : 0;
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`error: ${err.message}`);
      return 2;
    }
    if (err instanceof Refusal) {
      console.error(`refused: ${err.message}`);
      return 1;
    }
    if (err instanceof ToolingError) {
      console.error(`tooling error: ${err.message}`);
      return 3;
    }
    throw err;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
