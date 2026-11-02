import { createReadStream } from "node:fs";
import type { Input } from "@swiperkit/schema";
import type { ReadItem } from "../records.js";
import { stripBom } from "./text.js";

const CHUNK_BYTES = 64 * 1024;

/**
 * Streams a jsonl (NDJSON) file: one JSON value per line, LF or CRLF, blank lines skipped
 * without a record index, bad lines yielded as `malformed` (Req 5.1-5.4). Memory is bounded by
 * the longest line, not by the file. A read failure ends the stream with an `input-not-found` error.
 */
export async function* readNdjson(realPath: string, input: Pick<Input, "path">): AsyncGenerator<ReadItem> {
  const decoder = new TextDecoder("utf-8");
  let pending = "";
  let line = 0;
  let index = 0;
  let first = true;

  function* emit(raw: string): Generator<ReadItem> {
    line += 1;
    const text = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (text.trim() === "") return;
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      yield { malformed: { index: index++, line } };
      return;
    }
    yield { index: index++, line, value };
  }

  const stream = createReadStream(realPath, { highWaterMark: CHUNK_BYTES });
  try {
    for await (const chunk of stream) {
      let text = pending + decoder.decode(chunk, { stream: true });
      if (first && text !== "") {
        text = stripBom(text);
        first = false;
      }
      const lastBreak = text.lastIndexOf("\n");
      if (lastBreak === -1) {
        pending = text;
        continue;
      }
      pending = text.slice(lastBreak + 1);
      for (const raw of text.slice(0, lastBreak).split("\n")) yield* emit(raw);
    }
    pending += decoder.decode();
    if (first) pending = stripBom(pending);
    if (pending !== "") yield* emit(pending);
  } catch {
    stream.destroy();
    yield {
      error: { code: "input-not-found", message: `Input file "${input.path}" does not exist or cannot be read.` },
    };
  }
}
