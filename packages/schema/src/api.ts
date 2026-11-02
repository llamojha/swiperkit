import type { z } from "zod";

export type Issue = { code: string; path: (string | number)[]; message: string };
export type ParseResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** `["cards", 2, "id"]` -> `cards[2].id`. The empty (root) path formats as `""`. */
export function formatPath(path: Issue["path"]): string {
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else if (IDENTIFIER.test(seg)) out += out === "" ? seg : `.${seg}`;
    else out += `[${JSON.stringify(seg)}]`;
  }
  return out;
}

function toPath(path: readonly PropertyKey[]): (string | number)[] {
  return path.map((s) => (typeof s === "number" ? s : String(s)));
}

function readCode(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case "invalid_type":
      return "invalid-type";
    case "too_small":
      return "too-small";
    case "too_big":
      return "too-big";
    case "invalid_format":
      return "invalid-format";
    case "unrecognized_keys":
      return "unrecognized-key";
    case "custom": {
      const params: unknown = issue.params;
      if (typeof params === "object" && params !== null && "code" in params) {
        const code = (params as { code: unknown }).code;
        if (typeof code === "string") return code;
      }
      return "invalid-value";
    }
    default:
      return "invalid-value";
  }
}

function flatten(issue: z.core.$ZodIssue): Issue[] {
  if (issue.code === "unrecognized_keys") {
    return issue.keys.map((key) => ({
      code: "unrecognized-key",
      path: [...toPath(issue.path), key],
      message: `Unrecognized key "${key}".`,
    }));
  }
  if (issue.code === "invalid_union") {
    // Report the branch that is closest to matching. When no branch is clearly
    // closest, report one issue at the union itself.
    const branches = issue.errors.map((list) => list.flatMap(flatten));
    const sizes = branches.map((b) => b.length).filter((n) => n > 0);
    const min = Math.min(...sizes);
    const best = branches.filter((b) => b.length === min);
    const only = best[0];
    if (best.length === 1 && only !== undefined) return only;
    return [
      {
        code: "invalid-value",
        path: toPath(issue.path),
        message: "Value does not match any allowed shape.",
      },
    ];
  }
  return [{ code: readCode(issue), path: toPath(issue.path), message: issue.message }];
}

/** Maps Zod issues to `Issue`. Always returns at least one issue. */
export function toIssues(zodIssues: readonly z.core.$ZodIssue[]): Issue[] {
  const issues = zodIssues.flatMap(flatten);
  if (issues.length > 0) return issues;
  return [{ code: "invalid-value", path: [], message: "Invalid input." }];
}

/** Runs `safeParse` and never throws: throwing getters, cycles and deep nesting give `unparseable`. */
export function runParse<S extends z.ZodType>(schema: S, input: unknown): ParseResult<z.output<S>> {
  try {
    const result = schema.safeParse(input);
    if (result.success) return { ok: true, value: result.data };
    return { ok: false, issues: toIssues(result.error.issues) };
  } catch {
    return {
      ok: false,
      issues: [{ code: "unparseable", path: [], message: "Input could not be read." }],
    };
  }
}
