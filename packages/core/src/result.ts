import type { JsonValue } from "@swiperkit/schema";

export type EngineErrorCode =
  | "deck-config-mismatch"
  | "unknown-function"
  | "unknown-action"
  | "action-not-allowed"
  | "wrong-phase"
  | "session-complete"
  | "invalid-event"
  | "custom-function-failed"
  | "invalid-selection"
  | "invalid-serialized-state"
  | "stale-session"
  | "unsupported-schema-version"
  | "storage-unavailable";

export type EngineError = {
  code: EngineErrorCode;
  message: string;
  path?: (string | number)[];
  details?: JsonValue;
};

/** Failures are values, not exceptions (Req 15.1). */
export type Result<T, E = EngineError> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function err<E = EngineError>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}
