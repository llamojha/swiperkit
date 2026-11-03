// @swiperkit/data -- Node-only deck build (stages 1-2 of ADR 0002). No React, no application domains.
// Behaviour is defined by the `swiper-data` spec in .kiro/specs/. Public re-exports only.
export type {
  DataError,
  DataErrorCode,
  DropReason,
  WarningCode,
} from "./errors.js";
export type { SourceRecord, MalformedLine, ReadItem } from "./records.js";
export { readRecords } from "./io/read.js";
export { parseCsv } from "./io/read-csv.js";
export { buildDeck } from "./build-deck.js";
export { main, parseArgs, runCli } from "./cli.js";
export type { CliArgs, CliIo } from "./cli.js";
export { buildFromRecords, createBuild } from "./pipeline/build.js";
export type { BuildOutput, BuildResult, BuildSession, CreateBuildResult } from "./pipeline/build.js";
export type { BuildReport, SectionReport } from "./pipeline/report.js";
