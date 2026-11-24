import type { JsonValue } from "@swiperkit/schema";

/** Every way a build can fail. Drops and warnings are report data, not errors. */
export type DataErrorCode =
  | "invalid-config"
  | "invalid-template"
  | "input-outside-app"
  | "input-not-found"
  | "input-too-large"
  | "invalid-json"
  | "records-not-array"
  | "csv-header-conflict"
  | "csv-parse-error"
  | "invalid-deck"
  | "config-not-found"
  | "config-load-failed"
  | "usage"
  | "write-failed";

/** A failure as a value. Messages name config paths and configured file paths, never absolute paths. */
export type DataError = {
  code: DataErrorCode;
  message: string;
  path?: (string | number)[];
  details?: JsonValue;
};

/** Why a record did not become a candidate (other than being filtered out). */
export type DropReason =
  | "not-an-object"
  | "malformed-line"
  | "missing-id"
  | "missing-title"
  | "missing-source-id"
  | "invalid-card"
  | "no-rule-matched"
  | "missing-expected"
  | "unknown-expected"
  | "duplicate-id"
  | "duplicate"
  | "no-traits"
  | "bad-meter-value";

export type WarningCode =
  | "shortfall"
  | "image-without-alt"
  | "tags-truncated"
  | "deck-size-outside-recommended"
  | "unbalanced-answers";
