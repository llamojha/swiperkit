import type { DataError } from "./errors.js";

/** One value read from an input, before mapping. `index` is zero-based; `line` is one-based (jsonl only). */
export type SourceRecord = { index: number; line?: number; value: unknown };

/** A jsonl line that is not valid JSON. It still consumes a record index and is dropped by the collector. */
export type MalformedLine = { malformed: { index: number; line: number } };

/** What a reader yields: a record, a malformed line, or a final error that ends the stream. */
export type ReadItem = SourceRecord | MalformedLine | { error: DataError };
