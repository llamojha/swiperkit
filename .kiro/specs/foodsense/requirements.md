Status: approved

# Requirements: foodsense

## Introduction

FoodSense is application 1 on SwiperKit: a classification game for kids and families. Each card is a real packaged or fresh food from Open Food Facts. The player sorts it as an **Everyday food** or a **Sometimes food**, sees at once whether they were right with a one-line reason, and ends with a score and a list of the foods to review. The answer for each card is derived at build time from rules over mapped nutrition fields, never typed in by hand.

FoodSense must contain no swipe, scoring or ordering logic. Behaviour comes from `deck.config.ts` and `swiper.config.ts`, validated by `@swiperkit/schema` and run by `@swiperkit/core` and `@swiperkit/ui`. Where this spec needs something from those packages, it is listed in design "Requirements on other specs" and is not assumed here.

Sources: `docs/prd.md` §0 (amendments 2, 4, 5), §7, §16, §20; `docs/decisions/0002-from-dataset-to-game.md`; `.kiro/steering/app-authoring.md`, `design.md`, `hackathon-compliance.md`, `tech.md`, `testing.md`; approved UX in `docs/design/README.md`, `docs/design/flows.md` §1 and §3, `docs/design/poc/foodsense.js`, `art-foodsense.js`, `theme-foodsense.css`, `haunted.css`, `haunted-copy.js`.

Glossary:

| Term | Meaning |
|---|---|
| OFF | Open Food Facts, the source dataset (Open Database Licence, ODbL 1.0; database contents under the Database Contents Licence) |
| Pinned list | `data/sources.json`: the product codes FoodSense fetches, chosen by the Curator |
| Raw subset | `data/raw/off-products.json`: the trimmed OFF records for the pinned list, committed |
| Overlay | `data/overlay.json`: per-code editorial fields written by the Curator (plain name, facts line, explanation, topic, art key) |
| Records | `data/records.json`: raw subset joined with the overlay by `data/prepare.mjs`; the deck build input |
| Group | One of the two answers: Everyday food (`everyday`) or Sometimes food (`sometimes`) |
| Haunted | The theme variant `haunted`: a palette swap, the ghost motif and a copy map |

## Requirements

### Requirement 1: App folder and dependencies

**User Story:** As the crew, I want FoodSense to be a standard SwiperKit app folder, so that it proves the skeleton instead of forking it.

#### Acceptance Criteria

1. THE SYSTEM SHALL live in `foodsense-app/` with the layout of `templates/next-app/` (app-generator Requirement 1): `deck.config.ts`, `swiper.config.ts`, `registry.ts`, `data/`, `deck.json`, `deck.report.json`, `theme.css`, `slots/`, `art/`, `app/`, `ATTRIBUTION.md`, `README.md`, `package.json`.
2. THE SYSTEM SHALL declare runtime dependencies only on `@swiperkit/*` workspace packages, `next` and `react` / `react-dom`.
3. THE SYSTEM SHALL import only the public exports of `@swiperkit/*` (no `@swiperkit/*/src/...` paths).
4. THE SYSTEM SHALL keep `app/` a thin shell: one layout and one page that render `<SwipeSession>` with the config, deck, registry, slots, copy and theme variant. Any game rule SHALL live in the two config files.
5. WHEN FoodSense is built, tested or deployed THE SYSTEM SHALL leave `git diff --stat main -- packages/` produced by FoodSense work empty; a missing capability SHALL be raised as a generic request on the owning package spec.

### Requirement 2: Dataset subset and fetch script

**User Story:** As the Curator, I want a reproducible, licensed subset of Open Food Facts, so that the deck is real data that anyone can re-fetch and check.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `data/fetch.mjs` that reads the pinned list and downloads each product from the OFF product API, requesting only the fields named in design "Data pipeline", and writes `data/raw/off-products.json` sorted by code.
2. THE SYSTEM SHALL record, at the top of `data/raw/off-products.json` and in `data/raw/SOURCE.md`, the base URL, the exact request template, the licence (ODbL 1.0, DbCL 1.0), the retrieval date and the pinned list's file name.
3. THE SYSTEM SHALL send a descriptive `User-Agent` header naming the project and a contact URL, as the OFF API asks, and SHALL fetch sequentially with a delay of at least 1 second between requests.
4. THE SYSTEM SHALL pin between 30 and 40 product codes so that the expected rules can drop undecided products and still leave 20 cards.
5. IF a pinned product is missing, or lacks a field the map requires, THEN `data/fetch.mjs` SHALL keep it out of the raw subset and print its code and reason; it SHALL NOT invent values.
6. THE SYSTEM SHALL NOT download any OFF product image.
7. THE SYSTEM SHALL commit the raw subset, so that `pnpm deck:build` and `next build` run with no network access.

### Requirement 3: Curation overlay and brand-free content

**User Story:** As a parent or child, I want plain food names and kid-friendly words, so that the game teaches the food, not a brand.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `data/overlay.json` with, for every pinned code, `name` (generic food name, at most 40 characters), `facts` (one line, at most 60 characters), `explanation` (at most 200 characters), `topic` (one of the topics in design "Topics") and `art` (an art key).
2. THE SYSTEM SHALL show no brand name, product trade name, logo or packaging design on any card, result or screen; card titles SHALL come from the overlay `name`, never from OFF `product_name` or `brands`.
3. THE SYSTEM SHALL provide `data/prepare.mjs` that joins the raw subset with the overlay by code into `data/records.json`, deterministically (sorted by code, stable key order) and with no network access.
4. IF a raw record has no overlay entry, or an overlay entry has no raw record, THEN `data/prepare.mjs` SHALL exit non-zero and name the code.
5. THE SYSTEM SHALL write overlay text in plain words a 7 to 11 year old can read, with no nutrition jargon left unexplained (no bare "Nutri-Score", "saturated fat" or "per 100 g" in card text).

### Requirement 4: Deck config (map and select)

**User Story:** As the Curator, I want to declare how OFF records become cards and which 20 make the deck, so that the deck is config, not code.

#### Acceptance Criteria

1. THE SYSTEM SHALL export from `deck.config.ts`, via `defineDeckConfig`, a deck config with `id: "foodsense"`, input `data/records.json` (format `json`), and the map, select and source given in design "deck.config.ts".
2. THE SYSTEM SHALL map `meta.nutriscore`, `meta.sugar`, `meta.satfat` and `meta.salt` from the OFF fields so that expected rules read them as `meta.<key>` (swiper-schema Q2).
3. THE SYSTEM SHALL map `category` from the overlay `topic` and `meta.art` from the overlay `art`.
4. THE SYSTEM SHALL set `map.source` to dataset `open-food-facts`, the product code as id, and the public product page URL.
5. THE SYSTEM SHALL select with `balanceBy: "expected"`, `size: 20`, a fixed `seed` and `dedupeBy: "title"`, so that the deck holds 10 Everyday and 10 Sometimes cards.
6. WHEN `pnpm deck:build` runs THE SYSTEM SHALL produce a `deck.report.json` with `selected = 20`, 10 cards per action, and no `shortfall`, `unbalanced-answers` or `deck-size-outside-recommended` warning (swiper-data Requirement 17).

### Requirement 5: Expected answers from rules

**User Story:** As a learner, I want every answer to follow from the food's real nutrition data, so that the game is fair and checkable.

#### Acceptance Criteria

1. THE SYSTEM SHALL declare in `swiper.config.ts` `expected: { rules, otherwise: "skip-card" }` with the ordered rules in design "Expected rules", evaluated over the mapped card, first match wins.
2. THE SYSTEM SHALL classify a card as `sometimes` WHEN its Nutri-Score grade is `d` or `e`, or it is high in sugar, saturated fat or salt by the thresholds in design "Expected rules".
3. THE SYSTEM SHALL classify a card as `everyday` WHEN no Sometimes rule matched, its Nutri-Score grade is `a` or `b` and it is not medium-high in sugar.
4. WHEN no rule decides a product THE SYSTEM SHALL drop it at build time and count it in the report; THE SYSTEM SHALL NOT show any card with a guessed answer.
5. THE SYSTEM SHALL document each threshold and its public source in `design.md` and in `ATTRIBUTION.md` ("changes made").

### Requirement 6: Explanations

**User Story:** As a child, I want a short reason after every answer, so that I learn why a food is everyday or sometimes.

#### Acceptance Criteria

1. THE SYSTEM SHALL give every card in `deck.json` a non-empty `explanation` mapped from the overlay.
2. THE SYSTEM SHALL keep each explanation consistent with its card's expected group: the explanation SHALL contain the lower-case label of the expected action ("everyday food" or "sometimes food").
3. THE SYSTEM SHALL keep each explanation factual against the raw record (a claim such as "lots of sugar" SHALL match the mapped `meta.sugar`), checked by the Curator in the deck PR.

### Requirement 7: Game config

**User Story:** As a player, I want a quick, flowing round with a score and a streak, so that sorting foods feels like a game.

#### Acceptance Criteria

1. THE SYSTEM SHALL declare `mode: "classification"` and two actions: `sometimes` (label "Sometimes food", direction `left`, key `ArrowLeft`) and `everyday` (label "Everyday food", direction `right`, key `ArrowRight`).
2. THE SYSTEM SHALL declare `feedback: { timing: "inline" }`, so the next card arrives at once and the feedback line and Why? never block it (flows.md §1.3).
3. THE SYSTEM SHALL declare `effects.onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }]` and `effects.onWrong: [{ streak: "reset" }, { review: true }, { tally: "category" }]`.
4. THE SYSTEM SHALL declare `order: { strategy: "balanced", by: "category" }`, so two cards of the same topic never follow each other while another topic remains.
5. THE SYSTEM SHALL declare `result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "category" }]`.
6. THE SYSTEM SHALL declare `app.instruction` as "Sort each food. Get it right to grow your streak." and register no custom function unless a later design change records why.
7. WHEN `swiper.config.ts` is parsed THE SYSTEM SHALL pass `parseAppConfig`, and `checkDeckAgainstConfig(deck, config)` SHALL return `[]`.

### Requirement 8: Card face and art

**User Story:** As a child, I want a friendly flat picture of each food, so that I recognise it before I read.

#### Acceptance Criteria

1. THE SYSTEM SHALL render every card through a `cardFace` slot showing the illustration on a round wash, the card title large and the facts line muted below (design README "FoodSense").
2. THE SYSTEM SHALL provide one original flat SVG illustration per card in `art/`, keyed by `meta.art`, built from basic shapes with 2 to 3 colour roles plus a background; it SHALL contain no emoji, no text, no copied or traced image and no brand or logo.
3. THE SYSTEM SHALL colour illustrations only through the colour-role custom properties (`--c0` to `--c3`) set in `theme.css`, so the Haunted variant remaps them without changing art files.
4. THE SYSTEM SHALL mark illustrations decorative (`aria-hidden="true"`); the card's accessible name SHALL come from its title (swiper-ui card group).
5. THE SYSTEM SHALL provide a card back (app mark; the ghost in Haunted) through the `cardBack` slot, the stat icons (Score, Streak, Left) through the `statIcon` slot and the state icons through the `stateIcon` slot.
6. IF a card's `meta.art` has no illustration THEN the app unit test SHALL fail and name the card.

### Requirement 9: Words and copy

**User Story:** As a family, I want the same two plain words everywhere and nothing technical, so that a child can play alone.

#### Acceptance Criteria

1. THE SYSTEM SHALL use the pair "Everyday food" and "Sometimes food" for every reference to the answers.
2. THE SYSTEM SHALL set the copy in design "Copy" (prompt, first-run line, action sublabels, stat labels and sentences, result headlines, review title, state screens), using the swiper-ui copy keys.
3. THE SYSTEM SHALL contain no engine terms ("mode", "action", "schema", "deck config", "strategy") and no emoji in any user-facing text.
4. THE SYSTEM SHALL write all user-facing text in English.

### Requirement 10: Results

**User Story:** As a player, I want my score and the foods I got wrong with their reasons, so that I know what to learn next.

#### Acceptance Criteria

1. WHEN the round is complete THE SYSTEM SHALL render the results through the `results` slot: the eyebrow "Your score", the score as "{correct} / {total}" in the accent colour, one headline, the line "Foods sorted into the right group. Longest streak: {bestStreak} in a row." and a review list.
2. THE SYSTEM SHALL choose the headline from copy by accuracy: `result.high` WHEN accuracy is at least 0.85, `result.mid` WHEN at least 0.6, otherwise `result.low`.
3. THE SYSTEM SHALL list each card in `reviewCards`, in review order, with its small illustration, "{title}: {expected label}" (the `results.review.item` copy `{card}: {answer}`; "{title} is a {label}" read wrongly for plural titles such as "Carrots is a Everyday food") and its explanation; WHEN `reviewCards` is empty THE SYSTEM SHALL show "Nothing to review. Perfect round!".
4. THE SYSTEM SHALL take every number from the engine's `SessionResult` and SHALL NOT recompute score, accuracy or streak in the app.
5. THE SYSTEM SHALL keep the swiper-ui results heading, Play again button, exit link, focus placement and results announcement, and SHALL set `results.announce` to "Results. You sorted {correct} of {total} foods right." using the placeholders swiper-ui Requirement 15.4 provides.

### Requirement 11: Haunted theme variant

**User Story:** As a demo viewer, I want a Halloween version of the same game, so that theming is visibly config, not code.

#### Acceptance Criteria

1. THE SYSTEM SHALL declare `theme: { id: "foodsense", variants: [{ id: "haunted", label: "Haunted" }] }`.
2. THE SYSTEM SHALL take the Haunted palette from `@swiperkit/ui/haunted.css` (values in `docs/design/README.md` "Shared token list") and define the illustration remap from `poc/haunted.css` in `theme.css` under `[data-theme-variant="haunted"] [data-app="foodsense"]`, where `data-theme-variant` is set by the app shell on the app root, and SHALL change no component, art file or config field other than copy.
3. THE SYSTEM SHALL set the Haunted copy from `poc/haunted-copy.js` under the `variants.haunted.` copy prefix; action labels and what actions do SHALL NOT change.
4. THE SYSTEM SHALL show one quiet motif only: a small ghost silhouette on the card back, on the state screens and in the theme toggle. No mist, cobweb, flicker or glow.
5. THE SYSTEM SHALL offer the toggle with `aria-pressed` and the accessible name "Haunted theme", start Haunted WHEN the URL has `?theme=haunted`, and remember the choice on this device.

### Requirement 12: Theme, contrast and layout

**User Story:** As any player, I want a calm, readable screen on any phone, so that the game works for everyone.

#### Acceptance Criteria

1. THE SYSTEM SHALL set every visual value in `theme.css` as the `--sk-*` tokens and FoodSense values in `docs/design/README.md` (palette, rounded type, 5:6 card at 28px radius, springy motion with 12° tilt).
2. THE SYSTEM SHALL meet WCAG AA in both variants: 4.5:1 for text and 3:1 for icons, the focus ring and other UI, for every pair in design README "Contrast", verified by the theme test (Requirement 17.5).
3. THE SYSTEM SHALL fit the stat row, prompt, card and both buttons without scrolling at 390×844 and at 320×568, in both variants.
4. THE SYSTEM SHALL use one font family stack with no web font download.

### Requirement 13: Screen states

**User Story:** As a player, I want friendly screens when something is loading, empty, broken or half-done, so that I never see a blank page or an error code.

#### Acceptance Criteria

1. THE SYSTEM SHALL set the loading, empty, error and resume copy from `poc/foodsense.js` `copy`, with the resume body "You sorted {answered} of {total} foods. Keep going or start a fresh round?".
2. WHEN the player leaves mid-round and returns on the same device THE SYSTEM SHALL offer Keep going and Start over (swiper-ui resume screen).

### Requirement 14: Attribution and licence

**User Story:** As the dataset owner and as a judge, I want the source and licence stated next to the data, so that the deck respects the ODbL.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `ATTRIBUTION.md` naming Open Food Facts with a link, the ODbL 1.0 and DbCL 1.0 licences with links, the retrieval date, the fetch URL template, and the files that contain OFF data (`data/raw/off-products.json`, `data/records.json`, `deck.json`).
2. THE SYSTEM SHALL list the changes made: fields kept, the overlay fields added by the Curator, the expected-answer rules and thresholds, the 20-card selection and seed, and that no OFF image is used.
3. THE SYSTEM SHALL state that `data/raw/off-products.json`, `data/records.json` and `deck.json` are made available under the ODbL 1.0 as a derivative database, and that the overlay text, the illustrations and the code are the project's own work under the repository licence.
4. THE SYSTEM SHALL show a short visible credit on the results screen or in the page footer: "Food data from Open Food Facts (ODbL)", linking to `ATTRIBUTION.md` in the repository or to the OFF site.
5. THE SYSTEM SHALL keep each card's `source.url` pointing at its OFF product page.

### Requirement 15: Build and deploy

**User Story:** As a judge, I want a public URL that works without an account, so that I can play FoodSense until judging ends.

#### Acceptance Criteria

1. THE SYSTEM SHALL define `package.json` scripts `data:fetch` (`node data/fetch.mjs`), `data:prepare` (`node data/prepare.mjs`), `deck:build` and `deck:check` (the `tsx` scripts of swiper-data Requirement 18.1), `build` (`next build`) and `test`.
2. THE SYSTEM SHALL commit `deck.json` and `deck.report.json`, and WHEN `pnpm deck:check` runs on a clean clone THE SYSTEM SHALL exit 0.
3. THE SYSTEM SHALL build as a static export (`output: "export"`), with no API routes, server actions, middleware, database or auth, and with no network access during `next build`.
4. THE SYSTEM SHALL be served from the shared SwiperKit site (one Vercel project `swiperkit`) at the path `/foodsense/`, free to use with no login, WHERE `next.config.ts` reads an optional `SWIPERKIT_BASE_PATH` into `basePath` (unset builds at `/`), and the README SHALL give the public URL.
5. THE SYSTEM SHALL provide a README covering who it is for, what it does, how to run it from a clean clone (`pnpm install`, `pnpm --filter foodsense-app dev`), how to rebuild the deck and how to deploy.
6. THE SYSTEM SHALL stay reachable at its public URL until 2027-01-29.

### Requirement 16: End-to-end tests

**User Story:** As QA, I want a keyboard-only play-through and an accessible-name check on the built site, so that the deployed app is proven playable without a pointer.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `foodsense-app/e2e/foodsense.spec.ts` that serves the static export, opens the app, answers all 20 cards with ArrowLeft / ArrowRight only, and sees the results screen with "/ 20".
2. THE SYSTEM SHALL check that the Sometimes food and Everyday food buttons, the Why? button, the Haunted toggle, Play again and every stat have a non-empty accessible name, and that the card group is named "Card {n} of 20: {title}".
3. THE SYSTEM SHALL check that after one answer the `aria-live` region contains the card title and "correct" or "not quite".
4. THE SYSTEM SHALL check that `?theme=haunted` sets `data-theme-variant="haunted"` on the app root and `data-sk-variant="haunted"` on the session root, and shows the Haunted prompt, while the button labels stay "Sometimes food" and "Everyday food".
5. THE SYSTEM SHALL check that reloading mid-round shows the resume screen and Keep going returns to the same card.
6. THE SYSTEM SHALL check that the page shows no emoji character (Unicode `Extended_Pictographic`) in visible text.

### Requirement 17: App unit tests

**User Story:** As the crew, I want fast checks on the data and config, so that a bad deck or theme fails before the browser test.

#### Acceptance Criteria

1. THE SYSTEM SHALL test that `swiper.config.ts` passes `parseAppConfig` and that `deck.json` passes `parseDeck` and `checkDeckAgainstConfig`.
2. THE SYSTEM SHALL test that every card has `meta.art` with an illustration in `art/`, a non-empty explanation consistent with its group (Requirement 6.2), and a `source.url`.
3. THE SYSTEM SHALL test that the deck has 20 cards with 10 per action.
4. THE SYSTEM SHALL test that no card title, facts line or explanation contains a term from `data/brand-blocklist.json` (Requirement 3.2).
5. THE SYSTEM SHALL test the contrast of every pair in design README "Contrast" for both variants by reading the token values from `theme.css`.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | Determinism: the same raw subset, overlay, config and seed give a byte-identical `deck.json` (invariant 9, via swiper-data). |
| N2 | No network at run time other than loading the app's own static files; no analytics, fonts or third-party scripts. |
| N3 | No emoji anywhere: UI, cards, copy, docs screenshots, README. |
| N4 | Nothing copied from earlier projects (`swipedeck-template`, Kiro Swipper, No Vibe No Code); art is drawn fresh and may follow the approved PoC shapes, which are the project's own. |
| N5 | Performance: the first card is interactive within 2 s on a mid-range phone over 4G; the deck JSON stays under 50 KB. |
| N6 | Mobile first: 320 px to desktop, touch targets at least 44×44 px (swiper-ui). |
