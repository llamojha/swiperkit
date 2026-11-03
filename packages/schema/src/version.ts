import { z } from "zod";
import { addCustomIssue } from "./primitives.js";

/** Version of the schema contract. Pre-1.0, a minor bump is breaking. */
export const SCHEMA_VERSION = "0.1.0" as const;

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseVersion(v: string): [number, number, number] | undefined {
  const m = SEMVER.exec(v);
  if (m === null) return undefined;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Whether a file declaring schema version `v` can be read by `current`.
 * Major 0: same major and minor, any patch. Major >= 1: same major and a minor
 * less than or equal to the current minor.
 */
export function isCompatibleVersion(v: string, current: string = SCHEMA_VERSION): boolean {
  const candidate = parseVersion(v);
  const target = parseVersion(current);
  if (candidate === undefined || target === undefined) return false;
  const [cMajor, cMinor] = candidate;
  const [tMajor, tMinor] = target;
  if (cMajor !== tMajor) return false;
  return tMajor === 0 ? cMinor === tMinor : cMinor <= tMinor;
}

export const SchemaVersionSchema: z.ZodType<string> = z.string().superRefine((v, ctx) => {
  if (!isCompatibleVersion(v)) {
    addCustomIssue(
      ctx,
      "unsupported-schema-version",
      `Schema version "${v}" is not supported; this build reads ${SCHEMA_VERSION}.`,
    );
  }
});
