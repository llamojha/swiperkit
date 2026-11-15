import { defaultCopy } from "./defaults";

export type CopyKey = keyof typeof defaultCopy;
/** `results.meters.end.<meter>.<min|max>` is looked up first for the ending line when an app sets it. */
type EndingKey = `results.meters.end.${string}`;
export type CopyOverrides = Partial<
  Record<CopyKey | `action.${string}.sub` | EndingKey | `variants.${string}.${string}`, string>
>;
export type CopyVars = Readonly<Record<string, string | number>>;
export type CopyFn = (key: CopyKey | `action.${string}.sub` | EndingKey, vars?: CopyVars) => string;

const PLACEHOLDER = /\{\{|\}\}|\{([A-Za-z0-9_.-]+)\}/g;

/**
 * Fills `{name}` placeholders. Unknown placeholders become empty text.
 * `{{` and `}}` are literal braces.
 */
export function formatCopy(template: string, vars: CopyVars = {}): string {
  return template.replace(PLACEHOLDER, (match, name: string | undefined) => {
    if (match === "{{") return "{";
    if (match === "}}") return "}";
    if (name === undefined || !Object.hasOwn(vars, name)) return "";
    return String(vars[name]);
  });
}

/** "A", "A and B", "A, B and C". `and` is the `list.and` copy. */
export function joinList(items: readonly string[], and: string): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

export type CopySources = {
  /** `props.copy`: highest precedence. */
  overrides?: CopyOverrides | undefined;
  /** `config.copy` (may hold `variants.<id>.<key>` entries) and `config.app.instruction`. */
  config?:
    | { copy?: Readonly<Record<string, string>> | undefined; app: { instruction: string } }
    | undefined;
  /** Active theme variant id. */
  variant?: string | undefined;
};

function own(record: Readonly<Record<string, string>> | undefined, key: string): string | undefined {
  return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

/**
 * Resolution order (Req 21.2): `props.copy[key]`, `config.copy["variants.<variant>.<key>"]`,
 * `config.copy[key]`, `defaultCopy[key]`. An unknown key resolves to empty text.
 * `hint.first` falls back to `config.app.instruction` when nothing sets it.
 */
export function resolveCopy(sources: CopySources = {}): CopyFn {
  const { overrides, config, variant } = sources;
  const lookup = (key: string): string => {
    const found =
      own(overrides as Readonly<Record<string, string>> | undefined, key) ??
      (variant !== undefined ? own(config?.copy, `variants.${variant}.${key}`) : undefined) ??
      own(config?.copy, key) ??
      own(defaultCopy, key);
    if (key === "hint.first" && (found === undefined || found === "")) return config?.app.instruction ?? "";
    return found ?? "";
  };
  return (key, vars) => formatCopy(lookup(key), vars);
}
