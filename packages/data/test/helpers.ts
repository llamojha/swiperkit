import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll } from "vitest";
import type { Input } from "@swiperkit/schema";
import { readRecords } from "../src/index.js";
import type { ReadItem } from "../src/index.js";

const created: string[] = [];

afterAll(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A throwaway directory under the OS temp dir, removed after the test file finishes. */
export function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "swiperkit-data-"));
  created.push(dir);
  return dir;
}

/** An app folder holding the given files (relative path -> text or bytes). */
export function makeApp(files: Record<string, string | Uint8Array>): string {
  const dir = makeDir();
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return dir;
}

export async function collect(input: Input, appDir: string): Promise<ReadItem[]> {
  const items: ReadItem[] = [];
  for await (const item of readRecords(input, appDir)) items.push(item);
  return items;
}
