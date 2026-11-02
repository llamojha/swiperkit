import { readFile } from "node:fs/promises";
import { err, ok, resolvePath } from "@swiperkit/core";
import type { Result } from "@swiperkit/core";
import type { Input } from "@swiperkit/schema";
import type { DataError } from "../errors.js";
import type { SourceRecord } from "../records.js";
import { decodeUtf8 } from "./text.js";

/** Reads a JSON file whose records are the root array or the array at `recordsAt` (Req 4.1-4.3). */
export async function readJsonRecords(
  realPath: string,
  input: Pick<Input, "path" | "recordsAt">,
): Promise<Result<SourceRecord[], DataError>> {
  let text: string;
  try {
    text = decodeUtf8(await readFile(realPath));
  } catch {
    return err({ code: "input-not-found", message: `Input file "${input.path}" does not exist or cannot be read.` });
  }

  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : "parse error";
    return err({ code: "invalid-json", message: `Input "${input.path}" is not valid JSON: ${reason}` });
  }

  const container = input.recordsAt === undefined ? root : resolvePath(root, input.recordsAt);
  if (!Array.isArray(container)) {
    const where = input.recordsAt === undefined ? "at the root" : `at "${input.recordsAt}"`;
    return err({
      code: "records-not-array",
      message: `Input "${input.path}" must hold an array of records ${where}.`,
    });
  }
  const records: SourceRecord[] = container.map((value: unknown, index) => ({ index, value }));
  return ok(records);
}
