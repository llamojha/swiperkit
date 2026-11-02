import { stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { err, ok } from "@swiperkit/core";
import type { Result } from "@swiperkit/core";
import { formatPath } from "@swiperkit/schema";
import { buildDeck } from "./build-deck.js";
import type { DataError } from "./errors.js";
import { checkFiles, writeAtomically } from "./io/write.js";
import type { OutputFile } from "./io/write.js";
import type { BuildOutput } from "./pipeline/build.js";

export type CliIo = { stdout(line: string): void; stderr(line: string): void; cwd: string };

export type CliArgs =
  | { command: "help" }
  | { command: "build"; cwd?: string; config?: string; out?: string; report?: string; check: boolean; quiet: boolean };

export const USAGE = [
  "Usage: swiperkit-deck build [--cwd <dir>] [--config <file>] [--out <file>] [--report <file>] [--check] [--quiet]",
  "       swiperkit-deck --help",
  "",
  "  --cwd <dir>      app folder; input paths resolve against it (default: current directory)",
  "  --config <file>  config file inside --cwd (default: first of swiper.config.ts, .mts, .mjs, .js)",
  "  --out <file>     deck output inside --cwd (default: deck.json)",
  "  --report <file>  report output inside --cwd (default: deck.report.json)",
  "  --check          build in memory, write nothing, compare with the existing files",
  "  --quiet          hide the summary and warnings (errors are always shown)",
  "",
  "Exit codes: 0 success, 1 build error, 2 usage error, 3 --check found a missing or different file.",
];

const CONFIG_CANDIDATES = ["swiper.config.ts", "swiper.config.mts", "swiper.config.mjs", "swiper.config.js"];
const VALUE_OPTIONS = ["--cwd", "--config", "--out", "--report"] as const;
type ValueOption = (typeof VALUE_OPTIONS)[number];

const usage = (message: string): Result<CliArgs, DataError> => err({ code: "usage", message });

/** Parses `argv` (without the node and script entries). Pure; never throws (Req 18.1, 18.4). */
export function parseArgs(argv: readonly string[]): Result<CliArgs, DataError> {
  if (argv.length === 0) return usage("Missing command; expected `build`. Run with --help for usage.");
  if (argv.includes("--help")) return ok({ command: "help" });
  const [command, ...rest] = argv;
  if (command !== "build") return usage(`Unknown command "${command}"; expected \`build\`.`);

  const values: Partial<Record<ValueOption, string>> = {};
  let check = false;
  let quiet = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i] as string;
    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    if (name === "--check" || name === "--quiet") {
      if (eq !== -1) return usage(`Option ${name} does not take a value.`);
      if (name === "--check") check = true;
      else quiet = true;
      continue;
    }
    if (!(VALUE_OPTIONS as readonly string[]).includes(name)) return usage(`Unknown option "${arg}".`);
    let value: string | undefined;
    if (eq !== -1) value = arg.slice(eq + 1);
    else {
      value = rest[i + 1];
      if (value !== undefined && !value.startsWith("--")) i += 1;
      else value = undefined;
    }
    if (value === undefined || value === "") return usage(`Option ${name} needs a value.`);
    values[name as ValueOption] = value;
  }
  return ok({
    command: "build",
    check,
    quiet,
    ...(values["--cwd"] === undefined ? {} : { cwd: values["--cwd"] }),
    ...(values["--config"] === undefined ? {} : { config: values["--config"] }),
    ...(values["--out"] === undefined ? {} : { out: values["--out"] }),
    ...(values["--report"] === undefined ? {} : { report: values["--report"] }),
  });
}

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** Display name of a path inside the app folder: relative, forward slashes, never absolute (Req 19.3). */
const display = (root: string, path: string): string => relative(root, path).split(sep).join("/");

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function loadConfig(root: string, path: string): Promise<Result<unknown, DataError>> {
  const name = display(root, path);
  try {
    const mod: unknown = await import(pathToFileURL(path).href);
    const exports = (typeof mod === "object" && mod !== null ? mod : {}) as Record<string, unknown>;
    const config = exports["default"] ?? exports["config"];
    if (config === undefined) {
      return err({
        code: "config-load-failed",
        message: `Config file "${name}" has neither a default export nor a \`config\` export.`,
      });
    }
    return ok(config);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return err({
      code: "config-load-failed",
      message: `Config file "${name}" could not be loaded: ${reason.split(root).join(".")}`,
    });
  }
}

function errorLine(error: DataError): string {
  const where = error.path === undefined || error.path.length === 0 ? "" : formatPath(error.path);
  const prefix = where === "" ? "" : `${where}: `;
  const message = prefix !== "" && error.message.startsWith(prefix) ? error.message.slice(prefix.length) : error.message;
  return `error ${error.code}${where === "" ? "" : ` at ${where}`}: ${message}`;
}

function summaryLines(out: string, reportName: string, value: BuildOutput): string[] {
  const { counts } = value.report.deck;
  const lines = [
    `${out}: ${counts.selected} cards (${counts.read} read, ${counts.filteredOut} filtered out, ${counts.dropped} dropped, ${counts.candidates} candidates)`,
    `${reportName}: ${value.report.warnings.length} warnings`,
    ...value.report.warnings.map((w) => `warning ${w.code}: ${w.message}`),
  ];
  return lines;
}

/**
 * Runs the CLI against `argv` (without node and script) and returns the exit code (Req 18.7):
 * 0 built or matched, 1 build error, 2 usage error, 3 `--check` found a missing or different file.
 * Never throws.
 */
export async function runCli(argv: readonly string[], io: CliIo): Promise<0 | 1 | 2 | 3> {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    io.stderr(errorLine(parsed.error));
    return 2;
  }
  const args = parsed.value;
  if (args.command === "help") {
    for (const line of USAGE) io.stdout(line);
    return 0;
  }

  const root = resolve(io.cwd, args.cwd ?? ".");
  const outPath = resolve(root, args.out ?? "deck.json");
  const reportPath = resolve(root, args.report ?? "deck.report.json");
  const explicitConfig = args.config === undefined ? undefined : resolve(root, args.config);
  for (const [option, path] of [
    ["--config", explicitConfig],
    ["--out", outPath],
    ["--report", reportPath],
  ] as const) {
    if (path !== undefined && !isInside(root, path)) {
      io.stderr(errorLine({ code: "usage", message: `Option ${option} must point inside the app folder (--cwd).` }));
      return 2;
    }
  }
  if (outPath === reportPath) {
    io.stderr(errorLine({ code: "usage", message: "Options --out and --report must name different files." }));
    return 2;
  }

  let configPath = explicitConfig;
  if (configPath === undefined) {
    for (const candidate of CONFIG_CANDIDATES) {
      if (await isFile(resolve(root, candidate))) {
        configPath = resolve(root, candidate);
        break;
      }
    }
  }
  if (configPath === undefined || !(await isFile(configPath))) {
    const where = configPath === undefined ? CONFIG_CANDIDATES.join(", ") : display(root, configPath);
    io.stderr(errorLine({ code: "config-not-found", message: `No config file found (looked for ${where}).` }));
    return 1;
  }

  const config = await loadConfig(root, configPath);
  if (!config.ok) {
    io.stderr(errorLine(config.error));
    return 1;
  }
  const built = await buildDeck({ config: config.value, appDir: root });
  if (!built.ok) {
    for (const error of built.errors) io.stderr(errorLine(error));
    return 1;
  }

  const outName = display(root, outPath);
  const reportName = display(root, reportPath);
  const files: OutputFile[] = [
    { name: outName, path: outPath, content: built.value.deckJson },
    { name: reportName, path: reportPath, content: built.value.reportJson },
  ];

  if (args.check) {
    const outcomes = await checkFiles(files);
    const stale = outcomes.filter((o) => o.state !== "same");
    for (const o of stale) {
      const what = o.state === "missing" ? "is missing" : "differs from a fresh build";
      io.stderr(`check: ${o.name} ${what}; run pnpm deck:build`);
    }
    if (stale.length > 0) return 3;
    if (!args.quiet) for (const line of summaryLines(outName, reportName, built.value)) io.stdout(line);
    return 0;
  }

  const written = await writeAtomically(files, process.pid);
  if (!written.ok) {
    io.stderr(errorLine(written.error));
    return 1;
  }
  if (!args.quiet) for (const line of summaryLines(outName, reportName, built.value)) io.stdout(line);
  return 0;
}

/** Process entry used by `bin/swiperkit-deck.ts`: wires stdio and sets the exit code. */
export async function main(): Promise<void> {
  const code = await runCli(process.argv.slice(2), {
    stdout: (line) => void process.stdout.write(`${line}\n`),
    stderr: (line) => void process.stderr.write(`${line}\n`),
    cwd: process.cwd(),
  });
  process.exitCode = code;
}
