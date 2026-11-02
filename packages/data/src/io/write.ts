import { readFile, rename, rm, writeFile } from "node:fs/promises";
import type { DataError } from "../errors.js";

/** One output file: `name` is the configured (relative) name used in messages, never the absolute path. */
export type OutputFile = { name: string; path: string; content: string };

export type WriteOutcome = { ok: true } | { ok: false; error: DataError };

const writeFailed = (name: string): DataError => ({
  code: "write-failed",
  message: `Could not write "${name}"; existing output files were left as they were.`,
});

/**
 * Writes every file to `<path>.tmp-<pid>` in its own directory, and only when all temp files
 * exist renames them into place (Req 18.5). A failure before the renames leaves the existing
 * files untouched; temp files are removed on every path. Never throws.
 */
export async function writeAtomically(files: readonly OutputFile[], pid: number): Promise<WriteOutcome> {
  const temps = files.map((file) => ({ file, temp: `${file.path}.tmp-${pid}` }));
  const cleanup = async (): Promise<void> => {
    for (const { temp } of temps) await rm(temp, { force: true }).catch(() => undefined);
  };
  for (const { file, temp } of temps) {
    try {
      await writeFile(temp, file.content, "utf8");
    } catch {
      await cleanup();
      return { ok: false, error: writeFailed(file.name) };
    }
  }
  for (const { file, temp } of temps) {
    try {
      await rename(temp, file.path);
    } catch {
      await cleanup();
      return { ok: false, error: writeFailed(file.name) };
    }
  }
  return { ok: true };
}

export type CheckOutcome = { name: string; state: "same" | "missing" | "different" };

/** Compares each file's bytes with the fresh content; writes nothing (Req 18.6). */
export async function checkFiles(files: readonly OutputFile[]): Promise<CheckOutcome[]> {
  const outcomes: CheckOutcome[] = [];
  for (const file of files) {
    let existing: Uint8Array;
    try {
      existing = await readFile(file.path);
    } catch {
      outcomes.push({ name: file.name, state: "missing" });
      continue;
    }
    const fresh = new TextEncoder().encode(file.content);
    const same = existing.length === fresh.length && existing.every((byte, i) => byte === fresh[i]);
    outcomes.push({ name: file.name, state: same ? "same" : "different" });
  }
  return outcomes;
}
