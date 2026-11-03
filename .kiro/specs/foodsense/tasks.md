# Tasks: foodsense

Each numbered group is one reviewable PR into `main`, ending in a `pnpm check` checkpoint. Builders tick their own boxes and start only once `requirements.md` says `Status: approved`. Owner tags: `[Curator]` data, decks, attribution; `[Designer]` theme and art; `[AppBuilder]` config, shell, results, deploy; `[QA]` end-to-end.

Dependency names: `schema N` = swiper-schema task group N, `core N` = swiper-core group N, `data N` = swiper-data group N, `ui N` = swiper-ui group N, `gen N` = app-generator group N.

- [x] 1. App folder from the template (PR 1)
  - Depends on: gen 1 (template and `create-app.mjs`). Producer P1 is done (2026-11-02).
  - [x] 1.1 `[AppBuilder]` Run `node templates/next-app/create-app.mjs foodsense`; set `package.json` name, scripts and dependencies; set `next.config.ts` (`output: "export"`, `transpilePackages`).
    - _Requirements: 1.1, 1.2, 15.1, 15.3_
  - [x] 1.2 `[AppBuilder]` Keep the template's placeholder deck and config so the app builds; add the thin `app/layout.tsx`, `app/page.tsx`, `app/Game.tsx`.
    - _Requirements: 1.3, 1.4_
  - [x] 1.3 `[AppBuilder]` README skeleton: audience, purpose, run steps from a clean clone.
    - _Requirements: 15.5_
  - [x] 1.4 `[AppBuilder]` Checkpoint: `pnpm check` passes and `git diff --stat main -- packages/` is empty.
    - _Requirements: 1.5_

- [x] 2. Open Food Facts subset and overlay (PR 2)
  - Depends on: nothing in packages (plain Node scripts). Can run in parallel with group 1.
  - [x] 2.1 `[Curator]` Pick 30–40 product codes (about half likely Everyday, half likely Sometimes) and write `data/sources.json`.
    - _Requirements: 2.4_
  - [x] 2.2 `[Curator]` Write `data/fetch.mjs`: OFF v2 product API with the field list, descriptive `User-Agent`, sequential with ≥ 1 s delay, skip-and-report on missing data, no images, sorted canonical JSON with the `source` header; write `data/raw/SOURCE.md`. Run it and commit the raw subset.
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.7_
  - [x] 2.3 `[Curator]` Write `data/overlay.json` for every code: generic `name`, `facts`, kid-level `explanation`, `topic`, `art` key. Build `data/brand-blocklist.json` from the raw `brands` values.
    - _Requirements: 3.1, 3.2, 3.5, 6.1_
  - [x] 2.4 `[Curator]` Write `data/prepare.mjs` (deterministic join, fails on one-sided codes, drops `product_name` and `brands`); commit `data/records.json`.
    - _Requirements: 3.3, 3.4_
  - [x] 2.5 `[Curator]` Draft `ATTRIBUTION.md`: source, ODbL/DbCL links, date, URL template, files holding OFF data, derivative-database statement, own-work statement.
    - _Requirements: 14.1, 14.3_
  - [x] 2.6 `[Curator]` Checkpoint: `pnpm check` passes.

- [x] 3. Deck config, expected rules and deck build (PR 3)
  - Depends on: groups 1–2; schema 1–4; core 1–2 (rule evaluator, `resolveExpected`); data 1–4 (`swiperkit-deck build`, report, `--check`).
  - [x] 3.1 `[Curator]` Write `deck.config.ts` per design (map with `meta`, `category`, `source`; select with filter, `balanceBy: "expected"`, `size: 20`, seed, `dedupeBy`).
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 3.2 `[AppBuilder]` Replace the template config in `swiper.config.ts` with the FoodSense mode, actions and `app` block; import the deck config.
    - _Requirements: 7.1, 7.6_
  - [x] 3.3 `[Curator]` Write the `expected` block (ordered rules, `otherwise: "skip-card"`) in `swiper.config.ts` (see design Q3); record thresholds and their source in `design.md` if they change.
    - _Requirements: 5.1, 5.2, 5.3, 5.5_
  - [x] 3.4 `[Curator]` Run `pnpm deck:build`, read `deck.report.json`, and iterate on overlay and rules until 20 cards, 10 per action, no shortfall or balance warnings, ≥ 6 topics. Commit `deck.json` and `deck.report.json`.
    - _Requirements: 4.6, 5.4, 15.2, N1_
  - [x] 3.5 `[Curator]` Check each explanation against its raw record and expected group; fix the overlay where a claim does not match.
    - _Requirements: 6.2, 6.3_
  - [x] 3.6 `[Curator]` Complete `ATTRIBUTION.md` "changes made": fields kept, overlay fields, rules and thresholds, selection size and seed, no OFF images.
    - _Requirements: 14.2, 5.5_
  - [x] 3.7 `[AppBuilder]` Add `foodsense.test.ts`: config parses, deck parses, `checkDeckAgainstConfig` is `[]`, 20 cards with 10 per action, explanations consistent, `source.url` present, no blocklisted brand term.
    - _Requirements: 7.7, 17.1, 17.2, 17.3, 17.4, 3.2, 6.2_
  - [x] 3.8 `[Curator]` Checkpoint: `pnpm check` passes (includes `deck:check`).

- [x] 4. Theme, Haunted variant and art (PR 4)
  - Depends on: group 3 (the 20 selected art keys); ui 1 (token names), `@swiperkit/ui/haunted.css` (`data-theme-variant`); design README tokens.
  - [x] 4.1 `[Designer]` Write `theme.css`: FoodSense token values, rounded type stack, card shape, springy motion, illustration colour roles per art key. `theme.css` holds `--sk-*` custom properties only (`check:tokens`, `app.test.ts`); the card and result layout classes go in `art/layout.css` (imported by `app/layout.tsx` after `theme.css`) or in the group 5 slot components.
    - _Requirements: 12.1, 12.4, 8.3_
  - [x] 4.2 `[Designer]` Add the Haunted block under `[data-theme-variant="haunted"] [data-app="foodsense"]`: the illustration remap (the Haunted palette comes from `@swiperkit/ui/haunted.css`).
    - _Requirements: 11.2_
  - [x] 4.3 `[Designer]` Draw one original flat SVG per selected card in `art/` (basic shapes, 2–3 colour roles, no text, no emoji, nothing traced), plus the mark, ghost, Score/Streak/Left icons and state icons; export `FOOD_ART`.
    - _Requirements: 8.2, 8.5, 11.4, N3, N4_
  - [x] 4.4 `[AppBuilder]` Add the contrast test and the art-coverage test to `foodsense.test.ts`.
    - _Requirements: 12.2, 17.5, 8.6, 17.2_
  - [x] 4.5 `[Designer]` Check 390×844 and 320×568 in both variants (Playwright MCP screenshots into the PR).
    - _Requirements: 12.3, N6_
  - [x] 4.6 `[Designer]` Checkpoint: `pnpm check` passes.

- [x] 5. Game config, slots, copy and results (PR 5)
  - Depends on: groups 3–4; core 2–5 (engine, effects, order, results, persistence); ui 1–5 (`<SwipeSession>`, slots, copy, variants, results slot).
  - [x] 5.1 `[AppBuilder]` Finish `swiper.config.ts`: effects, `feedback: { timing: "inline" }`, balanced order by category, results, theme with the Haunted variant.
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 11.1_
  - [x] 5.2 `[AppBuilder]` Set the copy table from design "Copy" on the swiper-ui copy keys (design Q5), including `variants.haunted.*`; confirm no engine terms and no emoji.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 11.3, 13.1, N3_
  - [x] 5.3 `[AppBuilder]` Implement `slots/CardFace.tsx`, `CardBack.tsx`, `StatIcon.tsx`, `StateIcon.tsx` using `art/`; illustrations `aria-hidden`.
    - _Requirements: 8.1, 8.4, 8.5_
  - [x] 5.4 `[AppBuilder]` Implement `slots/Results.tsx`: score, headline band, longest streak line, review list with art and reason, perfect-round line; numbers only from `SessionResult`.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_
  - [x] 5.5 `[AppBuilder]` Wire the Haunted toggle, `?theme=haunted` and the remembered choice (the template's `useThemeVariant` in `app/Game.tsx`, design Q6); wire resume through `<SwipeSession>`.
    - _Requirements: 11.5, 13.2_
  - [x] 5.6 `[AppBuilder]` Add the footer data credit linking to the attribution.
    - _Requirements: 14.4, 14.5_
  - [x] 5.7 `[AppBuilder]` Checkpoint: `pnpm check` passes, `pnpm --filter foodsense-app build` produces `out/`, and `git diff --stat main -- packages/` is empty.
    - _Requirements: 1.4, 1.5, 15.3_

- [x] 6. Deploy (PR 6)
  - Depends on: group 5; ADR 0001 "To verify" (Vercel Node version) and "Hosting: one site, one path per app".
  - [x] 6.1 `[AppBuilder]` Add `foodsense-app` to the app list of `scripts/build-site.mjs` at `/foodsense/` (no new Vercel project, no env secrets, `NEXT_PUBLIC_DEMOS_URL` optional); confirm the build runs offline from committed `deck.json`; check it on the shared preview URL and the production URL (logged-out use on a phone, no third-party request, first card within 2 s on throttled 4G, `deck.json` size under 80 KB), and put the production URL in the README.
    - _Requirements: 15.3, 15.4_
  - [x] 6.2 `[AppBuilder]` Put the public URL in the README with deck rebuild and deploy steps; confirm it works logged out on a phone, makes no third-party request (browser network panel), and shows the first card within 2 s on a throttled 4G profile with `deck.json` under 50 KB.
    - _Requirements: 15.4, 15.5, 15.6, N2, N5_
  - [x] 6.3 `[AppBuilder]` Checkpoint: `pnpm check` passes.

- [x] 7. End-to-end tests (PR 7)
  - Depends on: group 5 (built `out/`); gen 2 (`e2e/support/serve.mjs`, keyboard helpers, `e2e/playwright.config.ts`). `@playwright/test` is a root devDependency.
  - [x] 7.1 `[QA]` `foodsense-app/e2e/foodsense.spec.ts`: serve `out/`, play all 20 cards with arrow keys only, see "/ 20" on the results screen.
    - _Requirements: 16.1_
  - [x] 7.2 `[QA]` Accessible names for both action buttons, Why?, Haunted toggle, Play again, every stat, and the card group name.
    - _Requirements: 16.2_
  - [x] 7.3 `[QA]` Live region after one answer; `?theme=haunted` sets the variant and Haunted prompt with unchanged labels; resume after reload.
    - _Requirements: 16.3, 16.4, 16.5_
  - [x] 7.4 `[QA]` No emoji in visible text.
    - _Requirements: 16.6, N3_
  - [x] 7.5 `[QA]` Checkpoint: `pnpm check` passes and the e2e suite passes against the built output.

## Traceability

| Requirement | Tasks |
|---|---|
| 1.1–1.5 | 1.1, 1.2, 1.4, 5.7 |
| 2.1–2.7 | 2.1, 2.2 |
| 3.1–3.5 | 2.3, 2.4, 3.7 |
| 4.1–4.6 | 3.1, 3.4 |
| 5.1–5.5 | 3.3, 3.4, 3.6 |
| 6.1–6.3 | 2.3, 3.5, 3.7 |
| 7.1–7.7 | 3.2, 3.7, 5.1 |
| 8.1–8.6 | 4.1, 4.3, 4.4, 5.3 |
| 9.1–9.4 | 5.2 |
| 10.1–10.5 | 5.4 |
| 11.1–11.5 | 4.2, 4.3, 5.1, 5.2, 5.5 |
| 12.1–12.4 | 4.1, 4.4, 4.5 |
| 13.1–13.2 | 5.2, 5.5 |
| 14.1–14.5 | 2.5, 3.6, 5.6 |
| 15.1–15.6 | 1.1, 1.3, 3.4, 5.7, 6.1, 6.2 |
| 16.1–16.6 | 7.1, 7.2, 7.3, 7.4 |
| 17.1–17.5 | 3.7, 4.4 |
| N1–N6 | N1: 3.4; N2: 6.2; N3: 4.3, 5.2, 7.4; N4: 4.3; N5: 6.2; N6: 4.5 |
