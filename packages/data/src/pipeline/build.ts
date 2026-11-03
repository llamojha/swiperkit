import { evaluateRule, resolveExpected } from "@swiperkit/core";
import {
  SCHEMA_VERSION,
  checkDeckAgainstConfig,
  formatPath,
  parseAppConfig,
  parseDeck,
  stringifyDeck,
} from "@swiperkit/schema";
import type { AppConfig, Card, CatalogItem, Deck } from "@swiperkit/schema";
import type { Issue } from "@swiperkit/schema";
import type { DataError, WarningCode } from "../errors.js";
import type { MalformedLine, SourceRecord } from "../records.js";
import { createCollector } from "./collect.js";
import type { Collector, DecideOutcome } from "./collect.js";
import { compileCardMap, compileCatalogMap, mapCard, mapCatalogItem } from "./map.js";
import { assembleReport, sectionReport, stringifyReport } from "./report.js";
import type { BuildReport } from "./report.js";
import { selectCandidates } from "./select.js";

/** Catalog size when `deck.catalog.select.size` is absent (Req 15.3). */
export const DEFAULT_CATALOG_SIZE = 1000;

export type BuildOutput = { deck: Deck; deckJson: string; report: BuildReport; reportJson: string };
export type BuildResult = { ok: true; value: BuildOutput } | { ok: false; errors: DataError[] };

/** A build in progress: feed records in file order, then call {@link BuildSession.finish}. */
export type BuildSession = {
  /** Feeds one deck record or malformed line. Never throws. */
  pushRecord(item: SourceRecord | MalformedLine): void;
  /** Feeds one catalog record or malformed line; ignored when the config has no catalog. */
  pushCatalogRecord(item: SourceRecord | MalformedLine): void;
  /** Whether `deck.catalog` is set (so the caller must read `catalog.input`). */
  readonly hasCatalog: boolean;
  /** Selects, assembles, validates and serialises. A second call returns the first result. */
  finish(): BuildResult;
};

export type CreateBuildResult = { ok: true; value: BuildSession } | { ok: false; errors: DataError[] };

function issueToError(code: DataError["code"], issue: Issue, prefix: (string | number)[] = []): DataError {
  const path = [...prefix, ...issue.path];
  const where = formatPath(path);
  return {
    code,
    message: where === "" ? issue.message : `${where}: ${issue.message}`,
    path,
    details: { code: issue.code },
  };
}

/**
 * Step 4 of the collector for classification decks (Req 12). With rules the expected action is
 * `resolveExpected`; the index of the first matching rule is counted for the report. With
 * `from: "card"` the mapped value must be a declared action.
 */
function createDecider(config: Extract<AppConfig, { mode: "classification" }>) {
  const expected = config.expected;
  const actionIds = new Set<string>(config.actions.map((a) => a.id));
  const hits: number[] = "rules" in expected ? expected.rules.map(() => 0) : [];

  const decide = (card: Card): DecideOutcome<Card> => {
    const action = resolveExpected(expected, card);
    if ("rules" in expected) {
      if (action === null) return { ok: false, reason: "no-rule-matched" };
      const index = expected.rules.findIndex((rule) => evaluateRule(rule.when, card));
      if (index >= 0) hits[index] = (hits[index] as number) + 1;
      return { ok: true, item: { ...card, expected: action } };
    }
    if (action === null) return { ok: false, reason: "missing-expected" };
    if (!actionIds.has(action)) return { ok: false, reason: "unknown-expected" };
    return { ok: true, item: card };
  };

  const rules = () =>
    "rules" in expected
      ? expected.rules.map((rule, index) => ({ index, action: rule.action, matched: hits[index] as number }))
      : undefined;
  return { decide, rules, actionIds: config.actions.map((a) => a.id) };
}

/**
 * Validates the config and compiles every template before any record is read (Req 2.1-2.4), and
 * returns a session that collects, selects and assembles. Pure: no file system, no clock.
 */
export function createBuild(configInput: unknown): CreateBuildResult {
  const parsed = parseAppConfig(configInput);
  if (!parsed.ok) return { ok: false, errors: parsed.issues.map((issue) => issueToError("invalid-config", issue)) };
  const config = parsed.value;
  const deckConfig = config.deck;
  const classification = config.mode === "classification";

  const deckMap = compileCardMap(deckConfig.map, ["deck", "map"], {
    expectedFromCard: classification && "from" in config.expected,
  });
  const catalogMap =
    deckConfig.catalog === undefined ? undefined : compileCatalogMap(deckConfig.catalog.map, ["deck", "catalog", "map"]);
  const templateErrors: DataError[] = [
    ...(deckMap.ok ? [] : deckMap.error),
    ...(catalogMap === undefined || catalogMap.ok ? [] : catalogMap.error),
  ];
  if (!deckMap.ok || (catalogMap !== undefined && !catalogMap.ok)) return { ok: false, errors: templateErrors };

  const decider = config.mode === "classification" ? createDecider(config) : undefined;
  const select = deckConfig.select;
  const cardMap = deckMap.value;
  const deckCollector: Collector<Card> = createCollector<Card>({
    filter: select.filter,
    map: (record) => mapCard(cardMap, record),
    decide: decider?.decide,
    dedupeBy: select.dedupeBy,
  });
  const catalogConfig = deckConfig.catalog;
  const compiledCatalog = catalogMap?.ok === true ? catalogMap.value : undefined;
  const catalogCollector: Collector<CatalogItem> | undefined =
    catalogConfig === undefined || compiledCatalog === undefined
      ? undefined
      : createCollector<CatalogItem>({
          filter: catalogConfig.select?.filter,
          map: (record) => mapCatalogItem(compiledCatalog, record),
          dedupeBy: catalogConfig.select?.dedupeBy,
        });

  let result: BuildResult | undefined;
  const session: BuildSession = {
    hasCatalog: catalogCollector !== undefined,
    pushRecord: (item) => deckCollector.push(item),
    pushCatalogRecord: (item) => catalogCollector?.push(item),
    finish() {
      result ??= assemble();
      return result;
    },
  };

  function assemble(): BuildResult {
    const deckCollected = deckCollector.finish();
    const deckSelection = selectCandidates(deckCollected.candidates, {
      balanceBy: select.balanceBy,
      size: select.size,
      seed: select.seed,
    });
    const cards = deckSelection.selected.map((c) => c.item);

    let catalogItems: CatalogItem[] | undefined;
    let catalogSection: ReturnType<typeof sectionReport> | undefined;
    const warnings: Partial<Record<WarningCode, number>> = { ...deckCollected.warnings };
    const shortfalls = [
      {
        section: "deck",
        item: "cards",
        selected: cards.length,
        requested: select.size,
      },
    ];
    if (catalogCollector !== undefined && catalogConfig !== undefined) {
      const collected = catalogCollector.finish();
      const catalogSelect = catalogConfig.select;
      const requested = catalogSelect?.size ?? DEFAULT_CATALOG_SIZE;
      const selection = selectCandidates(collected.candidates, {
        balanceBy: catalogSelect?.balanceBy,
        size: requested,
        seed: catalogSelect?.seed ?? select.seed,
      });
      catalogItems = selection.selected.map((c) => c.item);
      catalogSection = sectionReport({
        input: catalogConfig.input,
        collected,
        selection,
        requested,
        balanceBy: catalogSelect?.balanceBy,
      });
      for (const [code, count] of Object.entries(collected.warnings)) {
        warnings[code as WarningCode] = (warnings[code as WarningCode] ?? 0) + count;
      }
      // An absent size means "keep every candidate up to 1000", so a short catalog is no shortfall.
      if (catalogSelect?.size !== undefined) {
        shortfalls.push({ section: "catalog", item: "items", selected: catalogItems.length, requested });
      }
    }

    const draft = {
      schemaVersion: SCHEMA_VERSION,
      id: deckConfig.id,
      cards,
      ...(catalogItems === undefined ? {} : { catalog: catalogItems }),
      build: { seed: select.seed, size: select.size },
    };
    const deckParsed = parseDeck(draft);
    if (!deckParsed.ok) {
      return { ok: false, errors: deckParsed.issues.map((issue) => issueToError("invalid-deck", issue)) };
    }
    const mismatches = checkDeckAgainstConfig(deckParsed.value, config);
    if (mismatches.length > 0) {
      return { ok: false, errors: mismatches.map((issue) => issueToError("invalid-deck", issue)) };
    }

    const deckSection = sectionReport({
      input: deckConfig.input,
      collected: deckCollected,
      selection: deckSelection,
      requested: select.size,
      balanceBy: select.balanceBy,
    });
    const rules = decider?.rules();
    const report = assembleReport({
      schemaVersion: SCHEMA_VERSION,
      appId: config.app.id,
      deckId: deckConfig.id,
      mode: config.mode,
      seed: select.seed,
      deck: deckSection,
      ...(catalogSection === undefined ? {} : { catalog: catalogSection }),
      mappingWarnings: warnings,
      shortfalls,
      ...(decider === undefined
        ? {}
        : {
            expected: {
              ...(rules === undefined ? {} : { rules }),
              actionIds: decider.actionIds,
              selectedActions: cards.map((card) => card.expected),
            },
          }),
    });
    return {
      ok: true,
      value: {
        deck: deckParsed.value,
        deckJson: stringifyDeck(deckParsed.value),
        report,
        reportJson: stringifyReport(report),
      },
    };
  }

  return { ok: true, value: session };
}

/**
 * Pure, synchronous build from in-memory records (design "Public API"). Fails with
 * `invalid-config` / `invalid-template` before reading any record.
 */
export function buildFromRecords(input: {
  config: unknown;
  records: Iterable<SourceRecord | MalformedLine>;
  catalogRecords?: Iterable<SourceRecord | MalformedLine>;
}): BuildResult {
  const created = createBuild(input.config);
  if (!created.ok) return created;
  const session = created.value;
  if (session.hasCatalog && input.catalogRecords === undefined) {
    return {
      ok: false,
      errors: [
        {
          code: "invalid-config",
          message: "deck.catalog: catalogRecords is required when deck.catalog is set.",
          path: ["deck", "catalog"],
        },
      ],
    };
  }
  for (const item of input.records) session.pushRecord(item);
  for (const item of input.catalogRecords ?? []) session.pushCatalogRecord(item);
  return session.finish();
}
