# Design: app-generator

Three deliverables: the template (`templates/next-app/` + `create-app.mjs`), the generator (a Kiro skill plus two hooks), and the demo third app (`recycle-app/`) that proves both. The generator is a procedure for Kiro, not a program: it writes ordinary config files and runs the same commands a person would. That keeps it honest (every output is reviewable) and lets SwiperKit Studio reuse it later.

## Overview

```text
briefs/<name>/BRIEF.md + sample.(json|jsonl|csv)
        │  user runs hook "New SwiperKit app" (or asks Kiro to use the skill)
        ▼
swiperkit-app-generator (SKILL.md)
  1 read brief + sample ── needs-input? ──► stop, log
  2 node templates/next-app/create-app.mjs <name>
  3 choose mode, actions                      (log)
  4 write data/fetch.mjs, data/prepare.mjs, copy sample to data/raw/
  5 write deck.config.ts + swiper.config.ts   ── parseAppConfig ─► fix config
  6 pnpm --filter <name>-app deck:build ◄──┐
  7 read deck.report.json ── unhealthy ────┘  (≤ 5 iterations, one change each, log)
  8 write theme.css, copy, ATTRIBUTION.md, README.md
  9 write <name>-app/e2e/<name>.spec.ts from e2e/templates/app-smoke.spec.ts
 10 pnpm check, e2e, core-untouched proof     ── package change needed? ──► core-gap, log
 11 final state in GENERATION.md
        │
        ▼
<name>-app/  (generated)   guarded by hook "Generated app guard" on every *-app/ edit
```

## Template: `templates/next-app/`

```text
templates/next-app/
  package.json          name "starter-app", private, scripts below
  next.config.ts        output "export", transpilePackages, images.unoptimized, basePath from optional SWIPERKIT_BASE_PATH
  tsconfig.json         extends ../../tsconfig.base.json; Next plugin
  deck.config.ts        id "starter"; input data/records.json; generic map; select size 20, balanceBy "expected"
  swiper.config.ts      app.id "starter"; classification; actions left/right; one expected rule over meta.kind
  registry.ts           defineRegistry({})
  data/fetch.mjs        stub: User-Agent, sequential fetch, canonical JSON, source header (no URL; prints usage)
  data/prepare.mjs      identity join: data/raw/sample.json -> data/records.json, sorted, canonical
  data/records.json     deck input written by prepare.mjs, committed (deck.config.ts reads it)
  data/raw/sample.json  20 records { id, name, note, kind: "a" | "b" }, generic text
  data/raw/SOURCE.md    TODO headings: URL, request, licence, retrieved
  deck.json             built from the sample, committed
  deck.report.json      built, committed
  theme.css             full --sk-* token list, neutral values, scoped [data-app="starter"]; [data-theme-variant="haunted"] [data-app="starter"] block remaps illustration roles (Designer)
  slots/README.md       which slots exist (cardFace, cardBack, statIcon, stateIcon, results) and when to use them
  app/layout.tsx        html lang="en", imports @swiperkit/ui/styles.css, ../theme.css, then @swiperkit/ui/haunted.css
  app/page.tsx          static server component rendering <Game />
  app/Game.tsx          "use client"; app root <div data-app data-theme-variant> wrapping SwipeSession, which receives the data credit and ThemeVariantToggle through its `footer` extension point (swiper-ui Req 22.6) so they sit inside the one-viewport layout; useThemeVariant (local hook, swiper-ui U7)
  app.test.ts           generic checks (Req 1.7, 1.9)
  vitest.config.ts      local config: include app.test.ts, node environment, so `pnpm test` here ignores the root config
  ATTRIBUTION.md        template headings (Source, Licence, Retrieved, Files, Changes made, Own work)
  README.md             template headings (Who it is for, What it does, Run, Rebuild the deck, Deploy, Data)
  GENERATION.md         template headings (below)
  create-app.mjs        copy script (not copied)
```

Scripts in `package.json`: `dev` (`next dev --webpack`), `build` (`next build --webpack`, ADR 0001: Turbopack does not map the packages' `.js` import suffixes to `.ts`), `data:fetch`, `data:prepare`, `deck:build` (`tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build`), `deck:check` (the same with `--check`; swiper-data Req 18.1, decision D1), `test` (`vitest run app.test.ts`, using the local `vitest.config.ts`). `@swiperkit/data` is a devDependency (`workspace:*`). **Theme scoping.** The app shell owns the variant attribute. `Game.tsx` renders `<div data-app="<app id>" data-theme-variant={variant}>` as the app root, so the variant covers the whole page, footer toggle and data credit included. `SwipeSession` also sets `data-sk-variant` on its own root, but only as a state hook (variant copy, tests); no theme CSS selects on it. `theme.css` scopes the neutral tokens to `[data-app="starter"]` and the Haunted illustration remap to `[data-theme-variant="haunted"] [data-app="starter"]`. `@swiperkit/ui/haunted.css` (palette swap, motif hooks) loads after `theme.css`. The data credit and the variant toggle sit in a footer row below the session inside `Game.tsx`, not in `layout.tsx`.

**Placeholder scope.** `theme.css` keeps `[data-app="starter"]` after `create-app.mjs` copies it (the script rewrites only the three files above), and `app.test.ts` fails with "rename the scope in theme.css to your app id" until the generator rewrites the scope to the app id (procedure step 7).

`useThemeVariant(id, storageKey)` in `app/Game.tsx` reads `?theme=<id>` after mount, else the remembered choice in `localStorage`, and returns `[variant | undefined, set]`.

Placeholder config, valid and minimal:

```ts
// swiper.config.ts (template)
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: { id: "starter", name: "Starter", instruction: "Sort each card left or right." },
  deck,
  mode: "classification",
  actions: [
    { id: "left-choice",  label: "Left choice",  direction: "left",  key: "ArrowLeft" },
    { id: "right-choice", label: "Right choice", direction: "right", key: "ArrowRight" },
  ],
  expected: { rules: [
    { when: { field: "meta.kind", eq: "a" }, action: "left-choice" },
    { when: { field: "meta.kind", eq: "b" }, action: "right-choice" },
  ], otherwise: "skip-card" },
  effects: { onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "expected" }],
             onWrong:   [{ streak: "reset" }, { review: true }, { tally: "expected" }] },
  order: { strategy: "shuffle" },
  result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "expected" }],
  theme: { id: "starter", variants: [{ id: "haunted", label: "Haunted" }] },
});
```

### Site build and landing page

All apps are served by one Vercel project `swiperkit` at the repo root (ADR 0001 "Hosting: one site, one path per app"). `scripts/build-site.mjs` (App Builder) holds the app list, one entry per app (folder, path; today `foodsense-app` `/foodsense/`, `traveltaste-app` `/traveltaste/`, `recycle-app` `/which-bin/`). For each entry it builds the app with `SWIPERKIT_BASE_PATH=<path>` and copies its `out/` into `dist/site/<path>/`, then copies the landing page from `site/` to `dist/site/`. The template's `next.config.ts` reads `SWIPERKIT_BASE_PATH` so every generated app inherits it. The landing page is static, makes no third-party request and links to each app; the App Builder builds `site/` and the Designer reviews it (task 7.2). Production is public; previews require Vercel Authentication.

### `create-app.mjs`

1. Validate `<name>` (`^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$`) and that `<repo>/<name>-app` does not exist.
2. Walk `templates/next-app/` in sorted order, skipping `node_modules`, `.next`, `out`, `create-app.mjs` and `create-app.test.ts` (the `EXCLUDED` set); copy bytes.
3. In exactly three files, replace the token `starter` where it is the app id: `package.json` `"name": "starter-app"`; `deck.config.ts` `id: "starter"`; `swiper.config.ts` `id: "starter"` (twice: `app.id`, `theme.id`). Literal string replacement of those quoted forms only.
4. Print next steps. No network, no `pnpm install` (the caller runs it; the workspace glob picks the folder up).

The placeholder `deck.json` still says `id: "starter"`, so the copied app fails `checkDeckAgainstConfig` until `deck:build` runs: the first test failure points the builder at the right next step.

## Generator skill: `.kiro/skills/swiperkit-app-generator/`

```text
.kiro/skills/swiperkit-app-generator/
  SKILL.md               front matter (name, description, contract-version: 1), Contract, Procedure, Stop rules
  references/brief.md    the brief format with one filled example
  references/report.md   how to read deck.report.json and what to change for each warning
  references/checklist.md the final checklist pasted into GENERATION.md
```

### Contract

| | |
|---|---|
| Inputs | `brief`: path to `briefs/<name>/BRIEF.md`; `sample`: path to a JSON, JSONL or CSV file with ≥ 40 records; optional `name` (default: the brief folder name) |
| Outputs | `<name>-app/` (all template files, filled), `<name>-app/data/raw/<sample file>`, `deck.json`, `deck.report.json`, `boundary-words.json`, `GENERATION.md`, `e2e/<name>.spec.ts` (all inside `<name>-app/`) |
| Exit states | `generated`, `needs-input` (with the missing piece), `core-gap` (with the generic capability) |
| Never writes | `packages/**`, other `*-app/` folders, `templates/**`, `briefs/**` (read only), root `e2e/`, root files, `.kiro/**` |

### Procedure (what SKILL.md says, condensed)

1. **Read.** Parse the brief sections. Load the sample, list its fields with fill rates and 3 example values each. Stop `needs-input` on a missing Audience, Decision or Dataset licence.
2. **Copy.** `node templates/next-app/create-app.mjs <name>`, then `pnpm install`.
3. **Decide the mode** (Req 5.1) and the actions. Log the reasoning in one paragraph.
4. **Data scripts.** Copy the sample into `data/raw/`; fill `data/raw/SOURCE.md`; write `data/prepare.mjs` only for flattening, joining or cleaning text (strip markup, decode entities, trim to one sentence); write `data/fetch.mjs` with the real request so the sample can be refreshed.
5. **Configs.** Map only observed fields; put rule inputs in `meta`; choose `select` (size 20–30, `balanceBy`); write expected rules or trait effects; choose order, feedback and results; validate with `parseAppConfig`.
6. **Build loop.** `deck:build`, read the report, change one thing, repeat (≤ 5). `references/report.md` lists the usual fixes: `shortfall` → widen the filter or lower the size; `unbalanced-answers` → `balanceBy: "expected"` or a tighter rule for the dominant answer; many `missing-required` drops → map a different field.
7. **Look and words.** `theme.css` palette (distinct, AA), copy, Haunted copy map, `ATTRIBUTION.md`, `README.md`.
8. **Tests.** Copy QA's smoke template to `<name>-app/e2e/<name>.spec.ts`, fill the app name, card count and action keys. Run `pnpm check` and the e2e spec (`pnpm exec playwright test -c e2e/playwright.config.ts <name>-app/e2e`).
9. **Prove.** Write `boundary-words.json` (domain words from the brief, for example `recycling`, `compost`; never a word that also names a code concept, such as `bin`, which `packages/data` uses for its CLI entry); core-untouched proof and `pnpm check:boundaries`; paste outputs.
10. **Close.** Write the final state and the checklist into `GENERATION.md`.

Stop rules: never edit outside the outputs; never weaken a test or the schema to pass; never invent data values; never use an image not made in this run; at most 5 build iterations.

### `GENERATION.md` template

```md
# Generation log: <name>
State: generated | needs-input | core-gap
Base: <commit>   Date: <YYYY-MM-DD>   Skill contract: 1
## Brief           path, one-line summary
## Sample          path, records, fields with fill rate
## Decisions       mode and why; actions; map (field -> sample field, fill rate); rules or effects; order; feedback; results
## Build iterations | # | selected | per answer | warnings | change |
## Look and words  palette and contrast result; copy; Haunted map
## Tests           app.test.ts, pnpm check, e2e
## Core untouched  $ git diff --stat <base> -- packages/   (empty)
                   $ git status --porcelain -- packages/   (empty)
                   $ pnpm check:boundaries                 (passed)
## Gaps            (core-gap or needs-input details, else "none")
```

## Hooks

```json
// .kiro/hooks/new-swiperkit-app.kiro.hook
{
  "enabled": true,
  "name": "New SwiperKit app from a brief",
  "description": "Generate a SwiperKit app folder from briefs/<name>/BRIEF.md and its sample, with no changes to packages/.",
  "version": "1",
  "when": { "type": "userTriggered" },
  "then": { "type": "askAgent", "prompt": "Use the swiperkit-app-generator skill. Ask which brief under briefs/ to use if it is not named. Follow the skill's Contract and Stop rules exactly, write GENERATION.md, and finish with the core-untouched proof." }
}
```

```json
// .kiro/hooks/generated-app-guard.kiro.hook
{
  "enabled": true,
  "name": "Generated app guard",
  "description": "When an app folder changes, prove packages/ is untouched and the boundary check still passes.",
  "version": "1",
  "when": { "type": "fileEdited", "patterns": ["*-app/**"] },
  "then": { "type": "askAgent", "prompt": "An app folder changed. Run the core-untouched proof: `git status --porcelain -- packages/`, `git diff --stat HEAD -- packages/`, and, when the changed app's GENERATION.md has a real `Base:` commit (not TODO and not 'hand-built'), `git diff --stat <that commit> -- packages/`. Then run `pnpm check:boundaries`. Report any output under packages/ and which app change caused it, and any boundary violation with its file and line. Do not revert or edit files you did not change, and do not touch packages/ yourself. If everything is empty and passes, say so in one line." }
}
```

The existing `app-definition-validate` hook already validates `*-app/swiper.config.ts`, `deck.config.ts` and `deck.json`; the guard does not repeat that.

## Briefs

```md
# Brief: recycle
## Audience     Kids 7–11 and their families, at home.
## Goal         Learn which bin common household things go in.
## Decision     For each object: Recycling, Compost or Garbage. Objective, from the city's sorting data.
## Tone         Friendly, short words, a little playful. No scolding.
## Dataset      <dataset name>, <URL>, licence <name + URL>. Sample: sample.json.
## Constraints  20–30 cards. No brands. No hazardous items. Say "check your local rules" once.
```

## Third app: `recycle-app/`

**Dataset (to be verified in task 4.1).** Primary: the City of Toronto "Waste Wizard" lookup data on the Toronto Open Data portal, published under the Open Government Licence – Toronto, which allows reuse with attribution. Verified in task 4.1 (`briefs/recycle/BRIEF.md`): the portal publishes JSON and XLSX, **no CSV**, so the third app reads the JSON file and the CSV reader is not exercised by it (Req 12.3 is still met by a dataset neither other app uses). Each record has `id`, `item` (the name), `category` (the bin), `instructions` (an array of plain sentences, no HTML), plus `image`, `popular` and `find_out`, which are not used. Reason: the design was written from memory and the brief records what the file contains. Fallback if the licence or format does not hold: Wikidata household objects (CC0) with "made from material" (P186), with rules over the material instead of a published bin label.

Proposed generated config (what a healthy run should converge to):

```ts
// deck.config.ts
map: {
  id: "id", title: "item", explanation: "instructions",               // prepare.mjs joins the sentences with a space (see below)
  meta: { bin: "category" },
  source: { dataset: "toronto-waste-wizard", idField: "id" },
},
select: {
  filter: { all: [
    { field: "category", in: ["Blue Bin", "Green Bin", "Garbage Bin"] },
    { not: { field: "item", contains: "®" } },
  ] },
  balanceBy: "expected", size: 24, seed: 7, dedupeBy: "title",
},

// swiper.config.ts
app: { id: "recycle", name: "Which Bin?", instruction: "Pick the bin for each thing. Check your local rules too." },
mode: "classification",
actions: [
  { id: "garbage", label: "Garbage",   direction: "left",  key: "ArrowLeft" },
  { id: "recycle", label: "Recycling", direction: "right", key: "ArrowRight" },
  { id: "compost", label: "Compost",   direction: "up",    key: "ArrowUp" },
],
expected: { rules: [
  { when: { field: "meta.bin", eq: "Blue Bin" },  action: "recycle" },
  { when: { field: "meta.bin", eq: "Green Bin" }, action: "compost" },
  { when: { field: "meta.bin", eq: "Garbage Bin" }, action: "garbage" },
], otherwise: "skip-card" },
effects: { onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "expected" }],
           onWrong:   [{ streak: "reset" }, { review: true }, { tally: "expected" }] },
feedback: { timing: "pause" },
order: { strategy: "shuffle" },
result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "expected" }],
theme: { id: "recycle", variants: [{ id: "haunted", label: "Haunted" }] },
```

Findings from the verified dataset (reasons in brackets):

- The bin value is `Garbage Bin`, not `Garbage`, in `select.filter` and `expected.rules` [the file uses `Garbage Bin` for 783 records; `Garbage` is 2 other records].
- `select.filter` reads raw record fields, so it uses `item` and `category`; `map.title` reads `item`; `meta.bin` reads `category` [field names in the file]. `dedupeBy: "title"` still names the mapped card field.
- `instructions` is an array, and the swiper-data map defines text coercion only for `tags` (array to list), not for `explanation`. So `data/prepare.mjs` (app code) joins the sentences with a single space and replaces U+00A0 with a normal space; `map.explanation` then reads a string [no `map` change, no new operator].
- `category` has spelling variants in the full file (`Garbage`, `Oversized item`, `Not accepted`, `Not Accepted ` with a trailing space). All are non-target, and `in` is exact, so they are dropped with the other categories and shown as filter drops in the report [no normalisation needed; do not trim or lower-case `category`].

Rehearsal brief (`briefs/rehearsal/`, Wikidata instrument families, CC0): the rule language has no starts-with test, so the Hornbostel-Sachs first digit cannot be read directly. The generator lists the exact `hs` values from the sample under `in` in each `expected.rules` entry. This is the accepted approach; no operator is added [the language stays small, and the sample is the closed set the deck is built from].

Why these choices show the skeleton: three actions including `up` (neither other app), `pause` feedback (FoodSense and TravelTaste use `inline`), `shuffle` order (they use `balanced` and `adaptive`), a different dataset and reader, and the default card face and results with no slots. `category-breakdown` by `expected` gives "strong" and "to review" per bin without showing the bin on the card. If swiper-ui cannot render a third direction in time, the fallback is two actions (Recycling, Garbage) with Green Bin records filtered out; the log records the reason.

## Requirements on other specs and root files

| # | Owner | Need | Used by | Resolution |
|---|---|---|---|---|
| D1 | swiper-data | CSV reader with header row, UTF-8, quoted fields; JSON and JSONL readers | Req 12.3 | swiper-data Req 3–6 (JSON, NDJSON, CSV readers) |
| D2 | swiper-data | `swiperkit-deck build` / `--check` callable via `pnpm --filter <app> deck:build`; exit codes as drafted (0, 1, 2, 3) so the skill can branch on them | Req 7 | swiper-data Req 18.1, 18.7 (`tsx` scripts, exit codes 0–3) |
| D3 | swiper-data | Report warnings named stably (`shortfall`, `unbalanced-answers`, `deck-size-outside-recommended`) and drop reasons with samples, documented in its design so `references/report.md` can cite them | Req 7.2–7.4 | swiper-data Req 9, 17.4, design "Build report" |
| U1 | swiper-ui | Default card face without a slot: title and description, never `category`, `expected` or `meta`; default classification results (score and review list) that look finished | Req 12.4 | swiper-ui Req 5.2, 17 (default face and results) |
| U2 | swiper-ui | Three and four actions: `up` / `down` buttons, keys and drag, laid out within the shared grammar | Req 12, design fallback | swiper-ui Req 6, 9, 10 (any declared direction) |
| U3 | swiper-ui | `pause` feedback with a focusable Next control bound to Enter | Req 12.5 | swiper-ui Req 14.5, 10 |
| U4 | swiper-ui | Variant toggle and variant hook (FoodSense U4), copy keys stable before ~Nov 20 | Req 1.5, 8.3 | Toggle: swiper-ui Req 20.6; hook in the template's `app/Game.tsx` (swiper-ui U7); copy keys fixed by the approved swiper-ui |
| S1 | swiper-schema | No change. `actions` 2–4, `tally` over `expected`, `category-breakdown.by: "expected"` are already valid | Req 12 | No change needed |
| Q1 | QA (`e2e/`) | `e2e/support/serve.mjs` (static server for `out/`, Node built-ins), `e2e/support/play.ts` (keyboard play-through helper), `e2e/templates/app-smoke.spec.ts` | Req 9.2 | Tasks 2.1–2.3 (QA), plus `e2e/playwright.config.ts` |
| P1 | Producer | `pnpm-workspace.yaml`: add `templates/*` and `*-app` | Req 1.2, 2 | Done (2026-11-02) |
| P2 | Producer | Root `vitest.config.ts` includes `*-app/**/*.test.ts` and `templates/**/*.test.ts`; `tsconfig.json` references apps and the template | Req 1.7 | Done (2026-11-02); the Producer adds `tsconfig.json` references as each package and app lands |
| P3 | Producer | `scripts/check-boundaries.mjs`: match any `*-app` folder in the app-import rule (today it names the two apps), and read extra domain words from a list each app can append to (`scripts/domain-words.txt`), so the third app's words (recycle, compost, bin) are guarded too | Req 10.2, 10.4 | Done (2026-11-02) as per-app `<app>/boundary-words.json` (JSON array of lowercase words, Curator-owned) instead of `scripts/domain-words.txt` |
| P4 | Producer | Root devDependency `@playwright/test`; `pnpm check` runs each app's `deck:check` | Req 7.5, 9 | Done (2026-11-02): `pnpm check` runs `pnpm -r --if-present deck:check` |
| P5 | Producer | Ownership of `briefs/` (proposed Curator), `.kiro/skills/swiperkit-app-generator/` and the two hooks (proposed: App Builder drafts, Producer merges, per crew.md) | Req 3, 11, 12.1 | Done (2026-11-02) in `crew.md`: `briefs/` Curator; skill and the generator's hooks App Builder |

## Resolved decisions

All decided on 2026-11-02. Q3, Q5, Q6 and the Curator's expected-rules block are Producer decisions; G1 follows from the `crew.md` ownership update of the same day; the rest are this spec's proposed answers, accepted.

| # | Question | Decision | Date |
|---|---|---|---|
| Q1 | Should the generator be a script instead of a skill? | A skill. The deterministic parts (copy, build, check) are already commands; Studio calls the same skill. | 2026-11-02 |
| Q2 | Where do briefs and samples live? | `briefs/<name>/` at the repo root, committed, owned by the Curator. The generator only reads them; generated apps copy the sample into their own `data/raw/`. | 2026-11-02 |
| Q3 | Who owns the per-app e2e file the generator writes? | QA owns `*-app/e2e/` (`crew.md`). The generator writes `<name>-app/e2e/<name>.spec.ts` from QA's template; QA reviews it (task 6.1). Shared helpers and `e2e/playwright.config.ts` stay in root `e2e/`. | 2026-11-02 |
| Q4 | Does the template's placeholder app need a deploy? | No. It is built and tested in `pnpm check` only. | 2026-11-02 |
| Q5 | Is `userTriggered` the right hook type? | Keep `userTriggered`; task 3.4 verifies it in this Kiro version, with the fallback of a `fileCreated` hook on `briefs/*/BRIEF.md`. Verified: the installed Kiro hook schema has `userTriggered`, and `.kiro/hooks/new-swiperkit-app.kiro.hook` uses it, so the fallback is unused. | 2026-11-02 |
| Q6 | Toronto Waste Wizard licence and fields are from memory. | Keep it as primary. The Curator verifies URL, licence text, fields and availability in task 4.1; fallback Wikidata household objects (CC0). | 2026-11-02 |
| Q7 | Should the generator draw art? | No for the third app (Req 12.4). Art is optional in the skill and must be original flat SVG. | 2026-11-02 |
| Q8 | How is the base commit chosen for the proof? | The commit recorded at the start of the run: `git rev-parse HEAD`, written as the `Base:` line of `GENERATION.md` (SKILL.md, procedure step 1). Not `git merge-base HEAD main`: on a phase branch that diff includes the whole phase, so the proof would never be empty. The "Generated app guard" hook reads the `Base:` commit from the changed app's `GENERATION.md` (skipping TODO and 'hand-built') and also checks `git diff --stat HEAD -- packages/` and `git status --porcelain -- packages/`. | 2026-11-02 |
| Q9 | Should `create-app.mjs` live at the repo root? | Keep it inside the template. A root alias `pnpm new-app` is optional for the Producer. | 2026-11-02 |
| Q10 | Does the generator need a programmatic `@swiperkit/data` API? | Not for the MVP: the CLI and the report file are enough. | 2026-11-02 |
| Q11 | Generated theme or preset list? | Generated under the AA test, reviewed by the Designer (task 5.4). | 2026-11-02 |
| Q12 | Which attribute scopes the theme CSS: `data-sk-variant` on the session root, or `data-theme-variant` on the app root? | `data-theme-variant` set by the app shell on the app root (Producer, 2026-11-02, after the Designer's `haunted.css` and the three `theme.css` files shipped). The variant must cover the footer toggle and data credit, which sit outside the session root. `data-sk-variant` stays on the session root as swiper-ui's state hook. | 2026-11-02 |
| G1 | A generation run writes files that `crew.md` gives to other mates in a generated app (`deck.config.ts`, `data/`, `deck.json`, `deck.report.json`, `ATTRIBUTION.md`, `boundary-words.json` and the `expected` block: Curator; `theme.css`: Designer; `e2e/`: QA). | The App Builder runs the generator, which writes the whole folder in one run (task 5.1). Each owner reviews their files in that PR (Curator 5.3, Designer 5.4, QA 6.1) and asks for changes through a re-run, not hand edits, except typos. | 2026-11-02 |
| Q13 | Why does the app-name rule forbid leading, trailing and doubled hyphens? | Derived names trim leading and trailing `-`, and the pattern is `^[a-z](?:[a-z0-9]\|-(?=[a-z0-9])){1,30}$` (2 to 31 characters). Generator run c10 turned `# Brief: Which Bin?` into `which-bin-` and the folder `which-bin--app`; fixed in 4ecd32d. | 2026-11-02 |

No open questions remain.

## Non-goals for now

Two optional kit improvements the App Builder found while generating the sample apps. Neither is planned; the workarounds below are accepted.

| Idea | Why not now | Workaround in use |
|---|---|---|
| A starts-with operator in the rule language (swiper-schema) | The language stays small and the sample is a closed set. | List the exact values under `in` and say so in the log (SKILL.md "Rule language"). |
| A `map.id` that can take the last segment of a URI (swiper-data) | Not needed for the MVP; the generator can clean ids itself. | `data/prepare.mjs` writes an `id` made from the last URI segment and keeps the URI as `source.url` (SKILL.md, "Prepared" fields). |
