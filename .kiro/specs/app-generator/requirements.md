Status: approved

# Requirements: app-generator

## Introduction

The app generator is the P0 headline of the demo (PRD §0 amendment 1, §10 "Kiro-powered app creation", §16, §20 1:40–2:20): given a short brief and a dataset sample, Kiro produces a new, working SwiperKit app folder with **zero changes under `packages/`**, and proves it. It has three parts:

1. `templates/next-app/`: the shared app skeleton every app is copied from (FoodSense, TravelTaste and generated apps), plus a copy script.
2. A Kiro skill (`.kiro/skills/swiperkit-app-generator/`) and two Kiro hooks that drive and guard the generation, following `.kiro/steering/app-authoring.md` "Generating a new app".
3. The demo third app, `recycle-app`, generated from a committed brief for "identifying recyclable household objects", as the acceptance test of parts 1 and 2.

SwiperKit Studio (the separate Kiro Crew app repo) will call the same skill later. Studio itself is out of scope; this spec only fixes the skill's input and output contract so Studio can rely on it.

Sources: `docs/prd.md` §0, §10, §16, §20, §21; ADR 0002 "How a third app is made"; `.kiro/steering/app-authoring.md`, `structure.md`, `tech.md`, `testing.md`, `hackathon-compliance.md`, `kiro-workflow.md`, `crew.md`; the approved swiper-schema and swiper-core contract; the foodsense and traveltaste specs, which use the template.

Glossary:

| Term | Meaning |
|---|---|
| Template | `templates/next-app/`, a runnable placeholder app that is also a workspace package |
| Brief | `briefs/<name>/BRIEF.md`: audience, goal, what a swipe decides, tone, dataset source and licence |
| Sample | `briefs/<name>/sample.*`: a slice of the dataset (JSON, JSONL or CSV), at least 40 records |
| Generator | The skill `swiperkit-app-generator` run by Kiro |
| Generation log | `<name>-app/GENERATION.md`: the generator's decisions, build-report iterations and the core-untouched proof |
| Base | The commit the run starts from: `git rev-parse HEAD` at the start of the run, written as the `Base:` line of `GENERATION.md`. Not `git merge-base HEAD main`, whose diff on a phase branch includes the whole phase |
| Core-untouched proof | `git diff --stat <base> -- packages/` and `git status --porcelain -- packages/` both empty |

## Requirements

### Requirement 1: Template skeleton

**User Story:** As an app builder, I want one runnable skeleton with the standard layout, so that every app starts the same way and a copy builds before any edit.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `templates/next-app/` with: `package.json`, `next.config.ts`, `tsconfig.json`, `deck.config.ts`, `swiper.config.ts`, `registry.ts`, `data/fetch.mjs`, `data/prepare.mjs`, `data/raw/sample.json`, `data/raw/SOURCE.md`, `data/records.json`, `deck.json`, `deck.report.json`, `theme.css`, `slots/README.md`, `app/layout.tsx`, `app/page.tsx`, `app/Game.tsx`, `app.test.ts`, `vitest.config.ts`, `ATTRIBUTION.md`, `README.md`, `GENERATION.md` and `create-app.mjs`.
2. THE SYSTEM SHALL make the template a workspace package whose placeholder content (20 generic records, two placeholder actions, a one-rule classification) builds a valid deck with `pnpm deck:build`, passes `app.test.ts`, and builds with `next build` as a static export.
3. THE SYSTEM SHALL configure `next.config.ts` with `output: "export"`, an optional `SWIPERKIT_BASE_PATH` read into `basePath` (unset builds at `/`) and `transpilePackages` for `@swiperkit/schema`, `@swiperkit/core` and `@swiperkit/ui`, and SHALL contain no API route, server action, middleware or network call at build.
4. THE SYSTEM SHALL limit runtime dependencies to `@swiperkit/*`, `next`, `react` and `react-dom`, with `@swiperkit/data` as a dev dependency.
5. THE SYSTEM SHALL keep `app/` to a layout, a static page and one client component that renders `<SwipeSession>`, the variant toggle and the data credit; it SHALL hold no game rule.
6. THE SYSTEM SHALL provide `theme.css` as the full `--sk-*` token list with neutral values, scoped to `[data-app="<app id>"]`, and a block under `[data-theme-variant="haunted"] [data-app="<app id>"]` that remaps the illustration roles, so that any app gets the Haunted variant by declaring it. The Haunted palette comes from `@swiperkit/ui/haunted.css`, which `app/layout.tsx` loads after `theme.css`; the app shell sets `data-theme-variant` on the app root (Req 1.5).
7. THE SYSTEM SHALL provide in `app.test.ts` generic checks that every app keeps: config parses, deck parses, `checkDeckAgainstConfig` is `[]`, card count is 20 to 30, every card has `source`, contrast of the token pairs in both variants, and no emoji in config copy or deck text.
8. THE SYSTEM SHALL contain no application-domain content: placeholder names are generic ("Example item 1", "Left choice", "Right choice").
9. THE SYSTEM SHALL provide `ATTRIBUTION.md`, `README.md` and `GENERATION.md` as templates with the required headings and `TODO` markers, and `app.test.ts` SHALL fail WHEN an app (not the template) still contains a `TODO` marker in `ATTRIBUTION.md` or `README.md`.

### Requirement 2: Copy script

**User Story:** As the generator or a builder, I want one command that creates a correctly renamed app folder, so that no step of the copy is done by hand.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `node templates/next-app/create-app.mjs <name>` that copies the template to `<name>-app/`, excluding `node_modules/`, `.next/`, `out/` and `create-app.mjs` itself.
2. THE SYSTEM SHALL replace the placeholder id `starter` with `<name>` in `package.json` (`<name>-app`), `deck.config.ts` (`id`) and `swiper.config.ts` (`app.id`, `theme.id`), and nowhere else.
3. IF `<name>` does not match `^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$`, or `<name>-app/` already exists, THEN THE SYSTEM SHALL exit non-zero without writing anything.
4. THE SYSTEM SHALL be deterministic (same template, same name, same bytes) and use only Node built-ins.
5. WHEN the copy succeeds THE SYSTEM SHALL print the next steps: `pnpm install`, `pnpm --filter <name>-app deck:build`, `pnpm --filter <name>-app test`.

### Requirement 3: Generator skill

**User Story:** As Kiro (and later SwiperKit Studio), I want a written procedure with a fixed input and output contract, so that a brief and a sample reliably become an app.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `.kiro/skills/swiperkit-app-generator/SKILL.md` with `name` and `description` front matter, a "Contract" section (inputs, outputs, exit states), the procedure in Requirements 4–10, and the stop rules.
2. THE SYSTEM SHALL take as input a brief path and a sample path, and SHALL produce exactly the outputs in design "Outputs".
3. THE SYSTEM SHALL end every run in one of three recorded states in the generation log: `generated` (all checks pass), `needs-input` (the brief or sample cannot support a playable deck; the gap is stated) or `core-gap` (a generic capability is missing; the request is written for the Spec Architect).
4. THE SYSTEM SHALL write only inside `<name>-app/` (including `<name>-app/e2e/`) and SHALL only read `briefs/` (the Curator commits briefs); IF a step would edit any other path THEN THE SYSTEM SHALL stop with state `core-gap` or `needs-input` instead.
5. THE SYSTEM SHALL follow `.kiro/steering/app-authoring.md`, `design.md`, `hackathon-compliance.md` and `structure.md`, and SHALL cite in the generation log which rule drove each non-obvious decision.

### Requirement 4: Brief and generation log

**User Story:** As a reviewer or a demo viewer, I want to see what was asked and what the generator decided, so that the generation is inspectable, not magic.

#### Acceptance Criteria

1. THE SYSTEM SHALL read the brief's sections Audience, Goal, Decision (what one swipe decides), Tone, Dataset (source URL and licence) and Constraints, and IF Audience, Decision or Dataset is missing THEN THE SYSTEM SHALL stop with state `needs-input` naming the missing section.
2. THE SYSTEM SHALL write `GENERATION.md` with: brief path and sample path, the mode chosen and why, the action ids and labels, the map with the sample field each entry reads, the rules or trait effects, each `deck:build` iteration (counts, warnings, what changed), the test results, the core-untouched proof output, and the final state.
3. THE SYSTEM SHALL record the base commit hash and the date of the run in `GENERATION.md` (not in `deck.json`).

### Requirement 5: Mode and actions

**User Story:** As an app author, I want the generator to pick the right game type and plain action words, so that the app fits the brief.

#### Acceptance Criteria

1. THE SYSTEM SHALL choose `classification` WHEN the brief's decision has an objective answer that the sample's fields or labels can derive, and `preference` WHEN the decision is a matter of taste; IF neither holds THEN THE SYSTEM SHALL stop with `needs-input`.
2. THE SYSTEM SHALL declare 2 to 4 actions, each with a semantic id, a plain everyday label from the brief's vocabulary, a direction and a key, using ArrowLeft and ArrowRight first and ArrowUp / ArrowDown only for a third or fourth answer.
3. THE SYSTEM SHALL use no engine terms in labels or copy, and no emoji anywhere.

### Requirement 6: Config authoring

**User Story:** As the crew, I want the generated configs to be ordinary, valid config, so that a generated app is indistinguishable in kind from FoodSense.

#### Acceptance Criteria

1. THE SYSTEM SHALL write `deck.config.ts` (input, map, select, optional catalog) and `swiper.config.ts` (mode, actions, expected rules or trait effects, feedback, order, result, theme, copy) using `defineDeckConfig` and `defineAppConfig`.
2. THE SYSTEM SHALL map only fields present in the sample, and SHALL record in the generation log, for each map entry, the sample field it reads and the share of sample records that have it.
3. WHEN mode is `classification` and the sample has no answer field THE SYSTEM SHALL derive answers with `expected.rules` over mapped fields and `otherwise: "skip-card"`; WHEN the sample has a label field THE SYSTEM SHALL still map it into `meta` and write rules over it, so that the report shows which labels were kept and dropped.
4. THE SYSTEM SHALL set `select.size` between 20 and 30 and `balanceBy` (`"expected"` in classification, a mapped field in preference).
5. THE SYSTEM SHALL register no custom function unless the brief cannot be met with the built-in stages, and SHALL justify any custom function in the generation log.
6. WHEN either config is written THE SYSTEM SHALL validate it with `parseAppConfig` and fix the config (never the schema) until it passes.

### Requirement 7: Build-report loop

**User Story:** As the generator, I want to iterate on the build report until the deck is healthy, so that the first deck is not just the first guess.

#### Acceptance Criteria

1. THE SYSTEM SHALL run `pnpm --filter <name>-app deck:build` after writing the configs and read `deck.report.json`.
2. THE SYSTEM SHALL treat the deck as healthy WHEN the build succeeds, `selected` is between 20 and 30, and the report has no `shortfall`, `unbalanced-answers` or `deck-size-outside-recommended` warning.
3. WHILE the deck is not healthy THE SYSTEM SHALL change one thing per iteration (a rule, a filter, the map, the size), rebuild, and log the counts and the change.
4. IF the deck is not healthy after 5 iterations THEN THE SYSTEM SHALL stop with `needs-input`, stating what the sample lacks (for example "only 9 records decide as Compost").
5. THE SYSTEM SHALL commit the final `deck.json` and `deck.report.json`, and `pnpm --filter <name>-app deck:check` SHALL exit 0.

### Requirement 8: Theme, copy and attribution

**User Story:** As a judge, I want a generated app that looks finished and credits its data, so that it meets the same bar as the hand-made apps.

#### Acceptance Criteria

1. THE SYSTEM SHALL write `theme.css` with a palette distinct from FoodSense and TravelTaste (one background, one card, one ink, one accent, plus good and bad) and keep the template's Haunted block.
2. THE SYSTEM SHALL meet WCAG AA for every token pair, proved by the template's contrast test, and fix the palette (not the test) until it passes.
3. THE SYSTEM SHALL write the copy: prompt, first-run line, action sublabels, state screens and result lines, plus a Haunted copy map under `variants.haunted.` that changes wording only.
4. THE SYSTEM SHALL write `ATTRIBUTION.md` with the dataset name, URL, licence with link, retrieval date, files holding the data and changes made, and SHALL stop with `needs-input` WHEN the brief's dataset licence is missing or does not permit reuse with attribution.
5. THE SYSTEM SHALL use no image it did not create; WHEN the app shows art it SHALL be original flat SVG or CSS shapes.

### Requirement 9: Tests

**User Story:** As QA, I want every generated app to come with the same smoke test, so that "generated" also means "proven playable".

#### Acceptance Criteria

1. THE SYSTEM SHALL keep the template's `app.test.ts` passing for the new app.
2. THE SYSTEM SHALL write `<name>-app/e2e/<name>.spec.ts` from QA's smoke template (`e2e/templates/app-smoke.spec.ts`): serve the static export, play every card with keys only, reach the results screen, and check accessible names of every action button and the variant toggle.
3. WHEN `pnpm check` and the new e2e spec pass THE SYSTEM SHALL record both results in the generation log.

### Requirement 10: Core-untouched proof

**User Story:** As a demo viewer, I want proof that the new app needed no change to the foundation, so that the skeleton claim is demonstrated, not stated.

#### Acceptance Criteria

1. WHEN generation ends in state `generated` THE SYSTEM SHALL run `git diff --stat <base> -- packages/` and `git status --porcelain -- packages/`, both SHALL print nothing, and THE SYSTEM SHALL paste both commands and their (empty) output into the generation log.
2. THE SYSTEM SHALL write `<name>-app/boundary-words.json` (a JSON array of lowercase domain words from the brief that no package may contain, avoiding words that also name generic code concepts), run `pnpm check:boundaries`, and record that it passed.
3. IF the generator concludes the app needs a package change THEN THE SYSTEM SHALL NOT edit `packages/`; it SHALL stop with `core-gap` and write, in the generation log, the generic capability needed, the stage of ADR 0002 it belongs to, and the smallest config field or extension point that would provide it.
4. THE SYSTEM SHALL add no application-domain word to `packages/` and SHALL import only public `@swiperkit/*` exports.

### Requirement 11: Kiro hooks

**User Story:** As a Kiro user, I want one button to start a generation and an automatic guard while it runs, so that the workflow is visible in the IDE and hard to get wrong.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `.kiro/hooks/new-swiperkit-app.kiro.hook`, a user-triggered hook that asks the agent to run the generator skill on a brief path the user names.
2. THE SYSTEM SHALL provide `.kiro/hooks/generated-app-guard.kiro.hook` that, WHEN a file under `*-app/` changes, asks the agent to run the core-untouched proof and `pnpm check:boundaries` and report any change under `packages/` without reverting other people's work.
3. THE SYSTEM SHALL keep both hooks enabled, versioned and described in `docs/kiro-usage.md` "Hooks" at the next milestone.

### Requirement 12: Demo third app

**User Story:** As a demo viewer, I want a real third app made from a brief about recyclable household objects, so that "spec in, new app out" is shown with a dataset neither other app uses.

#### Acceptance Criteria

1. THE SYSTEM SHALL commit `briefs/recycle/BRIEF.md` (audience kids and families; decision: which bin an object goes in; tone; dataset, URL and licence; constraints) and `briefs/recycle/sample.json` taken from the dataset in design "Third app".
2. WHEN the generator runs on that brief THE SYSTEM SHALL produce `recycle-app/` in state `generated`, with 20 to 30 cards, answers derived by rules from the dataset's bin labels, explanations taken from the dataset's own disposal instructions with markup removed, and a passing `pnpm check`.
3. THE SYSTEM SHALL use an input format or source that neither FoodSense nor TravelTaste uses, so the third app exercises a different reader or dataset.
4. THE SYSTEM SHALL use the template's default card face and results (no app slots), proving the defaults are a finished product on their own.
5. THE SYSTEM SHALL pass `recycle-app/e2e/recycle.spec.ts` against its static export.
6. THE SYSTEM SHALL show an empty core-untouched proof in `recycle-app/GENERATION.md` against the base of the generation branch.
7. THE SYSTEM SHALL serve `recycle-app/` from the shared SwiperKit site at the path `/which-bin/`, by adding it to the site build (Requirement 14), with no new Vercel project (P1: after FoodSense and TravelTaste are live).

### Requirement 13: Demo repeatability

**User Story:** As the Storyteller, I want the generation to be repeatable on camera, so that the demo shows it happening, not only its result.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a second short brief (`briefs/rehearsal/`) on a different topic, with its sample, for rehearsing the generation without overwriting `recycle-app/`.
2. WHEN the generator runs on a brief in a scratch worktree THE SYSTEM SHALL reach state `generated` or a clearly stated `needs-input` within 20 minutes of wall-clock time on a developer laptop.
3. THE SYSTEM SHALL let the demo show, in order: the brief, the hook starting the skill, the config files appearing, a `deck.report.json` iteration, the app running, and the empty core-untouched proof.

### Requirement 14: Site hosting for generated apps

**User Story:** As a judge, I want every app, including a generated one, under one public link, so that a new app needs a path and not a new project.

#### Acceptance Criteria

1. WHEN a generated app is added as one entry (folder, path) to the app list in `scripts/build-site.mjs` THE SYSTEM SHALL build it with `SWIPERKIT_BASE_PATH` set to that path and serve it from `dist/site/<path>/` on the `swiperkit` Vercel project.
2. THE SYSTEM SHALL need no new Vercel project, no Root Directory and no change under `packages/` for that app to be reachable.
3. THE SYSTEM SHALL serve a landing page from `site/` at `/` that links to each app in the app list, with no third-party request.
4. THE SYSTEM SHALL keep production public and require Vercel Authentication on previews (ADR 0001 "Hosting: one site, one path per app").

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | No LLM call inside any generated app at run time; generation happens in Kiro at authoring time only. |
| N2 | Determinism: re-running `deck:build` on a generated app gives a byte-identical deck; `create-app.mjs` is deterministic. |
| N3 | Template and skill contain no code or assets copied from earlier projects. |
| N4 | The template and the skill are domain-free; domain words appear only in an app folder (including its `e2e/`) and its brief. |
| N5 | The skill's contract (Requirement 3.1–3.3) is versioned in `SKILL.md` front matter so SwiperKit Studio can detect changes. |
