# Generation log: recycle

State: generated
Base: e881bb8a2e5856b692efc181d017ee39cc872449   Date: 2026-11-02   Skill contract: 1

Run by the App Builder crew mate in Kiro Crew, directly from `.kiro/skills/swiperkit-app-generator/SKILL.md` (steps 1 to 10, in order). The `new-swiperkit-app` hook loads the same skill; it cannot fire outside the IDE, so the procedure was run without it. Branch `crew/app-builder/g5-recycle`, cut from `phase/1-foundation` at the base above. Working tree was clean at the start. The run took about 5 minutes from the first read (16:05 CET) to the green `pnpm check` and `pnpm test:e2e` (16:10 CET), before this log was written.

## Brief

`briefs/recycle/BRIEF.md`: "Which Bin?", sorting household items into Recycling, Garbage or Compost, for kids about 8 and up and their families. Audience, Goal, Decision, Tone, Dataset and Constraints are all present. Dataset: City of Toronto Waste Wizard, Open Government Licence – Toronto (reuse with attribution allowed, commercial use included), retrieved 2026-11-02.

## Sample

`briefs/recycle/sample.json`, copied to `data/raw/sample.json` unmodified. 54 records, JSON array, ids unique (54 distinct). Fill rate per field (present and not empty):

| Field | Filled | Note |
|---|---|---|
| `id` | 54/54 (100%) | `A0012` style, matches the card id pattern |
| `item` | 54/54 (100%) | e.g. "baby food glass jar", "cereal boxes", "paper coffee cup sleeves" |
| `category` | 54/54 (100%) | `Blue Bin` 14, `Green Bin` 14, `Garbage Bin` 14, `HHW` 3, `Electronic Waste` 3, `Oversized Item` 2, `Yard Waste` 2, `Depot` 1, `Not Accepted` 1 |
| `instructions` | 54/54 (100%) | array of sentences |
| `image` | 54/54 (100%) | not used (Req 12.4, brief) |
| `popular` | 54/54 (100%) | boolean, not used |
| `find_out` | 0/54 (0%) | empty everywhere, not used |

The sample has no U+00A0 and no registered-trademark sign. It has typographic apostrophes (`building’s`) in 5 records, all non-target categories; kept as published.

## Decisions

- **Mode `classification`** (SKILL step 3): the brief says the City publishes a bin for every item, so the answer is objective. The `category` field carries it.
- **Actions** (brief table, so its directions and keys are used): `recycle` "Recycling" right ArrowRight; `garbage` "Garbage" left ArrowLeft; `compost` "Compost" up ArrowUp. Labels are the brief's words. Three actions, no two-action fallback needed.
- **Feedback `pause`**: the brief wants the player to read the City's rule after the answer (SKILL step 3: pause when the player should read why). **Order `shuffle`** for a quiz (SKILL step 3).
- **Prepared input path** (SKILL step 4): `instructions` is an array and `map` cannot join an array (SKILL step 5), so `data/prepare.mjs` joins the sentences with one space, turns U+00A0 into a space, and writes `data/records.json`. Nothing else is changed. `category` is not trimmed or case-folded (`in` compares exactly; the brief says the variants are all non-target).
- **Map** (field read, fill rate): `id` reads `id` (100%); `title` reads `item` (100%); `explanation` reads `instructions`, joined (100%); `meta.bin` reads `category` (100%); `source` is `{ dataset: "toronto-waste-wizard", idField: "id" }`. No `description` (the item name stands alone, and the instructions would reveal the bin). No images, tags or traits. Title and explanation come from the dataset; the prompt, hints, sublabels, state and result lines are my own wording.
- **Filter** on the raw record: `category` in `Blue Bin`, `Green Bin`, `Garbage Bin`, and `item` does not contain `®` (brief "Things the generator must handle"). Chosen because the brief and the design name this filter; the rules still run over the same three values.
- **Rules** over the mapped `meta.bin` (SKILL step 5: rule inputs live in `meta`): `Blue Bin` is `recycle`, `Green Bin` is `compost`, `Garbage Bin` is `garbage`; `otherwise: "skip-card"`. The value is `Garbage Bin`, not `Garbage` (brief, sample wins).
- **Size 24, seed 2026, `balanceBy: "expected"`, `dedupeBy: "title"`**: size 24 is inside 20 to 30 and the design's proposal; seed 2026 is the SKILL default (the design proposed 7, but the SKILL says use 2026 without a reason, and none exists); `dedupeBy: "title"` because item names can repeat in the full file. 24 divides by 3, so 8 per answer.
- **Effects and result**: the template's `onCorrect`, `onWrong`, `score-summary` and `category-breakdown` by `expected`, as the SKILL gives them.
- **No custom function, no slots** (SKILL step 5 and step 7): `registry.ts` stays `defineRegistry({})`; the default card face and results are used. The bin is never on the card face; the explanation (which often names the bin) shows only after the answer.
- **`data/fetch.mjs`** now holds the real GET of the data file, writing `data/raw/waste-wizard.json` (a different name from the sample, so running it does not overwrite the Curator's sample). It was not run (SKILL step 4.4). The sample is the Curator's selection, so `deck:build` reads `sample.json`.
- **"Check your local rules too."** appears once, in `app.instruction` (SKILL step 7, closing line). `hint.first` is a different sentence.
- **Attribution in the app**: `DATA_CREDIT` in `app/Game.tsx` carries the dataset name and the exact attribution line (the brief requires it in the app).

## Build iterations

| # | selected | per answer | warnings | change |
|---|---|---|---|---|
| 1 | 24 | recycle 8, garbage 8, compost 8 | none | first build, no change needed |

Counts from `deck.report.json`: read 54, filtered out 12, dropped 0, candidates 42, requested 24, selected 24. Filtered out by `select.filter`: the 12 non-target records (`HHW` 3, `Electronic Waste` 3, `Oversized Item` 2, `Yard Waste` 2, `Depot` 1, `Not Accepted` 1). Drops by reason: none (`drops` is empty, `expected.undecided` is 0). Rule hits: `Blue Bin` 14, `Green Bin` 14, `Garbage Bin` 14. Balance: 14 available per answer, 8 selected each. `deck:check` exit 0.

Note: the non-target records appear in the report as `filteredOut` (12), not under `drops`, because the filter removes them before the rules run. See Gaps.

## Look and words

- **Palette** (distinct from FoodSense's warm cream with orange and TravelTaste's dark navy with gold): pale mint page `#eaf3ee`, white card, deep green-black ink `#14261c`, teal accent `#0d6b6b`, good `#1b6e3a`, bad `#a8321b`, focus `#0b57a8`; art roles teal, mint and amber. Tokens only, scoped to `[data-app="recycle"]`; the Haunted block kept under `[data-theme-variant="haunted"] [data-app="recycle"]` with the template's art values (the Haunted palette comes from `@swiperkit/ui/haunted.css`). Contrast: the theme tests in `app.test.ts` (every pair in `required-pairs.json`, neutral and Haunted, AA) pass on the first try; no palette iteration was needed.
- **Copy**: prompt, `hint.first`, `action.<id>.sub` for all three (blue bin, garbage bin, green bin), `feedback.correct` and `.wrong` without a full stop, stat sentences, result lines (`results.score.high/mid/low`, review lines), `state.loading/empty/error/resume.*`. Friendly, plain, no scolding, no emoji, no engine terms.
- **Haunted copy map** (`variants.haunted.*`): prompt, `hint.first`, three sublabels, three result lines, review title. Wording only; the action labels and rules are unchanged.

## Tests

- `pnpm --filter recycle-app test`: 17 passed, 1 skipped (the skipped test is the template-only one that expects placeholder markers).
- `pnpm --filter recycle-app build`: passes (static export).
- `recycle-app/e2e/recycle.spec.ts`, built from `e2e/templates/app-smoke.spec.ts` with only the CONFIG block changed (`APP_DIR` "recycle-app", `APP_ID` "recycle", `APP_NAME` "Which Bin?", `CARD_COUNT` 24, three actions with their keys, variant Haunted): 7 tests (keyboard play-through, accessible names, variant toggle, and the on-screen checks at 390x844 and 320x568). Passed in 7 of 8 runs. The one failed run (320x568, "plays every card with the card on screen") measured the card at 23x255 px, so `assertCardOnScreen` ran while the card was still animating; the next 7 consecutive runs and the full `pnpm test:e2e` (14 passed) were green. I did not change the spec or `e2e/support/`. See Gaps.
- `pnpm check`: exit 0. `pnpm test:e2e`: 14 passed.

## Core untouched

```text
$ git diff --stat e881bb8 -- packages/
(no output)
$ git status --porcelain -- packages/
(no output)
$ pnpm check:boundaries
> node scripts/check-boundaries.mjs
Boundary check passed: packages/ are domain-free and app-independent.
```

`boundary-words.json`: `recycle`, `recycling`, `compost`, `garbage`, `toronto`, `waste`, `wizard`. Each was checked with `git grep -niwl "<word>" -- packages/` (and without `-w`): 0 hits. `bin` was left out on purpose (5 hits in `packages/`), and so were `blue` (8) and `green` (7).

## Checklist

- [x] Brief read: Audience, Decision and Dataset present; licence allows reuse with attribution
- [x] Sample has at least 40 records; every map entry is logged with its sample field and fill rate
- [x] Mode, action ids, labels (plain words, no emoji), directions and keys logged with the reason
- [x] `deck.config.ts` and `swiper.config.ts` pass `parseAppConfig`; no custom function (or it is justified in the log)
- [x] Rule inputs are in `meta`; `select.size` is 20 to 30; `balanceBy` is set
- [x] `pnpm --filter recycle-app deck:build` is healthy: 20 to 30 selected, no `shortfall`, `unbalanced-answers` or `deck-size-outside-recommended`
- [x] Every build iteration (at most 5) is in the table with counts, warnings and the one change
- [x] `pnpm --filter recycle-app deck:check` exits 0; `deck.json` and `deck.report.json` are the committed files
- [x] `theme.css` is tokens only, scoped to `[data-app="recycle"]`, Haunted block kept; every token pair meets WCAG AA in both variants
- [x] `app.id`, `theme.id`, the folder id and the `theme.css` scope are all `recycle`
- [x] Copy is written (prompt, first-run line, sublabels, state screens, result lines) with a `variants.haunted.` map that changes wording only; no engine terms, no emoji
- [x] `ATTRIBUTION.md` has every section filled (source, licence with link, retrieval date, files, changes, own work); no placeholder
- [x] `README.md` has no placeholder; `app/Game.tsx` shows the real data credit; `package.json` description is the app's own
- [x] The placeholder grep over `recycle-app` matches only `app.test.ts`
- [x] No image or asset that was not made in this run
- [x] `pnpm --filter recycle-app test` passes (config, deck, compatibility, 20 to 30 cards, sources, contrast, no emoji, documents)
- [x] `recycle-app/e2e/recycle.spec.ts` built from `e2e/templates/app-smoke.spec.ts` (only the CONFIG block changed) and passes against `out/`, including 390x844 and 320x568
- [x] `pnpm check` passes
- [x] `recycle-app/boundary-words.json` written; no generic code word in it; `pnpm check:boundaries` passes
- [x] `git diff --stat e881bb8 -- packages/` printed nothing
- [x] `git status --porcelain -- packages/` printed nothing
- [x] Nothing was written outside `recycle-app/`, with one exception: `pnpm install` (SKILL step 2) added the `recycle-app` importer to the root `pnpm-lock.yaml`. It is committed on its own as a `chore`, as was done for the other two apps (commit 64550e8). See Gaps.
- [x] Base commit and date recorded in this log (not in `deck.json`)
- [x] Final state written: generated

## Gaps

State is `generated`. No `needs-input` or `core-gap`. Wording gaps found in the skill (to fix in the skill afterwards, not edited here):

1. **Lockfile vs "never writes root files".** Step 2 runs `pnpm install`, which adds an importer block to the root `pnpm-lock.yaml`; the Contract says the run never writes root files and step 10 says nothing was written outside `<name>-app/`. A frozen-lockfile install fails without that block. The skill should list `pnpm-lock.yaml` as an allowed generated side effect.
2. **Filtered versus dropped.** Step 6 says "expect and keep drops in the report" and the brief says non-target records show as dropped. With the filter the brief and design ask for, the 12 non-target records are `filteredOut`, `drops` is empty and `expected.undecided` is 0. The skill should say which counter holds the non-target records, or say to omit the filter when the report must show `no-rule-matched` drops.
3. **Seed.** Step 5 says use 2026, while `design.md` "Third app" proposes 7. Followed the skill; the skill and design should agree.
4. **Directions versus action order.** Step 3 says "first action left, second right, third up" but the brief's table fixes `recycle` right, `garbage` left. I followed the brief (the "if the brief's table fixes the direction" clause). The order of the actions in the file follows the brief's table; the skill does not say whether the array order matters for display.
5. **`app.description` and `copy`.** Step 7 lists the copy keys but not `app.description`; I set it as FoodSense does. The skill's "Copy" paragraph says to put `instruction` and `description` in `app` without saying the schema accepts them; `parseAppConfig` accepted both.
6. **`fetch.mjs` file name.** Step 4.4 says to put the real request in `FILES` without saying what file name to write. A name equal to the sample's would overwrite the Curator's selection, so I used `waste-wizard.json`. The skill should say so.
7. **Rule on shell edits.** Step 7 says to change only `DATA_CREDIT` in `app/Game.tsx`, but the brief asks for the exact attribution line in the app; the credit is long (one line, 96 characters) and the skill gives no length limit. It fits at both viewports.
8. **e2e flake (not a skill gap, a support gap).** `assertCardOnScreen` in `e2e/support/play.ts` measured the card mid-animation once in 8 runs (23x255 px at 320x568). It needs to wait for the card to settle. Not touched here.
