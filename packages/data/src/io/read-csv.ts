import { readFile } from "node:fs/promises";
import { err, ok } from "@swiperkit/core";
import type { Result } from "@swiperkit/core";
import type { Input, JsonValue } from "@swiperkit/schema";
import type { DataError } from "../errors.js";
import type { SourceRecord } from "../records.js";
import { decodeUtf8 } from "./text.js";

type Row = { cells: string[]; line: number };
type Scanned = Row | { error: DataError };

const NUMBER_CELL = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/;

function parseError(message: string, line: number): { error: DataError } {
  return { error: { code: "csv-parse-error", message: `${message} (line ${line}).`, details: { line } } };
}

function countLineBreaks(text: string): number {
  let count = 0;
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) count += 1;
  return count;
}

/**
 * Splits RFC 4180 text into rows: comma delimiter, quoted fields with `""` escapes that may
 * span line breaks, LF or CRLF record ends. Fully blank lines are skipped. A quote inside an
 * unquoted field is literal; anything but a delimiter after a closing quote is an error.
 */
function* scanRows(text: string): Generator<Scanned> {
  const end = text.length;
  let i = 0;
  let line = 1;
  while (i < end) {
    if (text[i] === "\n") {
      i += 1;
      line += 1;
      continue;
    }
    if (text[i] === "\r" && text[i + 1] === "\n") {
      i += 2;
      line += 1;
      continue;
    }
    const startLine = line;
    const cells: string[] = [];
    for (;;) {
      let field = "";
      if (text[i] === '"') {
        const openLine = line;
        i += 1;
        for (;;) {
          const quote = text.indexOf('"', i);
          if (quote === -1) {
            yield parseError("Quoted field is not closed before the end of the file", openLine);
            return;
          }
          const chunk = text.slice(i, quote);
          line += countLineBreaks(chunk);
          field += chunk;
          if (text[quote + 1] === '"') {
            field += '"';
            i = quote + 2;
          } else {
            i = quote + 1;
            break;
          }
        }
        const next = text[i];
        if (next !== undefined && next !== "," && next !== "\n" && !(next === "\r" && text[i + 1] === "\n")) {
          yield parseError("Unexpected character after the closing quote of a field", line);
          return;
        }
      } else {
        let j = i;
        while (j < end && text[j] !== "," && text[j] !== "\n") j += 1;
        field = text.slice(i, j);
        if (text[j] === "\n" && field.endsWith("\r")) field = field.slice(0, -1);
        i = j;
      }
      cells.push(field);
      if (i >= end) break;
      if (text[i] === ",") {
        i += 1;
        continue;
      }
      i += text[i] === "\r" ? 2 : 1;
      line += 1;
      break;
    }
    yield { cells, line: startLine };
  }
}

/** Defines an own data property, so a header named `__proto__` can never touch the prototype. */
function setOwn(target: Record<string, JsonValue>, key: string, value: JsonValue): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

function typeCell(cell: string): JsonValue {
  if (!NUMBER_CELL.test(cell)) return cell;
  const value = Number(cell);
  if (!Number.isFinite(value)) return cell;
  const plainInteger = !cell.includes(".") && !/[eE]/.test(cell);
  if (plainInteger && !Number.isSafeInteger(value)) return cell;
  return value === 0 ? 0 : value; // "-0" and "0.0" both store 0
}

function setNested(record: Record<string, JsonValue>, segments: readonly string[], value: JsonValue): void {
  let target = record;
  for (const segment of segments.slice(0, -1)) {
    const existing = Object.hasOwn(target, segment) ? target[segment] : undefined;
    if (typeof existing === "object" && existing !== null && !Array.isArray(existing)) {
      target = existing;
    } else {
      const child: Record<string, JsonValue> = {};
      setOwn(target, segment, child);
      target = child;
    }
  }
  setOwn(target, segments[segments.length - 1] as string, value);
}

/**
 * Parses CSV text into records keyed by the header row (Req 6.1-6.6). Dotted headers become
 * nested objects, empty cells are omitted, and numeric-looking cells become numbers. A column
 * with an empty header name is ignored. Does not strip a byte-order mark: `readRecords` does.
 */
export function parseCsv(text: string): Result<Record<string, JsonValue>[], DataError> {
  let headers: (string[] | null)[] | undefined;
  const records: Record<string, JsonValue>[] = [];

  for (const scanned of scanRows(text)) {
    if ("error" in scanned) return err(scanned.error);
    const { cells, line } = scanned;

    if (headers === undefined) {
      const conflict = (message: string) =>
        err<DataError>({ code: "csv-header-conflict", message: `${message} (line ${line}).`, details: { line } });
      const full = new Set<string>();
      const prefixes = new Set<string>();
      headers = [];
      for (const name of cells) {
        if (name === "") {
          headers.push(null);
          continue;
        }
        const segments = name.split(".");
        if (segments.some((s) => s === "")) {
          return err(parseError(`Header "${name}" has an empty name segment`, line).error);
        }
        if (full.has(name)) return conflict(`Duplicate header "${name}"`);
        if (prefixes.has(name)) return conflict(`Header "${name}" is also the parent of a dotted header`);
        for (let n = 1; n < segments.length; n++) {
          const parent = segments.slice(0, n).join(".");
          if (full.has(parent)) return conflict(`Header "${name}" conflicts with header "${parent}"`);
          prefixes.add(parent);
        }
        full.add(name);
        headers.push(segments);
      }
      continue;
    }

    if (cells.length > headers.length) {
      return err(parseError(`Record has ${cells.length} cells but the header row has ${headers.length}`, line).error);
    }
    const record: Record<string, JsonValue> = {};
    cells.forEach((cell, at) => {
      const segments = headers?.[at];
      if (cell === "" || segments === null || segments === undefined) return;
      setNested(record, segments, typeCell(cell));
    });
    records.push(record);
  }
  return ok(records);
}

/** Reads a CSV file into records in file order (Req 6, 3.6). */
export async function readCsvRecords(
  realPath: string,
  input: Pick<Input, "path">,
): Promise<Result<SourceRecord[], DataError>> {
  let text: string;
  try {
    text = decodeUtf8(await readFile(realPath));
  } catch {
    return err({ code: "input-not-found", message: `Input file "${input.path}" does not exist or cannot be read.` });
  }
  const parsed = parseCsv(text);
  if (!parsed.ok) {
    return err({ ...parsed.error, message: `Input "${input.path}": ${parsed.error.message}` });
  }
  return ok(parsed.value.map((value, index) => ({ index, value })));
}
