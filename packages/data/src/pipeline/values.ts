import { err, ok, resolvePath } from "@swiperkit/core";
import type { Result } from "@swiperkit/core";
import { FieldPathSchema } from "@swiperkit/schema";
import type { JsonPrimitive, TraitSource, ValueSource } from "@swiperkit/schema";
import type { DataError } from "../errors.js";

/** A template split into literal text and `{path}` placeholders. */
export type TemplatePart = string | { path: string };

/** A value source with its template parsed once per build (Req 2.3). */
export type CompiledSource =
  | { kind: "path"; path: string }
  | { kind: "template"; parts: readonly TemplatePart[] }
  | { kind: "const"; value: JsonPrimitive };

type ConfigPath = readonly (string | number)[];

function invalidTemplate(template: string, reason: string, path: ConfigPath): DataError {
  return {
    code: "invalid-template",
    message: `Template "${template}" ${reason}.`,
    path: [...path],
  };
}

/**
 * Parses `{path}` placeholders. `{{` and `}}` are literal braces. A placeholder that is not a
 * valid field path, a lone `{` or a lone `}` fails with `invalid-template` at `configPath`.
 */
export function compileTemplate(template: string, configPath: ConfigPath): Result<TemplatePart[], DataError> {
  const parts: TemplatePart[] = [];
  let literal = "";
  let i = 0;
  while (i < template.length) {
    const ch = template[i] as string;
    if (ch === "{") {
      if (template[i + 1] === "{") {
        literal += "{";
        i += 2;
        continue;
      }
      const close = template.indexOf("}", i + 1);
      if (close === -1) return err(invalidTemplate(template, 'has a "{" without a closing "}"', configPath));
      const path = template.slice(i + 1, close);
      if (!FieldPathSchema.safeParse(path).success) {
        return err(invalidTemplate(template, `has placeholder "{${path}}" that is not a valid field path`, configPath));
      }
      if (literal !== "") parts.push(literal);
      literal = "";
      parts.push({ path });
      i = close + 1;
    } else if (ch === "}") {
      if (template[i + 1] !== "}") return err(invalidTemplate(template, 'has a "}" without an opening "{"', configPath));
      literal += "}";
      i += 2;
    } else {
      literal += ch;
      i += 1;
    }
  }
  if (literal !== "") parts.push(literal);
  return ok(parts);
}

/** Compiles a value source. `configPath` is the source's own config path; a template error points inside it. */
export function compileSource(source: ValueSource, configPath: ConfigPath): Result<CompiledSource, DataError> {
  if (typeof source === "string") return ok({ kind: "path", path: source });
  if ("template" in source) {
    const parts = compileTemplate(source.template, [...configPath, "template"]);
    return parts.ok ? ok({ kind: "template", parts: parts.value }) : parts;
  }
  return ok({ kind: "const", value: source.const });
}

/** A string (trimmed) or finite number (`String(n)`) becomes text; anything else, or empty text, is missing (Req 7.4, 7.5). */
export function toText(value: unknown): string | undefined {
  let text: string;
  if (typeof value === "string") text = value.trim();
  else if (typeof value === "number" && Number.isFinite(value)) text = String(value);
  else return undefined;
  return text === "" ? undefined : text;
}

/** Fills a template. Any placeholder without text makes the whole value missing (Req 7.2). */
export function renderTemplate(parts: readonly TemplatePart[], record: unknown): string | undefined {
  let out = "";
  for (const part of parts) {
    if (typeof part === "string") {
      out += part;
    } else {
      const text = toText(resolvePath(record, part.path));
      if (text === undefined) return undefined;
      out += text;
    }
  }
  return out;
}

function resolveValue(source: CompiledSource, record: unknown): unknown {
  switch (source.kind) {
    case "path":
      return resolvePath(record, source.path);
    case "template":
      return renderTemplate(source.parts, record);
    case "const":
      return source.value;
  }
}

/** Text of a value source over a raw record, or `undefined` when missing (Req 7.1-7.5). */
export function resolveText(source: CompiledSource, record: unknown): string | undefined {
  return toText(resolveValue(source, record));
}

/** A `meta` value keeps its primitive type: trimmed non-empty string, finite number or boolean (Req 7.6). */
export function resolveMeta(source: CompiledSource, record: unknown): string | number | boolean | undefined {
  const value = resolveValue(source, record);
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  return toText(value);
}

/** Rounds to 4 decimal places and normalises `-0` to `0` (Req 8.4). */
export function round4(weight: number): number {
  const rounded = Math.round(weight * 10000) / 10000;
  return rounded === 0 ? 0 : rounded;
}

function finiteAt(record: unknown, path: string): number | undefined {
  const value = resolvePath(record, path);
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/**
 * A trait weight from a trait source; `undefined` omits the trait (Req 8.1-8.8). Total and pure:
 * every failure is `undefined`, nothing throws. The value `v` is the field, `a - b` or the mean
 * (sum in declared order), then `w = clamp01((v - from) / (to - from))`, rounded by `round4`.
 */
export function resolveTrait(source: TraitSource, record: unknown): number | undefined {
  if ("const" in source) return round4(source.const);
  const paths = "field" in source ? [source.field] : source.fields;
  const values: number[] = [];
  for (const path of paths) {
    const value = finiteAt(record, path);
    if (value === undefined) return undefined;
    values.push(value);
  }
  let v: number;
  if ("field" in source) {
    v = values[0] as number;
  } else if (source.combine === "difference") {
    v = (values[0] as number) - (values[1] as number);
  } else {
    let sum = 0;
    for (const value of values) sum += value; // declared order: bit-identical across runs
    v = sum / values.length;
  }
  return scaleWeight(v, source.scale);
}

function scaleWeight(v: number, [from, to]: readonly [number, number]): number | undefined {
  if (!Number.isFinite(v)) return undefined;
  const w = (v - from) / (to - from);
  if (!Number.isFinite(w)) return undefined;
  return round4(Math.min(1, Math.max(0, w)));
}
