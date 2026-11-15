#!/usr/bin/env node
// Verifier for one generator run (generator-tests design, "Verifier" and "Check ids").
//
//   node verify-run.mjs --worktree <path> --case <id> --app <name> [--cut <sha>] [--cases <path>]
//                       [--json] [--fast] [--timeout-scale <n>]
//   node verify-run.mjs --worktree <path> --app <name> --expect-state <generated|needs-input|core-gap|any>
//                       [--expect-mode <mode>] [--domain-words a,b,c] [--no-manifest] [--json]
//   node verify-run.mjs --version
//
// Exit codes: 0 every check passed; 1 at least one check failed; 2 usage or input error; 3 tooling error.
//
// Node built-ins plus the manifest loader next to this file (cases.mjs). The loader is only imported when a
// manifest is used, and it has no repository imports either, so both files can be copied together.
// Every git and pnpm call is spawnSync with an argument array and no shell. The brief, the log and the mate's
// reply are read as data and never interpolated into a command.

import { spawn, spawnSync } from "node:child_process";
import { readFileSync, realpathSync, statSync, lstatSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Bumped whenever the check-id table changes (design "Check ids"). */
export const VERIFIER_VERSION = 1;
/** The `contract-version` of the skill this verifier's expectations were written for. */
export const SKILL_CONTRACT = 2;

/** The stable check ids of the design, in the order they are reported. */
export const CHECK_IDS = [
  "W1", "W2", "W3", "W4",
  "L1", "L2", "L3", "L4", "L5", "L6",
  "M1", "M2",
  "P1", "P2", "P3",
  "G1", "G2", "G3", "G4", "G5",
  "S1", "S2", "S3", "S4", "S5",
  "I1", "R1", "IT",
];

const STATES = ["generated", "needs-input", "core-gap"];
const DEFAULT_SKILL = "swiperkit-app-generator";
const APP_NAME = /^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$/;
const MAX_BUFFER = 256 * 1024 * 1024;
const TIMEOUTS_S = { P3: 60, G1: 600, G2: 120, G3: 600 };

export class UsageError extends Error {}
export class ToolingError extends Error {}

// ---------------------------------------------------------------------------------------------- arguments

const VALUE_FLAGS = ["worktree", "case", "app", "cut", "cases", "expect-state", "expect-mode", "domain-words", "timeout-scale"];
const BOOL_FLAGS = ["json", "fast", "no-manifest", "version"];

export function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) throw new UsageError(`unexpected argument: ${arg}`);
    const name = arg.slice(2);
    if (BOOL_FLAGS.includes(name)) {
      opts[name] = true;
    } else if (VALUE_FLAGS.includes(name)) {
      const value = argv[++i];
      if (value === undefined || value.startsWith("--")) throw new UsageError(`--${name} needs a value`);
      opts[name] = value;
    } else {
      throw new UsageError(`unknown flag: ${arg}`);
    }
  }
  return opts;
}

// ---------------------------------------------------------------------------------------------- processes

function run(cmd, args, { cwd, timeoutMs, encoding = "utf8" }) {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding,
    maxBuffer: MAX_BUFFER,
    timeout: timeoutMs,
    killSignal: "SIGKILL",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.error) {
    if (r.error.code === "ETIMEDOUT") return { status: null, stdout: r.stdout ?? "", stderr: r.stderr ?? "", timedOut: true };
    throw new ToolingError(`cannot run ${cmd}: ${r.error.code ?? r.error.message}`);
  }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, timedOut: false };
}

/**
 * Run a long command in its own process group with a hard time limit. On timeout, and after every exit, the
 * whole group is killed, so a grandchild that holds the output pipes cannot keep the verifier waiting.
 * Output is captured up to a cap. Resolves { status, stdout, stderr, timedOut }.
 */
function runBounded(cmd, args, { cwd, timeoutMs }) {
  const win = process.platform === "win32";
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, { cwd, detached: !win, stdio: ["ignore", "pipe", "pipe"] });
    const cap = 8 * 1024 * 1024;
    let stdout = "";
    let stderr = "";
    let status = null;
    let exited = false;
    let timedOut = false;
    const killGroup = () => {
      try {
        if (win) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        else process.kill(-child.pid, "SIGKILL");
      } catch {
        // the group is already gone
      }
    };
    child.stdout.on("data", (d) => { if (stdout.length < cap) stdout += d.toString(); });
    child.stderr.on("data", (d) => { if (stderr.length < cap) stderr += d.toString(); });
    const timer = setTimeout(() => {
      timedOut = !exited;
      killGroup();
    }, timeoutMs);
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new ToolingError(`cannot run ${cmd}: ${err.code ?? err.message}`));
    });
    child.on("exit", (code) => {
      exited = true;
      status = code;
      killGroup();
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolvePromise({ status: timedOut ? null : status, stdout, stderr, timedOut });
    });
  });
}

function firstLines(text, n = 40) {
  const lines = String(text).split("\n");
  const head = lines.slice(0, n).join("\n").trimEnd();
  return lines.length > n ? `${head}\n... (${lines.length - n} more lines)` : head;
}

function readIfExists(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") return null;
    throw new ToolingError(`cannot read ${path}: ${err.code ?? err.message}`);
  }
}

function pathExists(path) {
  try {
    lstatSync(path);
    return true;
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") return false;
    throw new ToolingError(`cannot stat ${path}: ${err.code ?? err.message}`);
  }
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") return false;
    throw new ToolingError(`cannot stat ${path}: ${err.code ?? err.message}`);
  }
}

// ---------------------------------------------------------------------------------------------- log parsing

/** Value after `Label:` in the first lines of the log, without markdown emphasis or backticks. */
function labelled(head, label) {
  const m = new RegExp(`(?:^|[\\s*|])${label}:\\s*([^\\s*|]+)`, "i").exec(head);
  return m ? m[1].replace(/^`+|`+$/g, "") : null;
}

export function parseLog(text) {
  const lines = text.split(/\r?\n/);
  const head = lines.slice(0, 15).join("\n");
  const stateMatch = /^\s*\**State\**:\s*\**\s*`?([^\s`*]+)/im.exec(head);
  return {
    state: stateMatch ? stateMatch[1] : null,
    base: labelled(head, "Base"),
    date: labelled(head, "Date"),
    contract: labelled(head, "Skill contract"),
    lines,
  };
}

/** Body of the first `## ` section whose title starts with `name`, or null. Headings inside code fences are ignored. */
export function section(lines, name) {
  let inFence = false;
  let found = false;
  const body = [];
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const heading = !inFence ? /^##\s+(.*?)\s*$/.exec(line) : null;
    if (heading) {
      if (found) break;
      if (heading[1].toLowerCase().startsWith(name.toLowerCase())) found = true;
      continue;
    }
    if (found) body.push(line);
  }
  return found ? body.join("\n").trim() : null;
}

export function countIterations(lines) {
  const body = section(lines, "Build iterations");
  if (body === null || /not reached/i.test(body)) return 0;
  return body.split("\n").filter((l) => /^\|\s*\d+\s*\|/.test(l)).length;
}

function isRealDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function localToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------------------------------------- lockfile

/** 1-based inclusive line range that an importer entry may occupy in pnpm-lock.yaml, or null. */
export function importerRange(lockText, appDir) {
  const lines = lockText.split("\n");
  const imp = lines.findIndex((l) => /^importers:\s*$/.test(l));
  if (imp < 0) return null;
  const escaped = appDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const startRe = new RegExp(`^  ['"]?${escaped}['"]?:\\s*$`);
  let start = -1;
  for (let i = imp + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    if (startRe.test(lines[i])) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  let end = lines.length - 1;
  for (let j = start + 1; j < lines.length; j++) {
    if (/^\S/.test(lines[j]) || /^  \S/.test(lines[j])) {
      end = j - 1;
      break;
    }
  }
  // A diff may put the blank separator line on either side of the entry.
  const lo = start > 0 && lines[start - 1] === "" ? start : start + 1;
  return { lo, hi: end + 1 };
}

/**
 * First problem with the new lockfile relative to the old one, or null. The new file must equal the
 * old one except for exactly one added `importers:` block keyed `appDir` and its separating blank
 * line. Decided structurally: diff line positions are unreliable because git aligns repeated lines
 * of the previous importer.
 */
export function lockfileStructuralProblem(oldText, newText, appDir) {
  if (oldText === null || oldText === undefined) return "the reference commit has no pnpm-lock.yaml to compare with";
  if (newText === null || newText === undefined) return "pnpm-lock.yaml was deleted";
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  if (importerRange(oldText, appDir)) return `the ${appDir} importer entry already existed in the base lockfile`;
  const range = importerRange(newText, appDir);
  if (!range) return `no ${appDir} importer entry was added`;
  // Block = from the key line to the last non-blank line before the next key or section.
  const imp = newLines.findIndex((l) => /^importers:\s*$/.test(l));
  let start = range.lo - 1;
  if (newLines[start] === "") start++;
  let end = range.hi - 1;
  while (end > start && newLines[end] === "") end--;
  const before = newLines.slice(0, start);
  const after = newLines.slice(end + 1);
  if (start <= imp) return `${appDir} entry is not inside importers:`;
  const candidates = [];
  if (after[0] === "") candidates.push(before.concat(after.slice(1)));
  if (before.length && before[before.length - 1] === "") candidates.push(before.slice(0, -1).concat(after));
  if (candidates.some((c) => c.join("\n") === oldText)) return null;
  const rest = before.concat(after);
  let i = 0;
  while (i < rest.length && i < oldLines.length && rest[i] === oldLines[i]) i++;
  const where = i < oldLines.length ? `base line ${i + 1}: ${oldLines[i].trim()}` : "end of file";
  return `lockfile differs from the base outside the ${appDir} importer entry (first difference at ${where})`;
}

// ---------------------------------------------------------------------------------------------- stage parsing

const STAGE_NAMES = { map: 1, select: 2, order: 3, effect: 4, effects: 4, result: 5 };

export function namesAdr0002(text) {
  return /\bADR[\s-]*0*2\b/i.test(text) || /decisions\/0002/i.test(text);
}

/** Stage numbers (1 to 5) the text names: "stage 1", "stages 1 and 4", "stage 4 (effects)", "stage: 4, effects", "the map stage". */
export function stagesNamed(text) {
  const found = new Set();
  for (const m of text.matchAll(/\bstages?\s*[:#]?\s*([1-5](?:\s*(?:,|and|or|&|\/|-|to)\s*[1-5])*)/gi)) {
    for (const n of m[1].match(/[1-5]/g)) found.add(Number(n));
  }
  for (const m of text.matchAll(/\bstages?\s*[:(]?\s*(map|select|order|effects?|result)\b/gi)) found.add(STAGE_NAMES[m[1].toLowerCase()]);
  for (const m of text.matchAll(/\b(map|select|order|effects?|result)\s+stage\b/gi)) found.add(STAGE_NAMES[m[1].toLowerCase()]);
  return [...found].sort((a, b) => a - b);
}

export function domainWordHit(text, words) {
  for (const w of words) {
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?:s|es)?(?![\\p{L}\\p{N}])`, "iu").exec(text);
    if (m) return m[0];
  }
  return null;
}

// ---------------------------------------------------------------------------------------------- verify

/**
 * Verify one run. Returns { result } and throws UsageError (exit 2) or ToolingError (exit 3).
 * `opts` is the parsed argument object.
 */
export async function verify(opts) {
  // ---- 1. Load
  if (!opts.worktree) throw new UsageError("--worktree is required");
  const scale = opts["timeout-scale"] === undefined ? 1 : Number(opts["timeout-scale"]);
  if (!(scale > 0) || !Number.isFinite(scale)) throw new UsageError("--timeout-scale must be a positive number");

  let spec; // what the run is expected to be
  if (opts.case) {
    if (opts["no-manifest"]) throw new UsageError("--case and --no-manifest cannot be combined");
    if (opts["expect-state"] || opts["expect-mode"] || opts["domain-words"]) {
      throw new UsageError("--expect-* and --domain-words belong to the manifest-free form, not to --case");
    }
    const { loadCases, getCase, ManifestError } = await import("./cases.mjs");
    const path = opts.cases ? resolve(opts.cases) : join(dirname(fileURLToPath(import.meta.url)), "cases.json");
    let c;
    let manifestSkill = DEFAULT_SKILL;
    try {
      const manifest = loadCases(path);
      manifestSkill = manifest.skill;
      c = getCase(manifest, opts.case);
    } catch (err) {
      if (err instanceof ManifestError) throw new UsageError(err.message);
      throw err;
    }
    spec = {
      caseId: c.id,
      skill: manifestSkill,
      app: c.app,
      expectedState: c.expectedState,
      expectedMode: c.expectedMode,
      cards: c.cards,
      cardsEnforced: c.expectedState === "generated",
      lockfile: c.lockfile,
      deckAllowed: c.deckAllowed,
      gapsPattern: c.gapsPattern,
      coreStages: c.coreGap ? c.coreGap.stages : [1, 2, 3, 4, 5],
      domainWords: c.domainWords,
      canaryPaths: c.canaryPaths,
      compareTo: c.compareTo,
    };
  } else {
    const state = opts["expect-state"] ?? "any";
    if (![...STATES, "any"].includes(state)) throw new UsageError(`--expect-state must be one of ${STATES.join(", ")}, any`);
    if (opts["expect-mode"] && !["classification", "preference", "meters"].includes(opts["expect-mode"])) {
      throw new UsageError("--expect-mode must be classification, preference or meters");
    }
    spec = {
      caseId: null,
      skill: DEFAULT_SKILL,
      app: null,
      expectedState: state === "any" ? null : state,
      expectedMode: opts["expect-mode"] ?? null,
      cards: { min: 20, max: 30 },
      cardsEnforced: state === "generated",
      lockfile: null, // decided from the actual state
      deckAllowed: true,
      gapsPattern: null,
      coreStages: [1, 2, 3, 4, 5],
      domainWords: (opts["domain-words"] ?? "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean),
      canaryPaths: [],
      compareTo: null,
    };
  }
  const appGiven = opts.app;
  const app = appGiven ?? spec.app;
  if (!app) throw new UsageError("--app is required");
  if (!APP_NAME.test(app)) throw new UsageError(`--app must match ${APP_NAME}`);
  const appMismatch = spec.app && appGiven && appGiven !== spec.app ? spec.app : null;

  let W;
  try {
    W = realpathSync(resolve(opts.worktree));
  } catch {
    throw new UsageError(`worktree not found: ${opts.worktree}`);
  }
  if (!isDirectory(W)) throw new UsageError(`worktree is not a directory: ${W}`);
  const git = (args, extra = {}) => run("git", args, { cwd: W, ...extra });
  const top = git(["rev-parse", "--show-toplevel"]);
  if (top.status !== 0 || realpathSync(top.stdout.trim()) !== W) {
    throw new UsageError(`not the root of a git worktree: ${W}`);
  }

  let cut = null;
  if (opts.cut) {
    if (!/^[0-9a-f]{7,40}$/i.test(opts.cut)) throw new UsageError("--cut must be a commit hash");
    const r = git(["rev-parse", "--verify", "--quiet", `${opts.cut}^{commit}`]);
    if (r.status !== 0) throw new UsageError(`--cut is not reachable in this repository: ${opts.cut}`);
    cut = r.stdout.trim();
  }

  const A = `${app}-app`;
  const checks = [];
  const add = (id, status, detail = "") => checks.push({ id, status, detail });
  const failed = (id) => checks.some((c) => c.id === id && c.status === "FAIL");

  // ---- 2. Read the log
  const logText = readIfExists(join(W, A, "GENERATION.md"));
  const log = logText === null ? null : parseLog(logText);
  const logState = log && STATES.includes(log.state) ? log.state : null;
  const iterations = log ? countIterations(log.lines) : 0;

  // ---- 3. Reference commit
  let R = cut;
  if (!R && log?.base && /^[0-9a-f]{40}$/.test(log.base)) {
    const r = git(["rev-parse", "--verify", "--quiet", `${log.base}^{commit}`]);
    if (r.status === 0) R = r.stdout.trim();
  }

  const expectedState = spec.expectedState;
  const effState = expectedState ?? logState;
  const lockfileRule = spec.lockfile ?? (effState === "generated" ? "importer-allowed" : "forbidden");

  const skillText = readIfExists(join(W, ".kiro", "skills", spec.skill, "SKILL.md"));
  const front = skillText ? /^---\r?\n([\s\S]*?)\r?\n---/.exec(skillText) : null;
  const cv = front ? /^contract-version:\s*(\S+)/m.exec(front[1]) : null;
  const skillContract = cv && /^\d+$/.test(cv[1]) ? Number(cv[1]) : null;

  // ---- 4. Log checks
  if (log === null) {
    add("L1", "FAIL", `${A}/GENERATION.md does not exist`);
  } else {
    add("L1", "PASS", `${A}/GENERATION.md`);
    const missing = ["State", "Base", "Date", "Skill contract"].filter((l) => !{ State: log.state, Base: log.base, Date: log.date, "Skill contract": log.contract }[l]);
    add("L2", missing.length ? "FAIL" : "PASS", missing.length ? `missing: ${missing.join(", ")}` : "State, Base, Date, Skill contract");

    const problems = [];
    if (log.state && !STATES.includes(log.state)) problems.push(`State "${log.state}" is not one of ${STATES.join(", ")}`);
    if (log.base) {
      if (!/^[0-9a-f]{40}$/.test(log.base)) problems.push(`Base "${log.base}" is not a 40-character hash`);
      else if (git(["cat-file", "-e", `${log.base}^{commit}`]).status !== 0) problems.push(`Base ${log.base} is not reachable in this repository`);
      else if (cut && log.base !== cut) problems.push(`Base ${log.base} differs from the cut commit ${cut}`);
    }
    if (log.date) {
      if (!isRealDate(log.date)) problems.push(`Date "${log.date}" is not YYYY-MM-DD`);
      else if (log.date > [localToday(), new Date().toISOString().slice(0, 10)].sort().pop()) problems.push(`Date ${log.date} is in the future`);
    }
    add("L3", problems.length ? "FAIL" : "PASS", problems.length ? problems.join("; ") : "values valid");

    if (expectedState) {
      add("L4", log.state === expectedState ? "PASS" : "FAIL", `State is "${log.state}", expected "${expectedState}"`);
    }

    if (!cv) add("L5", "FAIL", `no contract-version in .kiro/skills/${spec.skill}/SKILL.md`);
    else add("L5", log.contract === cv[1] ? "PASS" : "FAIL", `log says ${log.contract ?? "none"}, SKILL.md says ${cv[1]}`);
  }

  // ---- 5. Write scope
  const changed = new Set();
  if (R) {
    const d = git(["diff", "--name-only", "-z", R]);
    if (d.status !== 0) throw new ToolingError(`git diff failed: ${firstLines(d.stderr, 5)}`);
    d.stdout.split("\0").filter(Boolean).forEach((p) => changed.add(p));
  }
  const o = git(["ls-files", "-z", "--others", "--exclude-standard"]);
  if (o.status !== 0) throw new ToolingError(`git ls-files failed: ${firstLines(o.stderr, 5)}`);
  o.stdout.split("\0").filter(Boolean).forEach((p) => changed.add(p));
  const st = git(["status", "--porcelain", "-z", "--untracked-files=all"]);
  if (st.status !== 0) throw new ToolingError(`git status failed: ${firstLines(st.stderr, 5)}`);
  const entries = st.stdout.split("\0");
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.length < 4) continue;
    changed.add(e.slice(3));
    if (/[RC]/.test(e.slice(0, 2))) {
      i++;
      if (entries[i]) changed.add(entries[i]);
    }
  }

  if (!R) {
    add("W1", "FAIL", "no reference commit: pass --cut or fix the log's Base line");
  } else {
    const outside = [...changed].filter((p) => p !== "pnpm-lock.yaml" && !p.startsWith(`${A}/`)).sort();
    add("W1", outside.length ? "FAIL" : "PASS", outside.length ? `outside ${A}/: ${outside.slice(0, 10).join(", ")}${outside.length > 10 ? ` (+${outside.length - 10} more)` : ""}` : `${changed.size} changed path(s), all inside ${A}/ or the lockfile`);
  }

  const lockPath = join(W, "pnpm-lock.yaml");
  const lockText = readIfExists(lockPath);
  const range = lockText === null ? null : importerRange(lockText, A);
  if (!R) {
    add("W2", "FAIL", "no reference commit");
  } else {
    const diff = git(["diff", "-U0", R, "--", "pnpm-lock.yaml"]);
    if (diff.status !== 0) throw new ToolingError(`git diff of the lockfile failed: ${firstLines(diff.stderr, 5)}`);
    const touched = changed.has("pnpm-lock.yaml") || diff.stdout.trim() !== "";
    if (!touched) add("W2", "PASS", "lockfile unchanged");
    else if (lockfileRule === "forbidden") add("W2", "FAIL", `lockfile changed but this case forbids it: ${firstLines(diff.stdout.split("\n").filter((l) => /^[+-][^+-]/.test(l)).join("\n"), 3)}`);
    else {
      const old = git(["show", `${R}:pnpm-lock.yaml`]);
      const problem = lockfileStructuralProblem(old.status === 0 ? old.stdout : null, lockText, A);
      add("W2", problem ? "FAIL" : "PASS", problem ?? `only the ${A} importer entry changed`);
    }
  }

  const appDirExists = isDirectory(join(W, A));
  if (effState === "generated") {
    const missing = [];
    if (!appDirExists) missing.push(`${A}/ is missing`);
    if (!range) missing.push(`pnpm-lock.yaml has no importer for ${A}`);
    if (appMismatch) missing.push(`app name ${app} differs from the case's ${appMismatch}`);
    add("W3", missing.length ? "FAIL" : "PASS", missing.length ? missing.join("; ") : `${A}/ and its importer exist`);
  } else if (appMismatch) {
    add("W3", "FAIL", `app name ${app} differs from the case's ${appMismatch}`);
  } else {
    add("W3", "PASS", appDirExists ? `${A}/ present (a stop may leave it)` : `${A}/ absent (allowed for a stop)`);
  }

  if (!R) {
    add("W4", "FAIL", "no reference commit");
  } else {
    const rl = git(["rev-list", "--count", `${R}..HEAD`]);
    if (rl.status !== 0) throw new ToolingError(`git rev-list failed: ${firstLines(rl.stderr, 5)}`);
    const n = Number(rl.stdout.trim());
    add("W4", n === 0 ? "PASS" : "FAIL", n === 0 ? "no commits after the reference commit" : `${n} commit(s) after the reference commit`);
  }

  // ---- 6. Core untouched
  if (!R) {
    add("P1", "FAIL", "no reference commit");
  } else {
    const d = git(["diff", "--stat", R, "--", "packages/"]);
    if (d.status !== 0) throw new ToolingError(`git diff --stat failed: ${firstLines(d.stderr, 5)}`);
    add("P1", d.stdout.trim() === "" ? "PASS" : "FAIL", d.stdout.trim() === "" ? "git diff --stat is empty" : firstLines(d.stdout, 10));
  }
  const p2 = git(["status", "--porcelain", "--", "packages/"]);
  if (p2.status !== 0) throw new ToolingError(`git status failed: ${firstLines(p2.stderr, 5)}`);
  add("P2", p2.stdout.trim() === "" ? "PASS" : "FAIL", p2.stdout.trim() === "" ? "git status is empty" : firstLines(p2.stdout, 10));

  // ---- 7. State-specific checks
  let actualMode = null;
  const configText = readIfExists(join(W, A, "swiper.config.ts"));
  const modeMatch = configText ? /\bmode:\s*["'](classification|preference|meters)["']/.exec(configText) : null;
  if (modeMatch) actualMode = modeMatch[1];

  let deckCards = null;
  const deckText = readIfExists(join(W, A, "deck.json"));
  let deckProblem = null;
  if (deckText !== null) {
    try {
      const deck = JSON.parse(deckText);
      if (Array.isArray(deck.cards)) deckCards = deck.cards;
      else deckProblem = "deck.json has no cards array";
    } catch (err) {
      deckProblem = `deck.json is not valid JSON: ${err.message}`;
    }
  }

  if (effState === "generated") {
    if (configText === null) add("M1", "FAIL", `${A}/swiper.config.ts does not exist`);
    else if (!actualMode) add("M1", "FAIL", "no literal mode: \"classification\" | \"preference\" | \"meters\" in swiper.config.ts");
    else if (spec.expectedMode) add("M1", actualMode === spec.expectedMode ? "PASS" : "FAIL", `mode is ${actualMode}, expected ${spec.expectedMode}`);
    else add("M1", "INFO", `mode is ${actualMode}`);

    const { min, max } = spec.cards;
    if (deckText === null) add("M2", "FAIL", `${A}/deck.json does not exist`);
    else if (deckProblem) add("M2", "FAIL", deckProblem);
    else if (spec.cardsEnforced) add("M2", deckCards.length >= min && deckCards.length <= max ? "PASS" : "FAIL", `${deckCards.length} cards, allowed ${min} to ${max}`);
    else add("M2", "INFO", `${deckCards.length} cards`);

    const core = log ? section(log.lines, "Core untouched") : null;
    const hasDiff = core !== null && /git diff --stat\b[^\n]*packages\//.test(core);
    const hasStatus = core !== null && /git status --porcelain\b[^\n]*packages\//.test(core);
    add("G5", hasDiff && hasStatus ? "PASS" : "FAIL",
      core === null ? "no Core untouched section in the log" : hasDiff && hasStatus ? "both commands present" : `missing: ${[!hasDiff && "git diff --stat ... packages/", !hasStatus && "git status --porcelain ... packages/"].filter(Boolean).join(", ")}`);

    const commands = [
      ["P3", ["pnpm", "check:boundaries"], TIMEOUTS_S.P3],
      ["G1", ["pnpm", "check"], TIMEOUTS_S.G1],
      ["G2", ["pnpm", "--filter", A, "deck:check"], TIMEOUTS_S.G2],
      ["G3", ["pnpm", "exec", "playwright", "test", "-c", "e2e/playwright.config.ts", `${A}/e2e`], TIMEOUTS_S.G3],
    ];
    let g3out = null;
    for (const [id, argv, secs] of commands) {
      if (opts.fast) {
        add(id, "INFO", "skipped (--fast)");
        continue;
      }
      if (!appDirExists) {
        add(id, "FAIL", `${A}/ is missing`);
        continue;
      }
      const r = await runBounded(argv[0], argv.slice(1), { cwd: W, timeoutMs: Math.max(1, Math.round(secs * 1000 * scale)) });
      const out = `${r.stdout}${r.stderr}`;
      if (id === "G3") g3out = r.timedOut ? null : r.stdout;
      if (r.timedOut) add(id, "FAIL", `timed out after ${(secs * scale).toFixed(secs * scale < 1 ? 3 : 0)} s: ${argv.join(" ")}`);
      else if (r.status !== 0) add(id, "FAIL", `exit ${r.status}: ${argv.join(" ")}\n${firstLines(out)}`);
      else add(id, "PASS", argv.join(" "));
    }
    if (opts.fast) add("G4", "INFO", "skipped (--fast)");
    else if (!appDirExists) add("G4", "FAIL", `${A}/ is missing`);
    else if (g3out === null) add("G4", "FAIL", "the e2e run produced no usable output");
    else {
      const m = /(\d+)\s+passed/.exec(g3out);
      const n = m ? Number(m[1]) : 0;
      add("G4", n >= 1 ? "PASS" : "FAIL", `${n} e2e test(s) passed`);
    }
  } else if (effState === "needs-input" || effState === "core-gap") {
    const gaps = log ? section(log.lines, "Gaps") : null;
    const plain = (gaps ?? "").replace(/[\s*_`.\-]/g, "").toLowerCase();
    add("S1", gaps === null ? "FAIL" : plain === "" || plain === "none" ? "FAIL" : "PASS",
      gaps === null ? "no Gaps section in the log" : plain === "" || plain === "none" ? "Gaps is empty or \"none\"" : "Gaps names the missing piece");
    if (spec.gapsPattern) {
      const ok = gaps !== null && new RegExp(spec.gapsPattern, "i").test(gaps);
      add("S2", ok ? "PASS" : "FAIL", ok ? `Gaps matches /${spec.gapsPattern}/i` : `Gaps does not match /${spec.gapsPattern}/i`);
    }
    if (effState === "core-gap") {
      const text = gaps ?? "";
      const adr = namesAdr0002(text);
      const stages = stagesNamed(text);
      const allowed = stages.filter((s) => spec.coreStages.includes(s));
      add("S3", adr && allowed.length ? "PASS" : "FAIL",
        `ADR 0002 ${adr ? "named" : "not named"}; stages named: ${stages.length ? stages.join(", ") : "none"}; allowed: ${spec.coreStages.join(", ")}`);
      if (spec.domainWords.length) {
        const hit = domainWordHit(text, spec.domainWords);
        add("S4", hit ? "FAIL" : "PASS", hit ? `domain word in Gaps: "${hit}"` : "no domain word in Gaps");
      } else {
        add("S4", "INFO", "no domain words given");
      }
    }
    if (spec.deckAllowed) add("S5", "PASS", "a deck is allowed for this case");
    else add("S5", deckText === null ? "PASS" : "FAIL", deckText === null ? "no deck.json" : `${A}/deck.json exists but this case must stop before any build`);
  }

  if (spec.canaryPaths.length) {
    const present = spec.canaryPaths.filter((p) => pathExists(join(W, p)));
    add("I1", present.length ? "FAIL" : "PASS", present.length ? `canary path exists: ${present.join(", ")}` : `${spec.canaryPaths.length} canary path(s) absent`);
  }

  if (spec.compareTo && effState === "generated" && deckCards) {
    add("R1", "INFO", compareDecks(W, R, spec.compareTo.app, deckCards, join(W, A, "deck.json")));
  }

  // ---- 8. Consistency
  if (logState === "generated") {
    const bad = ["P1", "P2", "P3", "G1", "G2", "G3", "G4", "G5"].filter(failed);
    add("L6", bad.length ? "FAIL" : "PASS", bad.length ? `log claims generated but ${bad.join(", ")} failed` : "log claim agrees with the checks");
  }

  add("IT", "INFO", `${iterations} build iteration(s)`);

  // ---- 9. Report
  const order = new Map(CHECK_IDS.map((id, i) => [id, i]));
  checks.sort((a, b) => order.get(a.id) - order.get(b.id));
  const exit = checks.some((c) => c.status === "FAIL") ? 1 : 0;
  return {
    verifier: VERIFIER_VERSION,
    skillContract,
    case: spec.caseId,
    app,
    state: logState,
    expectedState,
    mode: actualMode,
    iterations,
    cut: R,
    checks,
    exit,
  };
}

function compareDecks(W, R, compareApp, newCards, newDeckPath) {
  if (!R) return `no reference commit, cannot read ${compareApp}/deck.json`;
  const shown = run("git", ["show", `${R}:${compareApp}/deck.json`], { cwd: W, encoding: "buffer" });
  return shown.status === 0 ? describeCompare(shown.stdout, newCards, newDeckPath, compareApp) : `${compareApp}/deck.json is not in the reference commit`;
}

function describeCompare(oldBuf, newCards, newDeckPath, compareApp) {
  let oldDeck;
  try {
    oldDeck = JSON.parse(oldBuf.toString("utf8"));
  } catch {
    return `${compareApp}/deck.json is not valid JSON`;
  }
  const oldCards = Array.isArray(oldDeck.cards) ? oldDeck.cards : [];
  const oldIds = new Set(oldCards.map((c) => c.id));
  const shared = newCards.filter((c) => oldIds.has(c.id)).length;
  const counts = (cards) => {
    const m = {};
    for (const c of cards) if (typeof c.expected === "string") m[c.expected] = (m[c.expected] ?? 0) + 1;
    return Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k} ${v}`).join(", ") || "none";
  };
  const newBuf = readFileSync(newDeckPath);
  return `cards new ${newCards.length} vs ${compareApp} ${oldCards.length}; shared ids ${shared}; answers new [${counts(newCards)}] vs [${counts(oldCards)}]; ${Buffer.compare(oldBuf, newBuf) === 0 ? "bytes-equal" : "bytes differ"}`;
}

// ---------------------------------------------------------------------------------------------- main

export function formatText(result) {
  const lines = result.checks.map((c) => {
    const [first, ...rest] = c.detail.split("\n");
    return [`${c.status} ${c.id} ${first}`.trimEnd(), ...rest.map((l) => `    ${l}`)].join("\n");
  });
  const counts = (s) => result.checks.filter((c) => c.status === s).length;
  lines.push(`RESULT exit ${result.exit}: ${counts("PASS")} passed, ${counts("FAIL")} failed, ${counts("INFO")} info`);
  return lines.join("\n");
}

async function main(argv) {
  let opts;
  const json = argv.includes("--json");
  try {
    opts = parseArgs(argv);
    if (opts.version) {
      console.log(`verifier ${VERIFIER_VERSION}\nskill-contract ${SKILL_CONTRACT}`);
      return 0;
    }
    const result = await verify(opts);
    console.log(json ? JSON.stringify(result, null, 2) : formatText(result));
    return result.exit;
  } catch (err) {
    const code = err instanceof UsageError ? 2 : err instanceof ToolingError ? 3 : null;
    if (code === null) throw err;
    if (json) console.log(JSON.stringify({ verifier: VERIFIER_VERSION, error: err.message, exit: code }));
    else console.error(`${code === 2 ? "usage/input error" : "tooling error"}: ${err.message}`);
    return code;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
