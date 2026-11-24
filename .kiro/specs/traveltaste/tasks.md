# Tasks: traveltaste

Each numbered group is one reviewable PR into `main`, ending in a `pnpm check` checkpoint. Builders tick their own boxes and start only once `requirements.md` says `Status: approved`. Owner tags: `[Curator]` data, decks, attribution; `[Designer]` theme and art; `[AppBuilder]` config, shell, results, deploy; `[QA]` end-to-end.

Dependency names: `schema N`, `core N`, `data N`, `ui N`, `gen N` = task group N of swiper-schema, swiper-core, swiper-data, swiper-ui, app-generator. `fs N` = foodsense group N.

- [x] 1. App folder from the template (PR 1)
  - Depends on: gen 1. Producer P1 is done (2026-11-02).
  - [x] 1.1 `[AppBuilder]` Run `node templates/next-app/create-app.mjs traveltaste`; set `package.json`, `next.config.ts` (`output: "export"`, `transpilePackages`).
    - _Requirements: 1.1, 1.2, 15.1, 15.3_
  - [x] 1.2 `[AppBuilder]` Thin `app/layout.tsx`, `app/page.tsx`, `app/Game.tsx` on the template's placeholder deck; README skeleton.
    - _Requirements: 1.3, 15.5_
  - [x] 1.3 `[AppBuilder]` Checkpoint: `pnpm check` passes and `git diff --stat main -- packages/` is empty.
    - _Requirements: 1.4_

- [x] 2. Wikidata subset, class table and overlay (PR 2)
  - Depends on: nothing in packages. Parallel with group 1.
  - [x] 2.1 `[Curator]` Pin 30–36 card QIDs and 12–18 destination QIDs in `data/sources.json`.
    - _Requirements: 2.1_
  - [x] 2.2 `[Curator]` Write `data/fetch.mjs`: entity data per QID, batched label lookup, kept fields only, descriptive `User-Agent`, sequential, skip-and-report, no images, canonical sorted JSON with `source` header; `data/raw/SOURCE.md`. Run and commit.
    - _Requirements: 2.2, 2.3, 2.4, 2.6, 2.7_
  - [x] 2.3 `[Curator]` Write `data/traits-by-class.json` for every P31 class in the raw subset.
    - _Requirements: 3.1, 3.3_
  - [x] 2.4 `[Curator]` Write `data/overlay.json`: card `title`, `short`, `kind`, `line`, `art`; destination `why`; weight overrides with reasons. Original text, no brand names, no quoted Wikivoyage text unless marked.
    - _Requirements: 3.2, 4.1, 4.3, 4.4, 2.5_
  - [x] 2.5 `[Curator]` Write `data/prepare.mjs` (class-table weights, overrides, lead trait, validation, deterministic) and commit `data/records.json` and `data/destinations.json`.
    - _Requirements: 3.4, 3.5_
  - [x] 2.6 `[Curator]` Draft `ATTRIBUTION.md`: Wikidata CC0, Wikivoyage CC BY-SA, date, request template, files, editorial-weights statement.
    - _Requirements: 14.1, 3.6_
  - [x] 2.7 `[Curator]` Checkpoint: `pnpm check` passes.

- [x] 3. Deck config, catalog and deck build (PR 3)
  - Depends on: groups 1–2; schema 1–4; core 1; data 1–4 (CLI, catalog, report, `--check`).
  - [x] 3.1 `[Curator]` Write `deck.config.ts`: map with scaled traits and `meta`, select balanced by `meta.lead`, size 24, seed, dedupe; catalog map.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 4.2_
  - [x] 3.2 `[AppBuilder]` Write the `swiper.config.ts` base: `app`, `mode: "preference"`, `traits` with `prior: 1`, actions, effects; import the deck config.
    - _Requirements: 6.1, 6.2, 6.3_
  - [x] 3.3 `[Curator]` Run `pnpm deck:build`, iterate until 24 cards, 4 per lead trait, catalog 12–18, no shortfall; commit `deck.json` and `deck.report.json`.
    - _Requirements: 5.6, 15.2, N1_
  - [x] 3.4 `[Curator]` Complete `ATTRIBUTION.md` "changes made" and per-item source links.
    - _Requirements: 14.2, 14.4_
  - [x] 3.5 `[AppBuilder]` Add `traveltaste.test.ts`: config and deck parse, compatibility `[]`, counts, weight values, source URLs, and the worked example (75/70/62%: 4-decimal scaled weights; love card `Q6014019`, first card with seed 2, named in the test).
    - _Requirements: 6.6, 6.7, 17.1, 17.2_
  - [x] 3.6 `[Curator]` Checkpoint: `pnpm check` passes.

- [x] 4. Theme, Haunted variant, scene kit and icons (PR 4)
  - Depends on: group 3 (selected art keys); ui 1 (token names), `@swiperkit/ui/haunted.css` (`data-theme-variant`). Can run in parallel with fs 4.
  - [x] 4.1 `[Designer]` Write `theme.css`: TravelTaste tokens, serif stack, card shape, gliding motion, scene colour roles. `theme.css` holds `--sk-*` custom properties only (`check:tokens`, `app.test.ts`); the card, gauge, result and poster layout classes go in the group 5 slot components (or an `art/layout.css` imported by `app/layout.tsx` after `theme.css`).
    - _Requirements: 12.1, 12.4, 8.3_
  - [x] 4.2 `[Designer]` Add the Haunted block under `[data-theme-variant="haunted"] [data-app="traveltaste"]`: the scene remap (the Haunted palette comes from `@swiperkit/ui/haunted.css`).
    - _Requirements: 11.1_
  - [x] 4.3 `[Designer]` Build the scene kit and one scene per selected card, plus one poster scene per lead trait and a fallback; trait silhouettes, mark, ghost, state icons. Original, no text, no emoji.
    - _Requirements: 8.2, 7.4, 10.1, 11.3, N3, N4_
  - [x] 4.4 `[AppBuilder]` Add the art-coverage and contrast tests.
    - _Requirements: 8.5, 12.2, 17.2, 17.4_
  - [x] 4.5 `[Designer]` Check 390×844 and 320×568 (two-row stat row) in both variants with Playwright MCP screenshots.
    - _Requirements: 12.3, N6_
  - [x] 4.6 `[Designer]` Update `docs/design/README.md` "TravelTaste trait gauges" so its formula includes the prior (`prior: 1`, swiper-core Req 10), matching flows.md and the 75% worked example (design Q5).
    - _Requirements: 6.6_
  - [x] 4.7 `[Designer]` Checkpoint: `pnpm check` passes.

- [x] 5. Game config, slots, results and share card (PR 5)
  - Depends on: groups 3–4; core 2–5 (effects, adaptive order, trait scores, trait-profile, weighted-mean recommend, persistence); ui 1–5 (gauges, preview, deltas, slots, copy, variants).
  - [x] 5.1 `[AppBuilder]` Finish `swiper.config.ts`: `feedback: { timing: "inline" }`, `order: { strategy: "adaptive" }`, trait-profile with archetypes, 15 blends and fallback, recommend `topN: 3`, theme with Haunted.
    - _Requirements: 6.4, 6.5, 11.1_
  - [x] 5.2 `[AppBuilder]` Set the copy table including `variants.haunted.*` and stat sentences; no engine terms, no emoji.
    - _Requirements: 7.5, 11.2, 13.1, 13.2, N3_
  - [x] 5.3 `[AppBuilder]` Implement `CardFace`, `CardBack`, `StatIcon` (gauge fill), `StateIcon` with the Designer's art; decorative art hidden.
    - _Requirements: 7.1, 7.4, 8.1, 8.4_
  - [x] 5.4 `[AppBuilder]` Implement `Results`: eyebrow, archetype title, lead sentence or fallback sentence, sorted 3×2 trait grid with notes, three places with match and the match note, weights note.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 3.6_
  - [x] 5.5 `[AppBuilder]` Implement `SharePoster`: 4:5 flat poster, `role="img"` name, section note; no export, canvas or network.
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
  - [x] 5.6 `[AppBuilder]` Wire the drag preview, deltas and feedback subject (`cardSubject={(c) => String(c.meta.short ?? c.title)}`, design U2), the Haunted toggle and `?theme=` (the template's `useThemeVariant`), resume, and the visible data credit.
    - _Requirements: 7.2, 7.3, 11.3, 13.3, 14.3_
  - [x] 5.7 `[AppBuilder]` Add the archetype and blend coverage test.
    - _Requirements: 17.3_
  - [x] 5.8 `[AppBuilder]` Checkpoint: `pnpm check` passes, `pnpm --filter traveltaste-app build` produces `out/`, `git diff --stat main -- packages/` is empty.
    - _Requirements: 1.4, 15.3_

- [x] 6. Deploy (PR 6)
  - Depends on: group 5; fs 6 (same site-build pattern).
  - [x] 6.1 `[AppBuilder]` Add `traveltaste-app` to the app list of `scripts/build-site.mjs` at `/traveltaste/` (no new Vercel project), confirm offline build, check it on the shared preview URL and the production URL (logged-out use on a phone, no third-party request, first card within 2 s on throttled 4G, `deck.json` under 80 KB), and put the production URL in the README.
    - _Requirements: 15.3, 15.4, 15.5, N2, N5_
  - [x] 6.2 `[AppBuilder]` Checkpoint: `pnpm check` passes.

- [x] 7. End-to-end tests (PR 7)
  - Depends on: group 5; gen 2 (e2e support, `e2e/playwright.config.ts`).
  - [x] 7.1 `[QA]` `traveltaste-app/e2e/traveltaste.spec.ts`: serve `out/`, play 24 cards with arrow keys only, see type, six values and three "% match" places.
    - _Requirements: 16.1_
  - [x] 7.2 `[QA]` Accessible names: buttons, toggle, Start again, trait stats, share card image, card group name.
    - _Requirements: 16.2_
  - [x] 7.3 `[QA]` Loving card `Q6014019` (first card with seed 2) moves traits to 75/70/62% by weight (4-decimal scaled weights); live region names the changes; all-pass gives The Open Mind.
    - _Requirements: 16.3, 16.4_
  - [x] 7.4 `[QA]` Haunted via `?theme=haunted`, resume after reload, no emoji.
    - _Requirements: 16.5, N3_
  - [x] 7.5 `[QA]` Checkpoint: `pnpm check` passes and the e2e suite passes against the built output.

## Traceability

| Requirement | Tasks |
|---|---|
| 1.1–1.4 | 1.1, 1.2, 1.3, 5.8 |
| 2.1–2.7 | 2.1, 2.2, 2.4 |
| 3.1–3.6 | 2.3, 2.4, 2.5, 2.6, 5.4 |
| 4.1–4.4 | 2.4, 3.1 |
| 5.1–5.6 | 3.1, 3.3 |
| 6.1–6.7 | 3.2, 3.5, 4.6, 5.1 |
| 7.1–7.5 | 4.3, 5.2, 5.3, 5.6 |
| 8.1–8.5 | 4.1, 4.3, 4.4, 5.3 |
| 9.1–9.6 | 5.4 |
| 10.1–10.4 | 4.3, 5.5 |
| 11.1–11.3 | 4.2, 4.3, 5.1, 5.2, 5.6 |
| 12.1–12.4 | 4.1, 4.4, 4.5 |
| 13.1–13.3 | 5.2, 5.6 |
| 14.1–14.4 | 2.6, 3.4, 5.6 |
| 15.1–15.5 | 1.1, 1.2, 3.3, 5.8, 6.1 |
| 16.1–16.5 | 7.1, 7.2, 7.3, 7.4 |
| 17.1–17.4 | 3.5, 4.4, 5.7 |
| N1–N6 | N1: 3.3; N2: 6.1; N3: 4.3, 5.2, 7.4; N4: 4.3; N5: 6.1; N6: 4.5 |
