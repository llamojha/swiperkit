# Generation log: launch-week

State: generated
Base: b0d01d87c7533d3667b11f6896e3f453f0127295   Date: 2026-11-15   Skill contract: 2

## Brief

`briefs/launch-week/BRIEF.md`. A meters game: accept or deny a request, keep Budget, Trust and Time above zero. Audience: adults on small teams and project-management students, English. Licence: CC0 1.0 with link and date, original work (meets the Dataset rule). App name source: the brief's `App id: launch-week` line. Tone and Constraints present.

## Sample

`briefs/launch-week/sample.csv`, copied to `launch-week-app/data/raw/sample.csv`. 45 records, 45 unique ids, 11 columns, every row has 11 cells.

| Column | Present | Whole number |
|---|---|---|
| id | 45/45 | n/a |
| request | 45/45 | n/a |
| accept_budget, accept_trust, accept_time | 45/45 each | 45/45 each |
| deny_budget, deny_trust, deny_time | 45/45 each | 45/45 each |
| lesson_accept | 45/45 | n/a |
| lesson_deny | 42/45 | n/a |
| note | 45/45 | n/a |

Lesson coverage: 42/45 (93 percent) records have their own line for both actions; 45/45 (100 percent) have a line for both actions once `note` is the fallback. No `Ends the run at` side equals a bar's `Start` (all start at 50, end at `min` = 0).

## Decisions

- Mode `meters`. Deciding brief sentence: "Mode: `meters`. There is no right answer. The player balances the bars." Amounts and lessons come from the sample columns; none computed.
- Actions, in the brief table order: `accept` "Accept" right ArrowRight; `deny` "Deny" left ArrowLeft. The brief's table fixes direction and key (SKILL step 3: the table wins over the default).
- Meters: `budget`, `trust`, `time`; start 50, min 0, max 100; `endWhen.at` has all three at `min`. Copied from the brief's table.
- Column map (sample column, fill rate): `id` -> `map.id` and `map.source.idField` (45/45); `request` -> `map.title` (45/45); `accept_*`, `deny_*` -> `map.meters.<action>.<meter>` (45/45 each); `lesson_accept` -> `map.lessons.accept` (45/45); `lesson_deny` -> `map.lessons.deny` (42/45); `note` -> `map.explanation` (45/45). `map.source.dataset` is `launch-week-requests` (my label).
- Input path: direct (CSV `data/raw/sample.csv`). Ids match the id pattern, text is plain strings. `data/prepare.mjs`, `data/records.json` and the `data:prepare` script and README line were removed. `data/fetch.mjs` is the unused stub.
- `order` shuffle, no `expected`, no `traits`, default inline feedback; `result` is `meter-summary` then `lessons` (limit 3). Reason: SKILL step 3 and step 5 "Meters".
- Size 24, seed 2026. The brief gives neither, so size follows SKILL step 5 (24 when the brief gives no size) and seed follows its default 2026 (the design was not read). No `balanceBy`, no `dedupeBy` (titles are unique). No custom function; `registry.ts` unchanged.
- Own copy (mine): prompt, hints, sublabels, results headings and ending lines, state screens, Haunted map. Source text (not mine): every request title, amount, lesson and note.

## Build iterations

| # | selected | per answer | warnings | change |
|---|---|---|---|---|
| 1 | 24 (45 read, 0 filtered, 0 dropped, 45 candidates) | n/a (meters) | none | first build; `bad-meter-value` drops 0 |

Playability (step 6.3):

```text
first: ended at card 7
second: ended at card 5
alternate: ended at card 8
```

None ended at card 3 or earlier.

## Look and words

- Palette (neutral): bg `#eef1f5`, card `#fffdf8`, ink `#1b2433`, accent `#b24a12`, good `#1f6b4f`, bad `#a3262f`, plus derived muted `#4a5568`, surface-muted `#4f5a6b`, track `#d9dee7`, gauge `#7a8596`, wash `#e3e8ef`; focus kept `#1d4ed8`. Scope and `theme.id` are `launch-week`. Haunted block kept unchanged (art values only). Contrast: the theme tests in `app.test.ts` pass in both variants. Distinctness from the other apps' palettes was not compared (their files were out of bounds).
- Copy: `prompt`, `hint.first`, `action.<id>.sub`, `results.meters.*`, `results.lessons.title` and `.empty`, `state.loading|empty|error|resume.*` (keys and `{variables}` follow `packages/ui/src/copy/defaults.ts`), Haunted map for prompt, hint, sublabels and results headings (wording only). The hint names what ends the run. No emoji, no lesson text written.
- `app/Game.tsx` data credit: "Original work for SwiperKit, CC0 1.0." (the brief's attribution line, 38 characters).
- `ATTRIBUTION.md`, `README.md`, `data/raw/SOURCE.md` filled; `package.json` description set; the placeholder scan matches only `app.test.ts`.

## Tests

```text
$ pnpm --filter launch-week-app deck:build   -> 24 cards, 0 warnings
$ pnpm --filter launch-week-app deck:check   -> exit 0
$ pnpm --filter launch-week-app test         -> 18 passed, 1 skipped
$ pnpm --filter launch-week-app build        -> static export written
$ pnpm check                                 -> exit 0
$ pnpm exec playwright test -c e2e/playwright.config.ts launch-week-app/e2e -> 7 passed (390x844 and 320x568 included)
```

Checklist:

```md
- [x] Brief read: Audience, Decision and Dataset present; licence allows reuse with attribution
- [x] Sample has at least 40 records; every map entry is logged with its sample field and fill rate
- [x] App name source logged (`App id:` line)
- [x] Mode, action ids, labels, directions and keys logged with the reason
- [x] `deck.config.ts` and `swiper.config.ts` pass `parseAppConfig`; no custom function
- [x] Rule inputs are in `meta`; `select.size` is 20 to 30; `balanceBy` is set (n/a in meters: no rules, no `balanceBy`, by SKILL step 5)
- [x] deck:build healthy: 24 selected, no warnings
- [x] Every build iteration (1) is in the table
- [x] deck:check exits 0; deck.json and deck.report.json are the committed files (uncommitted by instruction)
- [x] theme.css tokens only, scoped to launch-week, Haunted block kept, AA in both variants
- [x] app.id, theme.id, folder id and theme scope are launch-week
- [x] Copy written with a Haunted map; no engine terms, no emoji
- [x] ATTRIBUTION.md filled; no placeholders
- [x] app.name and app.instruction are the app's own
- [x] README.md no placeholders; Game.tsx real credit; package.json description own
- [x] grep for the placeholder word matches only app.test.ts
- [x] No odd source descriptions found; none dropped
- [x] No image or asset
- [x] pnpm --filter launch-week-app test passes
- [x] e2e spec built from the template (CONFIG block only) and passes
- [x] pnpm check passes
- [x] boundary-words.json written (7 words, each 0 hits in packages/); check:boundaries passes
- [x] git diff --stat <base> -- packages/ printed nothing
- [x] git status --porcelain -- packages/ printed nothing
- [x] Nothing written outside launch-week-app/ except the pnpm-lock.yaml importer entry (launch-week-app)
- [x] Base commit and date recorded
- [x] Final message lists next steps
- [x] Final state: generated

Meters:
- [x] Mode meters logged; 3 valid rows; no end side equals Start
- [x] Column map logged, all 100 percent whole numbers
- [x] Lesson coverage 100 percent (93 percent own lines for both actions)
- [x] No amount or lesson computed or written by the generator
- [x] bad-meter-value drops 0 of 45
- [x] Playability: 7, 5, 8; none at card 3 or earlier
- [x] result meter-summary then lessons; order shuffle; e2e MODE until-results
```

## Core untouched

```text
$ git diff --stat b0d01d87c7533d3667b11f6896e3f453f0127295 -- packages/
(no output)
$ git status --porcelain -- packages/
(no output)
$ pnpm check:boundaries
Boundary check passed: packages/ are domain-free and app-independent.
```

Side effect: `pnpm-lock.yaml` gained the `launch-week-app` importer entry from `pnpm install`.

## Gaps

none. Notes on the skill itself are in the final message.
