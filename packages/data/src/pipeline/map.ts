import { err, ok, resolvePath } from "@swiperkit/core";
import type { Result } from "@swiperkit/core";
import { CardSchema, CatalogItemSchema, formatPath } from "@swiperkit/schema";
import type { Card, CardMap, CatalogItem, CatalogMap, TraitSource, ValueSource } from "@swiperkit/schema";
import type { DataError, DropReason, WarningCode } from "../errors.js";
import { compileSource, resolveMeta, resolveText, resolveTrait, toText } from "./values.js";
import type { CompiledSource } from "./values.js";

/** Most tags a card keeps; more are cut and counted as `tags-truncated` (Req 11.2). */
export const MAX_TAGS = 32;

type ConfigPath = readonly (string | number)[];
type CompiledImage = { src: CompiledSource; alt: CompiledSource | "decorative" };

type CompiledCommon = {
  id: string;
  title: CompiledSource;
  description?: CompiledSource;
  image?: CompiledImage;
  traits: readonly (readonly [string, TraitSource])[];
  source: { dataset: string; idField: string; url?: CompiledSource };
};

/** A card map with every template parsed (Req 2.3). */
export type CompiledCardMap = CompiledCommon & {
  explanation?: CompiledSource;
  glyph?: CompiledSource;
  category?: CompiledSource;
  tags?: string;
  meta: readonly (readonly [string, CompiledSource])[];
  expected?: CompiledSource;
  /** Meters mode: per action, per meter, the field path or constant that gives the amount (declared order). */
  meters?: readonly (readonly [string, readonly (readonly [string, MeterSource])[]])[];
  /** Meters mode: per action, the source of its lesson line. */
  lessons?: readonly (readonly [string, CompiledSource])[];
};

export type MeterSource = { path: string } | { const: number };

/** A catalog map with every template parsed. */
export type CompiledCatalogMap = CompiledCommon;

export type MapOutcome<T> =
  | { ok: true; item: T; warnings: WarningCode[] }
  | { ok: false; reason: DropReason; sourceId?: string; path?: string };

function drop(reason: DropReason, sourceId: string | undefined, path?: string): MapOutcome<never> {
  return {
    ok: false,
    reason,
    ...(sourceId === undefined ? {} : { sourceId }),
    ...(path === undefined ? {} : { path }),
  };
}

// ---------------------------------------------------------------------------------------------
// Compile
// ---------------------------------------------------------------------------------------------

class Compiler {
  readonly errors: DataError[] = [];

  source(source: ValueSource, path: ConfigPath): CompiledSource | undefined {
    const compiled = compileSource(source, path);
    if (compiled.ok) return compiled.value;
    this.errors.push(compiled.error);
    return undefined;
  }

  optional(source: ValueSource | undefined, path: ConfigPath): CompiledSource | undefined {
    return source === undefined ? undefined : this.source(source, path);
  }
}

function isDecorative(alt: ValueSource): boolean {
  return typeof alt === "object" && "const" in alt && alt.const === "";
}

function compileCommon(map: CatalogMap | CardMap, base: ConfigPath, c: Compiler): CompiledCommon | undefined {
  const title = c.source(map.title, [...base, "title"]);
  const description = c.optional(map.description, [...base, "description"]);
  const url = c.optional(map.source.url, [...base, "source", "url"]);

  let image: CompiledImage | undefined;
  if (map.image !== undefined) {
    if (typeof map.image === "object" && "src" in map.image) {
      const src = c.source(map.image.src, [...base, "image", "src"]);
      const alt = isDecorative(map.image.alt) ? "decorative" : c.source(map.image.alt, [...base, "image", "alt"]);
      if (src !== undefined && alt !== undefined) image = { src, alt };
    } else {
      const src = c.source(map.image, [...base, "image"]); // shorthand: decorative image
      if (src !== undefined) image = { src, alt: "decorative" };
    }
  }

  if (title === undefined) return undefined;
  return {
    id: map.id,
    title,
    ...(description === undefined ? {} : { description }),
    ...(image === undefined ? {} : { image }),
    traits: Object.entries(map.traits ?? {}),
    source: {
      dataset: map.source.dataset,
      idField: map.source.idField,
      ...(url === undefined ? {} : { url }),
    },
  };
}

/**
 * Parses every template of a card map once. `base` is the map's config path (for example
 * `["deck", "map"]`); a bad template fails with `invalid-template` at its own path. With
 * `expectedFromCard` false the `expected` source is ignored (Req 11.1).
 */
export function compileCardMap(
  map: CardMap,
  base: ConfigPath,
  options: { expectedFromCard: boolean } = { expectedFromCard: false },
): Result<CompiledCardMap, DataError[]> {
  const c = new Compiler();
  const common = compileCommon(map, base, c);
  const explanation = c.optional(map.explanation, [...base, "explanation"]);
  const glyph = c.optional(map.glyph, [...base, "glyph"]);
  const category = c.optional(map.category, [...base, "category"]);
  const expected = options.expectedFromCard ? c.optional(map.expected, [...base, "expected"]) : undefined;
  const meta: [string, CompiledSource][] = [];
  for (const [key, source] of Object.entries(map.meta ?? {})) {
    const compiled = c.source(source, [...base, "meta", key]);
    if (compiled !== undefined) meta.push([key, compiled]);
  }
  const lessons: [string, CompiledSource][] = [];
  for (const [action, source] of Object.entries(map.lessons ?? {})) {
    const compiled = c.source(source, [...base, "lessons", action]);
    if (compiled !== undefined) lessons.push([action, compiled]);
  }
  if (c.errors.length > 0 || common === undefined) return err(c.errors);
  const meters =
    map.meters === undefined
      ? undefined
      : Object.entries(map.meters).map(
          ([action, row]) =>
            [action, Object.entries(row).map(([meter, s]): [string, MeterSource] => [meter, typeof s === "string" ? { path: s } : s])] as const,
        );
  return ok({
    ...common,
    ...(meters === undefined ? {} : { meters }),
    ...(map.lessons === undefined ? {} : { lessons }),
    ...(explanation === undefined ? {} : { explanation }),
    ...(glyph === undefined ? {} : { glyph }),
    ...(category === undefined ? {} : { category }),
    ...(map.tags === undefined ? {} : { tags: map.tags }),
    meta,
    ...(expected === undefined ? {} : { expected }),
  });
}

/** Parses every template of a catalog map once. */
export function compileCatalogMap(map: CatalogMap, base: ConfigPath): Result<CompiledCatalogMap, DataError[]> {
  const c = new Compiler();
  const common = compileCommon(map, base, c);
  if (c.errors.length > 0 || common === undefined) return err(c.errors);
  return ok(common);
}

// ---------------------------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------------------------

type Common = {
  draft: Record<string, unknown>;
  traits: Record<string, number>;
  sourceId: string;
  warnings: WarningCode[];
};

/** Fields shared by cards and catalog items. A missing required field drops in Req 9.2 order. */
function readCommon(map: CompiledCommon, record: Record<string, unknown>): Common | MapOutcome<never> {
  const id = toText(resolvePath(record, map.id));
  const title = resolveText(map.title, record);
  const sourceId = toText(resolvePath(record, map.source.idField));
  if (id === undefined) return drop("missing-id", sourceId);
  if (title === undefined) return drop("missing-title", sourceId);
  if (sourceId === undefined) return drop("missing-source-id", undefined);

  const warnings: WarningCode[] = [];
  const draft: Record<string, unknown> = { id, title };

  const description = map.description === undefined ? undefined : resolveText(map.description, record);
  if (description !== undefined) draft["description"] = description;

  if (map.image !== undefined) {
    const src = resolveText(map.image.src, record);
    if (src !== undefined) {
      const alt = map.image.alt === "decorative" ? "" : resolveText(map.image.alt, record);
      if (alt === undefined) warnings.push("image-without-alt");
      else draft["image"] = { src, alt };
    }
  }

  const traits: Record<string, number> = {};
  for (const [key, source] of map.traits) {
    const weight = resolveTrait(source, record);
    if (weight !== undefined) Object.defineProperty(traits, key, { value: weight, enumerable: true, writable: true, configurable: true });
  }

  const url = map.source.url === undefined ? undefined : resolveText(map.source.url, record);
  draft["source"] = { dataset: map.source.dataset, id: sourceId, ...(url === undefined ? {} : { url }) };

  return { draft, traits, sourceId, warnings };
}

function isDrop(value: Common | MapOutcome<never>): value is MapOutcome<never> {
  return "ok" in value;
}

function readTags(path: string, record: Record<string, unknown>): { tags: string[]; truncated: boolean } {
  const value = resolvePath(record, path);
  const list: unknown[] = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of list) {
    const tag = toText(entry);
    if (tag === undefined || seen.has(tag)) continue;
    if (tags.length >= MAX_TAGS) return { tags, truncated: true };
    seen.add(tag);
    tags.push(tag);
  }
  return { tags, truncated: false };
}

function firstIssuePath(issues: readonly { path: readonly PropertyKey[] }[]): string {
  const first = issues[0];
  if (first === undefined) return "";
  return formatPath(first.path.map((segment) => (typeof segment === "number" ? segment : String(segment))));
}

/**
 * Maps one raw record to a canonical card. Takes only what the map declares; never guesses,
 * truncates or rewrites (Req 9, 11). The result is the schema-parsed card, so defaults are applied.
 */
export function mapCard(map: CompiledCardMap, record: Record<string, unknown>): MapOutcome<Card> {
  const common = readCommon(map, record);
  if (isDrop(common)) return common;
  const { draft, traits, sourceId, warnings } = common;

  for (const key of ["explanation", "glyph", "category"] as const) {
    const source = map[key];
    const text = source === undefined ? undefined : resolveText(source, record);
    if (text !== undefined) draft[key] = text;
  }
  if (map.tags !== undefined) {
    const { tags, truncated } = readTags(map.tags, record);
    draft["tags"] = tags;
    if (truncated) warnings.push("tags-truncated");
  }
  if (Object.keys(traits).length > 0) draft["traits"] = traits;

  const meta: [string, string | number | boolean][] = [];
  for (const [key, source] of map.meta) {
    const value = resolveMeta(source, record);
    if (value !== undefined) meta.push([key, value]);
  }
  if (meta.length > 0) draft["meta"] = Object.fromEntries(meta);

  const expected = map.expected === undefined ? undefined : resolveText(map.expected, record);
  if (expected !== undefined) draft["expected"] = expected;

  if (map.meters !== undefined) {
    const amounts = readMeters(map.meters, record);
    if (!("meters" in amounts)) return drop("bad-meter-value", sourceId, amounts.path);
    draft["meters"] = amounts.meters;
  }

  if (map.lessons !== undefined) {
    // an empty or missing cell leaves the action without a line; the card stays
    const lines: Record<string, string> = {};
    for (const [action, source] of map.lessons) {
      const text = resolveText(source, record);
      if (text !== undefined) Object.defineProperty(lines, action, { value: text, enumerable: true, writable: true, configurable: true });
    }
    if (Object.keys(lines).length > 0) draft["lessons"] = lines;
  }

  const parsed = CardSchema.safeParse(draft);
  if (!parsed.success) return drop("invalid-card", sourceId, firstIssuePath(parsed.error.issues));
  return { ok: true, item: parsed.data, warnings };
}

/** A card's amounts need a finite whole number in [-1000, 1000]; anything else is never read as 0 (Req 6.3). */
function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= 1000;
}

function readMeters(
  map: NonNullable<CompiledCardMap["meters"]>,
  record: Record<string, unknown>,
): { meters: Record<string, Record<string, number>> } | { path: string } {
  const meters: Record<string, Record<string, number>> = {};
  for (const [action, row] of map) {
    const amounts: Record<string, number> = {};
    for (const [meter, source] of row) {
      const value = "const" in source ? source.const : resolvePath(record, source.path);
      if (!isAmount(value)) return { path: "path" in source ? source.path : `meters.${action}.${meter}` };
      Object.defineProperty(amounts, meter, { value: value === 0 ? 0 : value, enumerable: true, writable: true, configurable: true });
    }
    Object.defineProperty(meters, action, { value: amounts, enumerable: true, writable: true, configurable: true });
  }
  return { meters };
}

/**
 * Maps one raw record to a recommendation catalog item. An item with no trait is dropped as
 * `no-traits` before schema validation, so the reason stays specific (Req 15.2).
 */
export function mapCatalogItem(map: CompiledCatalogMap, record: Record<string, unknown>): MapOutcome<CatalogItem> {
  const common = readCommon(map, record);
  if (isDrop(common)) return common;
  const { draft, traits, sourceId, warnings } = common;
  if (Object.keys(traits).length === 0) return drop("no-traits", sourceId);
  draft["traits"] = traits;

  const parsed = CatalogItemSchema.safeParse(draft);
  if (!parsed.success) return drop("invalid-card", sourceId, firstIssuePath(parsed.error.issues));
  return { ok: true, item: parsed.data, warnings };
}
