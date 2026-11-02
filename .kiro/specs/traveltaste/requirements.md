Status: approved

# Requirements: traveltaste

## Introduction

TravelTaste is application 2 on SwiperKit: a preference game for adults. Each card is a real place or experience identified in Wikidata. The player answers **Love it** or **Not for me**; there is no right answer. Each answer moves six travel traits, shown live as gauges. The round ends with a traveller type (an archetype or a blend), the six trait scores, three recommended destinations with a match percentage, and a share card preview.

It must feel like a different product from FoodSense: preference instead of classification, a trait profile and recommendations instead of a score, a serif editorial look instead of a rounded playful one. Behaviour comes from `deck.config.ts` and `swiper.config.ts` only. Needs on the packages are listed in design "Requirements on other specs".

Sources: `docs/prd.md` §0 (amendments 2, 4, 5), §8, §16, §20; ADR 0002 as of `2f2e9f1` (weighted-mean match, coefficient bound, prior); the approved swiper-schema and swiper-core contract (`traits: { prior, items }`, `recommend` by weighted mean); `.kiro/steering/*.md`; approved UX in `docs/design/README.md`, `docs/design/flows.md` §2 and §3, `docs/design/poc/traveltaste.js`, `art-traveltaste.js`, `theme-traveltaste.css`, `haunted.css`, `haunted-copy.js`.

Glossary:

| Term | Meaning |
|---|---|
| Card item | A place or experience the player swipes, identified by a Wikidata id (QID) |
| Destination | A catalog item that can be recommended: a Wikivoyage destination article with a Wikidata id |
| Trait | One of `adventure`, `culture`, `food`, `nature`, `nightlife`, `relaxation`, in that order |
| Weight | An editorial integer 0–3 per trait per item, scaled to 0..1 by the map (`scale: [0, 3]`) |
| Lead trait | The trait with the highest weight on a card (ties: declaration order), used to balance the deck |
| Class table | `data/traits-by-class.json`: default weights per Wikidata class (P31 value) |
| Match | `Σ w[t]·score[t] / Σ w[t]` over the destination's traits (ADR 0002, swiper-core Requirement 11.5) |

## Requirements

### Requirement 1: App folder and dependencies

**User Story:** As the crew, I want TravelTaste to be a standard SwiperKit app folder, so that two very different products share one skeleton.

#### Acceptance Criteria

1. THE SYSTEM SHALL live in `traveltaste-app/` with the layout of `templates/next-app/`: `deck.config.ts`, `swiper.config.ts`, `registry.ts`, `data/`, `deck.json`, `deck.report.json`, `theme.css`, `slots/`, `art/`, `app/`, `ATTRIBUTION.md`, `README.md`, `package.json`.
2. THE SYSTEM SHALL declare runtime dependencies only on `@swiperkit/*`, `next`, `react` and `react-dom`, and import only their public exports.
3. THE SYSTEM SHALL keep `app/` a thin shell that renders `<SwipeSession>` with config, deck, registry, slots, copy and theme variant.
4. WHEN TravelTaste work is merged THE SYSTEM SHALL leave `git diff --stat main -- packages/` produced by that work empty.

### Requirement 2: Dataset subset and fetch script

**User Story:** As the Curator, I want the places and destinations to come from Wikidata and Wikivoyage with their licences recorded, so that the deck is real, checkable and correctly attributed.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `data/sources.json` with two pinned QID lists: 30–36 card items and 12–18 destinations.
2. THE SYSTEM SHALL provide `data/fetch.mjs` that downloads each pinned entity from Wikidata's entity data endpoint and keeps only: English label, English description, instance-of (P31) ids with their English labels, country (P17) label, coordinates (P625), and the English Wikivoyage sitelink.
3. THE SYSTEM SHALL send a descriptive `User-Agent` with a contact URL as the Wikimedia API policy asks, fetch sequentially, and write `data/raw/wikidata.json` sorted by QID with a `source` header (endpoint, request template, licence CC0 1.0, retrieval date).
4. IF a destination has no English Wikivoyage sitelink, or a card item has no English label or P31, THEN `data/fetch.mjs` SHALL keep it out and print the QID and reason.
5. THE SYSTEM SHALL NOT copy Wikivoyage or Wikipedia article text into the deck by default; WHEN the Curator quotes a Wikivoyage sentence THE SYSTEM SHALL mark that item's text as CC BY-SA 4.0 with a link to the article in `ATTRIBUTION.md`.
6. THE SYSTEM SHALL download no image from Wikimedia Commons or any other source.
7. THE SYSTEM SHALL commit the raw subset so that `pnpm deck:build` and `next build` run with no network access.

### Requirement 3: Editorial trait weights

**User Story:** As a player, I want the traits each place moves to make sense, and as a judge I want to know where those weights come from.

#### Acceptance Criteria

1. THE SYSTEM SHALL derive each item's default weights from its P31 classes through the class table (for example "national park" → nature 3, adventure 1; "museum" → culture 3), taking the per-trait maximum over its classes.
2. THE SYSTEM SHALL let `data/overlay.json` override weights per QID, and SHALL list every override with a one-line reason in `data/overlay.json` itself.
3. THE SYSTEM SHALL keep every weight an integer in 0..3 and give every card item and destination at least one weight above 0.
4. THE SYSTEM SHALL provide `data/prepare.mjs` that joins the raw subset, the class table and the overlay into `data/records.json` (cards) and `data/destinations.json` (catalog), computes each card's lead trait, and is deterministic and offline.
5. IF an overlay entry names an unknown QID or trait, or an item ends with all weights 0, THEN `data/prepare.mjs` SHALL exit non-zero and name it.
6. THE SYSTEM SHALL state in `ATTRIBUTION.md` and on the results screen note that trait weights are the project's editorial judgement, not data from Wikidata.

### Requirement 4: Card content

**User Story:** As an adult player, I want each card to read like a short travel invitation, so that I react to the experience, not to a database entry.

#### Acceptance Criteria

1. THE SYSTEM SHALL give every card item in the overlay a `title` (an experience line, at most 60 characters, for example "Hiking between mountain huts"), a `short` name (at most 24 characters, for feedback lines), a `kind` (at most 20 characters, for example "3 days" or "after dark"), a `line` (at most 90 characters) and an `art` key, all original text.
2. THE SYSTEM SHALL build the kicker from data as "{country} · {kind}" and keep the Wikidata label available as `meta.place`.
3. THE SYSTEM SHALL give every destination an original `why` line (at most 90 characters) and use its Wikidata English label as the title.
4. THE SYSTEM SHALL use no brand, hotel, airline or tour-operator name in any text.

### Requirement 5: Deck config (map, select, catalog)

**User Story:** As the Curator, I want the deck and the catalog declared as config, so that the same pipeline builds both.

#### Acceptance Criteria

1. THE SYSTEM SHALL export from `deck.config.ts` a deck config with `id: "traveltaste"`, input `data/records.json`, and the map and select in design "deck.config.ts".
2. THE SYSTEM SHALL map each trait as `{ field: "weights.<trait>", scale: [0, 3] }`, so weights 1, 2 and 3 become 1/3, 2/3 and 1.
3. THE SYSTEM SHALL map `meta.lead`, `meta.short`, `meta.kicker`, `meta.place` and `meta.art`, and set `map.source` to dataset `wikidata`, the QID and the Wikidata item URL.
4. THE SYSTEM SHALL select with `balanceBy: "meta.lead"`, `size: 24`, a fixed `seed` and `dedupeBy: "title"`, so that each of the six lead traits has 4 cards.
5. THE SYSTEM SHALL declare `catalog` with input `data/destinations.json`, mapping id, title, description (`why`), traits (same scale) and source (dataset `wikivoyage`, the QID, the Wikivoyage article URL), selecting every destination.
6. WHEN `pnpm deck:build` runs THE SYSTEM SHALL produce a report with 24 selected cards, 4 per lead trait, 12–18 catalog items and no `shortfall` warning.

### Requirement 6: Game config

**User Story:** As a player, I want each answer to nudge my profile in a believable way, so that the result feels earned after a few cards.

#### Acceptance Criteria

1. THE SYSTEM SHALL declare `mode: "preference"` with `traits: { prior: 1, items }` listing the six traits in glossary order with labels Adventure, Culture, Food, Nature, Nightlife, Relaxation and one-sentence descriptions from `poc/traveltaste.js`.
2. THE SYSTEM SHALL declare two actions: `pass` (label "Not for me", direction `left`, key `ArrowLeft`) and `love` (label "Love it", direction `right`, key `ArrowRight`).
3. THE SYSTEM SHALL declare `effects: { love: [{ traits: 1 }], pass: [{ traits: -0.5 }] }`.
4. THE SYSTEM SHALL declare `feedback: { timing: "inline" }` and `order: { strategy: "adaptive" }`.
5. THE SYSTEM SHALL declare `result: [trait-profile, recommend]` with the archetypes, blends, `blendGap: 0.1` and `fallback: "The Open Mind"` in design "Archetypes", and `recommend` with `topN: 3`.
6. WHEN the first answered card carrying a trait has raw weight 3 (card weight 1 after `scale: [0, 3]`) and is loved THE SYSTEM SHALL show that trait at 75% (swiper-core Requirement 10.5 with `prior: 1`).
7. WHEN `swiper.config.ts` is parsed THE SYSTEM SHALL pass `parseAppConfig`, and `checkDeckAgainstConfig(deck, config)` SHALL return `[]`.

### Requirement 7: Trait gauges, preview and change

**User Story:** As a player, I want to see which traits a card will move before I let go, and how much they moved after, so that the profile is never a mystery.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the six traits as gauges in the stat row, each with its silhouette icon (Adventure peak, Culture temple, Food bowl, Nature leaf, Nightlife moon, Relaxation sun on a horizon), its value (`{percent}%`, or `--` when not seen yet) and its name, always visible.
2. WHILE a card is dragged THE SYSTEM SHALL show the swiper-ui directional preview: arrows sized by weight on the traits the card carries and the line "Love it: {traits} go up" or "Not for me: {traits} go down".
3. WHEN an answer is applied THE SYSTEM SHALL show each changed trait's percent change above its gauge and one feedback line starting with the card's short name ("Quiet villa: Relaxation and Nature went up.").
4. THE SYSTEM SHALL provide the gauge icons through the `statIcon` slot as original flat SVG silhouettes that fill from the bottom with the score.
5. THE SYSTEM SHALL set the stat sentences "{Trait}: {percent} percent. 50 percent is neutral." and "{Trait}: not seen yet", and the stat list name "Your travel traits. 50 percent is neutral."

### Requirement 8: Card face and art

**User Story:** As a player, I want a calm flat scene on each card, so that the deck looks like a travel magazine, not a quiz.

#### Acceptance Criteria

1. THE SYSTEM SHALL render every card through a `cardFace` slot: a full-width flat scene on top, the kicker in small caps, the serif title, and the line below (design README "TravelTaste").
2. THE SYSTEM SHALL provide one original flat SVG scene per selected card, keyed by `meta.art`, composed from a scene kit (sky, ground, water, landmark and figure shapes) with a background colour plus three shape colours, and SHALL use no emoji, text, photo, traced image or real logo.
3. THE SYSTEM SHALL colour scenes only through colour-role custom properties set in `theme.css`, so Haunted remaps them without changing art files.
4. THE SYSTEM SHALL mark scenes decorative (`aria-hidden="true"`) and provide the card back (mark, or ghost in Haunted) and state icons through slots.
5. IF a selected card's `meta.art` has no scene THEN the app unit test SHALL fail and name the card.

### Requirement 9: Results: type, traits and places

**User Story:** As a player, I want a traveller type, my trait scores and a few places that fit me, with the numbers explained, so that I trust and enjoy the result.

#### Acceptance Criteria

1. WHEN the round is complete THE SYSTEM SHALL render the results through the `results` slot, left-aligned, in this order: eyebrow "Your travel style", the archetype name as a large serif title, one lead sentence, the trait section, the places section, the share card.
2. THE SYSTEM SHALL write the lead sentence as "You lean most towards {top} and {second}." plus the top trait's description; WHEN the archetype is the fallback THE SYSTEM SHALL write "No trait rose above neutral, so none stood out. Try again and love a few places."
3. THE SYSTEM SHALL show the six traits in a 3×2 grid ordered by score (ties in declaration order) with percent or "not seen yet", under the note "Each starts at 50%, which is neutral. Loved places raise it, passed places lower it."
4. THE SYSTEM SHALL list the three recommended destinations with rank, title, "{percent}% match" and the `why` line, under the note "Match is the average of your scores for the traits a place is known for."
5. THE SYSTEM SHALL take the archetype, scores and matches from the engine's `SessionResult` and `traitScores`, and SHALL NOT recompute them in the app.
6. THE SYSTEM SHALL note under the traits that the trait weights of each place are the project's own judgement (Requirement 3.6), in at most one short sentence.
7. THE SYSTEM SHALL set `results.announce` to "Results. Your travel style is {archetype}.", where `{archetype}` is the type name from the `trait-profile` section (swiper-ui Requirement 15.4), and SHALL keep swiper-ui's `h2` "Results" in the page, visually hidden, as the screen-reader and e2e landmark (the eyebrow "Your travel style" is the visible heading).

### Requirement 10: Share card preview

**User Story:** As a player, I want a poster of my travel style that looks worth sharing, so that the result feels like something I own.

#### Acceptance Criteria

1. THE SYSTEM SHALL render a flat 4:5 poster in the results with: the scene of the top trait, the small-caps label "My travel style", the archetype name, the top three traits with percents, "Try {top destination}", and the TravelTaste wordmark.
2. THE SYSTEM SHALL expose the poster as one image (`role="img"`) with the accessible name "Share card preview: {type}. Top traits: {t1} {p1} percent, {t2} {p2} percent, {t3} {p3} percent. Try next: {place}, {match} percent match."
3. THE SYSTEM SHALL label the section "Share card" with the note "A preview of the picture you could share. Saving it as an image is not part of this version."
4. THE SYSTEM SHALL NOT export, download, upload or post the poster, and SHALL NOT use canvas, third-party scripts or network calls for it.

### Requirement 11: Haunted theme variant

**User Story:** As a demo viewer, I want the same Haunted switch to work on a completely different app, so that the theme layer is clearly generic.

#### Acceptance Criteria

1. THE SYSTEM SHALL declare `theme: { id: "traveltaste", variants: [{ id: "haunted", label: "Haunted" }] }` and take the Haunted palette from `@swiperkit/ui/haunted.css` and define the scene remap in `theme.css` under `[data-theme-variant="haunted"] [data-app="traveltaste"]`, where `data-theme-variant` is set by the app shell on the app root.
2. THE SYSTEM SHALL set the Haunted copy from `poc/haunted-copy.js` (prompt "Would you haunt it?", sublabels "let it haunt someone else" and "sign me up", "Phantom traveller", "Haunts you may enjoy", "My phantom travel style") under `variants.haunted.`; action labels, trait names and maths SHALL NOT change.
3. THE SYSTEM SHALL use the ghost as the only motif and offer the same toggle, `?theme=haunted` start and remembered choice as FoodSense.

### Requirement 12: Theme, contrast and layout

**User Story:** As any player, I want a readable, distinct look on any screen, so that TravelTaste is clearly its own product.

#### Acceptance Criteria

1. THE SYSTEM SHALL set every visual value in `theme.css` with the TravelTaste values in `docs/design/README.md` (slate palette, serif stack, 10:13 card at 6px radius, gliding motion with 6° tilt and no overshoot).
2. THE SYSTEM SHALL meet WCAG AA for every pair in design README "Contrast" in both variants, verified by the theme test.
3. THE SYSTEM SHALL fit stat row, prompt, card and both buttons without scrolling at 390×844 and 320×568 in both variants, with the stat row in two rows of three below 360px (swiper-ui).
4. THE SYSTEM SHALL use one font family stack with no web font download.

### Requirement 13: Words, copy and states

**User Story:** As a player, I want plain words and friendly state screens, so that I never meet engine terms or error codes.

#### Acceptance Criteria

1. THE SYSTEM SHALL set the copy in design "Copy": prompt "Would you go?", first-run line "Each trait starts at 50%. Love a place to raise its traits.", sublabels "skip it" and "more like this", and the loading, empty, error and resume screens from `poc/traveltaste.js`.
2. THE SYSTEM SHALL contain no engine terms and no emoji in user-facing text, all in English.
3. WHEN the player returns mid-round on the same device THE SYSTEM SHALL offer Keep going and Start over.

### Requirement 14: Attribution and licence

**User Story:** As the dataset owners and as a judge, I want sources and licences stated next to the data.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `ATTRIBUTION.md` naming Wikidata (CC0 1.0) and Wikivoyage (CC BY-SA 4.0) with links, the retrieval date, the request template and the files holding source data.
2. THE SYSTEM SHALL list the changes made: fields kept, the class table and overrides (editorial weights), the original card and destination text, the 24-card selection and seed.
3. THE SYSTEM SHALL keep each card's `source.url` pointing at its Wikidata item and each destination's at its Wikivoyage article, and show "Places from Wikidata (CC0) and Wikivoyage (CC BY-SA)" as a visible credit linking to the attribution.
4. WHEN any Wikivoyage text is quoted (Requirement 2.5) THE SYSTEM SHALL name the article, link it, state CC BY-SA 4.0 and that changes were made.

### Requirement 15: Build and deploy

**User Story:** As a judge, I want a public URL that works without an account until judging ends.

#### Acceptance Criteria

1. THE SYSTEM SHALL define scripts `data:fetch`, `data:prepare`, `deck:build`, `deck:check`, `build` and `test` as in FoodSense.
2. THE SYSTEM SHALL commit `deck.json` and `deck.report.json`, and `pnpm deck:check` SHALL exit 0 on a clean clone.
3. THE SYSTEM SHALL build as a static export with no API routes, server actions, middleware, database or auth, and no network access at build.
4. THE SYSTEM SHALL be served from the shared SwiperKit site (one Vercel project `swiperkit`) at the path `/traveltaste/`, free with no login, WHERE `next.config.ts` reads an optional `SWIPERKIT_BASE_PATH` into `basePath` (unset builds at `/`), URL in the README, reachable until 2027-01-29.
5. THE SYSTEM SHALL provide a README covering audience, purpose, run steps from a clean clone, deck rebuild and deploy.

### Requirement 16: End-to-end tests

**User Story:** As QA, I want a keyboard-only play-through and accessible-name checks on the built site.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `traveltaste-app/e2e/traveltaste.spec.ts` that serves the static export, answers all 24 cards with ArrowLeft / ArrowRight only, and sees the results with a traveller type, six trait values and three places with "% match".
2. THE SYSTEM SHALL check accessible names for both action buttons, the Haunted toggle, Start again, every trait stat and the share card image, and the card group name "Card {n} of 24: {title}".
3. THE SYSTEM SHALL check that loving a named three-trait card (`Q6014019`, the first card of the session with seed 2; adaptive order picks the first card by a seeded tie-break, so the first card depends on the seed) moves each trait it carries from `--` to the value for its weight with `prior: 1` (weight 3 → `75%`, 2 → `70%`, 1 → `62%`; the scaled weight 1/3 is stored as 0.3333, so the score is 0.62499, not 0.63), reading the weights from the committed `deck.json` by the card's id, and that the live region names the trait changes.
4. THE SYSTEM SHALL check that passing every card yields "The Open Mind".
5. THE SYSTEM SHALL check `?theme=haunted` (`data-theme-variant="haunted"` on the app root, `data-sk-variant="haunted"` on the session root, "Would you haunt it?", unchanged labels), resume after reload, and no emoji in visible text.

### Requirement 17: App unit tests

**User Story:** As the crew, I want fast checks on data, config and theme.

#### Acceptance Criteria

1. THE SYSTEM SHALL test that the config parses, the deck parses, and `checkDeckAgainstConfig` returns `[]`.
2. THE SYSTEM SHALL test 24 cards with 4 per lead trait, 12–18 catalog items, every weight in {0, 1/3, 2/3, 1}, art for every card and every lead-trait poster scene, and a `source.url` on every card and destination.
3. THE SYSTEM SHALL test that `archetypes` names all six traits and `blends` covers all 15 trait pairs.
4. THE SYSTEM SHALL test the contrast of every pair in design README "Contrast" for both variants from `theme.css`.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | Determinism: same inputs and seed give a byte-identical `deck.json`; adaptive order is deterministic under the session seed. |
| N2 | No network at run time other than the app's own static files; no analytics, fonts or third-party scripts. |
| N3 | No emoji anywhere. |
| N4 | Nothing copied from earlier projects; scenes are drawn fresh. |
| N5 | First card interactive within 2 s on a mid-range phone over 4G; `deck.json` under 80 KB. |
| N6 | Mobile first, 320 px to desktop, touch targets at least 44×44 px. |
