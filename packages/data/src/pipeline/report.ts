import { stringifyCanonical } from "@swiperkit/schema";
import type { Input, JsonValue } from "@swiperkit/schema";
import type { DropReason, WarningCode } from "../errors.js";
import type { CollectorResult, Sample } from "./collect.js";
import type { BalanceGroup, Selection } from "./select.js";

/** Deck sizes the authoring guide recommends (Req 17.4). */
export const RECOMMENDED_DECK_SIZE = { min: 20, max: 30 } as const;

/** Share of selected cards one action may hold before `unbalanced-answers` is raised (Req 17.4). */
export const UNBALANCED_SHARE = 0.6;

export type SectionReport = {
  input: { path: string; format: Input["format"] };
  counts: {
    read: number;
    filteredOut: number;
    dropped: number;
    candidates: number;
    requested: number;
    selected: number;
  };
  drops: Partial<Record<DropReason, number>>;
  samples: Partial<Record<DropReason, Sample[]>>;
  balance?: { by: string; groups: BalanceGroup[] };
};

export type BuildReport = {
  reportVersion: 1;
  schemaVersion: string;
  appId: string;
  deckId: string;
  mode: "classification" | "preference" | "meters";
  seed: number;
  deck: SectionReport;
  catalog?: SectionReport;
  expected?: {
    rules?: { index: number; action: string; matched: number }[];
    undecided: number;
    selectedByAction: Record<string, number>;
  };
  warnings: { code: WarningCode; count: number; message: string }[];
};

/** What one section (deck or catalog) contributes to the report. */
export type SectionInput<T> = {
  input: Input;
  collected: CollectorResult<T>;
  selection: Selection<T>;
  requested: number;
  balanceBy: string | undefined;
};

export function sectionReport<T>(section: SectionInput<T>): SectionReport {
  const { collected, selection } = section;
  return {
    input: { path: section.input.path, format: section.input.format },
    counts: { ...collected.counts, requested: section.requested, selected: selection.selected.length },
    drops: collected.drops,
    samples: collected.samples,
    ...(selection.groups === undefined || section.balanceBy === undefined
      ? {}
      : { balance: { by: section.balanceBy, groups: selection.groups } }),
  };
}

export type ReportInput = {
  schemaVersion: string;
  appId: string;
  deckId: string;
  mode: BuildReport["mode"];
  seed: number;
  deck: SectionReport;
  catalog?: SectionReport;
  /** Per-section warning counts from the collectors, merged by the caller. */
  mappingWarnings: Partial<Record<WarningCode, number>>;
  shortfalls: { section: string; item: string; selected: number; requested: number }[];
  /** Classification only. */
  expected?: {
    rules?: { index: number; action: string; matched: number }[];
    actionIds: readonly string[];
    selectedActions: readonly (string | undefined)[];
  };
};

/** Builds the report object. Contains only integers, ids and configured relative paths (Req 16.4). */
export function assembleReport(input: ReportInput): BuildReport {
  const warnings: BuildReport["warnings"] = [];
  const mapping = input.mappingWarnings;

  const missing = input.shortfalls.filter((s) => s.selected < s.requested);
  if (missing.length > 0) {
    warnings.push({
      code: "shortfall",
      count: missing.reduce((sum, s) => sum + (s.requested - s.selected), 0),
      message: missing.map((s) => `${s.section} selected ${s.selected} of ${s.requested} requested ${s.item}`).join("; "),
    });
  }
  if ((mapping["image-without-alt"] ?? 0) > 0) {
    warnings.push({
      code: "image-without-alt",
      count: mapping["image-without-alt"] as number,
      message: "Records have an image source but no alt text, so the image was left out.",
    });
  }
  if ((mapping["tags-truncated"] ?? 0) > 0) {
    warnings.push({
      code: "tags-truncated",
      count: mapping["tags-truncated"] as number,
      message: "Records have more than 32 distinct tags; the first 32 were kept.",
    });
  }
  const deckSelected = input.deck.counts.selected;
  if (deckSelected < RECOMMENDED_DECK_SIZE.min || deckSelected > RECOMMENDED_DECK_SIZE.max) {
    warnings.push({
      code: "deck-size-outside-recommended",
      count: 1,
      message: `Deck has ${deckSelected} cards; ${RECOMMENDED_DECK_SIZE.min} to ${RECOMMENDED_DECK_SIZE.max} is recommended.`,
    });
  }

  let expected: BuildReport["expected"];
  if (input.expected !== undefined) {
    const selectedByAction: Record<string, number> = {};
    for (const id of input.expected.actionIds) selectedByAction[id] = 0;
    for (const action of input.expected.selectedActions) {
      if (action !== undefined && action in selectedByAction) selectedByAction[action] = (selectedByAction[action] as number) + 1;
    }
    expected = {
      ...(input.expected.rules === undefined ? {} : { rules: input.expected.rules }),
      undecided: input.deck.drops["no-rule-matched"] ?? 0,
      selectedByAction,
    };
    const top = Object.entries(selectedByAction).sort((a, b) => b[1] - a[1])[0];
    if (top !== undefined && deckSelected > 0 && top[1] / deckSelected > UNBALANCED_SHARE) {
      warnings.push({
        code: "unbalanced-answers",
        count: 1,
        message: `Action "${top[0]}" is the answer for ${top[1]} of ${deckSelected} selected cards.`,
      });
    }
  }

  warnings.sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  return {
    reportVersion: 1,
    schemaVersion: input.schemaVersion,
    appId: input.appId,
    deckId: input.deckId,
    mode: input.mode,
    seed: input.seed,
    deck: input.deck,
    ...(input.catalog === undefined ? {} : { catalog: input.catalog }),
    ...(expected === undefined ? {} : { expected }),
    warnings,
  };
}

/** `deck.report.json` text: canonical JSON (Req 17.1). */
export function stringifyReport(report: BuildReport): string {
  return stringifyCanonical(report as unknown as JsonValue);
}
