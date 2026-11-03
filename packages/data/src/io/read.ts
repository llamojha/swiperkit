import type { Input } from "@swiperkit/schema";
import type { DataError } from "../errors.js";
import type { ReadItem } from "../records.js";
import { resolveInsideApp } from "./paths.js";
import { readCsvRecords } from "./read-csv.js";
import { readJsonRecords } from "./read-json.js";
import { readNdjson } from "./read-ndjson.js";
import { MAX_BUFFERED_BYTES } from "./text.js";

/**
 * Reads one configured input in file order, yielding records, malformed jsonl lines, or a single
 * final error that ends the stream. Never throws (Req 19.2). `appDir` is the app folder: the
 * configured path is resolved against it and must stay inside it. jsonl is streamed; json and
 * csv are read whole and limited to 512 MiB.
 */
export async function* readRecords(input: Input, appDir: string): AsyncGenerator<ReadItem> {
  try {
    const resolved = await resolveInsideApp(appDir, input.path);
    if (!resolved.ok) {
      yield { error: resolved.error };
      return;
    }
    const { realPath, size } = resolved.value;

    if (input.format === "jsonl") {
      yield* readNdjson(realPath, input);
      return;
    }
    if (size > MAX_BUFFERED_BYTES) {
      yield {
        error: {
          code: "input-too-large",
          message: `Input "${input.path}" is larger than 512 MiB; use format "jsonl" for large inputs.`,
        },
      };
      return;
    }
    const read = input.format === "json" ? await readJsonRecords(realPath, input) : await readCsvRecords(realPath, input);
    if (!read.ok) {
      yield { error: read.error };
      return;
    }
    for (const record of read.value) yield record;
  } catch {
    const error: DataError = {
      code: "input-not-found",
      message: `Input file "${input.path}" does not exist or cannot be read.`,
    };
    yield { error };
  }
}
