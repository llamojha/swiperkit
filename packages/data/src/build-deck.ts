import { parseAppConfig } from "@swiperkit/schema";
import type { Input } from "@swiperkit/schema";
import type { DataError } from "./errors.js";
import { readRecords } from "./io/read.js";
import { createBuild } from "./pipeline/build.js";
import type { BuildResult } from "./pipeline/build.js";
import type { MalformedLine, SourceRecord } from "./records.js";

/** Feeds one input into `push`; returns the reader's error, if it ended the stream. */
async function stream(
  input: Input,
  appDir: string,
  push: (item: SourceRecord | MalformedLine) => void,
): Promise<DataError | undefined> {
  for await (const item of readRecords(input, appDir)) {
    if ("error" in item) return item.error;
    push(item);
  }
  return undefined;
}

/**
 * Reads the configured inputs from `appDir`, streams them through the collectors and returns the
 * built deck and report. Writes nothing and never throws (Req 3.1, 5.4, 19.2). The config is
 * validated and every template compiled before the first record is read (Req 2.1-2.4).
 */
export async function buildDeck(input: { config: unknown; appDir: string }): Promise<BuildResult> {
  try {
    const created = createBuild(input.config);
    if (!created.ok) return created;
    const session = created.value;
    // createBuild succeeded, so the config parses; the parsed form carries the input descriptors.
    const parsed = parseAppConfig(input.config);
    if (!parsed.ok) return { ok: false, errors: [] };
    const { deck } = parsed.value;

    const deckError = await stream(deck.input, input.appDir, (item) => session.pushRecord(item));
    if (deckError !== undefined) return { ok: false, errors: [deckError] };
    if (deck.catalog !== undefined) {
      const catalogError = await stream(deck.catalog.input, input.appDir, (item) => session.pushCatalogRecord(item));
      if (catalogError !== undefined) return { ok: false, errors: [catalogError] };
    }
    return session.finish();
  } catch {
    return {
      ok: false,
      errors: [{ code: "invalid-config", message: "The build failed unexpectedly while reading the inputs." }],
    };
  }
}
