# Tasks: app-generator

Each numbered group is one reviewable PR into `main`, ending in a `pnpm check` checkpoint. Builders tick their own boxes and start only once `requirements.md` says `Status: approved`. Owner tags follow `crew.md` (2026-11-02): `[Curator]` briefs, app data, decks, attribution, boundary words and the `expected` block; `[Designer]` design values and app `theme.css`; `[AppBuilder]` template, skill, the generator's hooks, rest of the app, deploy; `[QA]` root `e2e/` and `*-app/e2e/`. In a generated app the generator writes every file in one run and each owner reviews theirs (design G1).

Dependency names: `schema N`, `core N`, `data N`, `ui N` = task group N of swiper-schema, swiper-core, swiper-data, swiper-ui. `P1`–`P5` = Producer root-file changes in design "Requirements on other specs and root files", all done on 2026-11-02. Group 1 of this spec blocks group 1 of both foodsense and traveltaste.

- [x] 1. Template skeleton and copy script (PR 1)
  - Depends on: schema 1–4; core 1–2; data 1–4 (CLI); ui 1–4 (`<SwipeSession>`, styles, variant toggle). P1, P2 done.
  - [x] 1.1 `[AppBuilder]` Create `templates/next-app/` with every file in design "Template", `package.json` scripts (the `tsx` `deck:build` / `deck:check` of swiper-data Req 18.1; `@swiperkit/data` as devDependency), `next.config.ts` (`output: "export"`, `transpilePackages`), `tsconfig.json`.
    - _Requirements: 1.1, 1.3, 1.4_
  - [x] 1.2 `[AppBuilder]` Thin shell: `app/layout.tsx`, `app/page.tsx`, `app/Game.tsx` with `<SwipeSession>`, variant toggle, the local `useThemeVariant` hook (design "Template") and data credit; no game rule.
    - _Requirements: 1.5_
  - [x] 1.3 `[AppBuilder]` Placeholder data and configs: 20 generic records, two placeholder actions, expected rules over `meta.kind`; run `deck:build` and commit `deck.json` and `deck.report.json`.
    - _Requirements: 1.2, 1.8_
  - [x] 1.4 `[AppBuilder]` Template `theme.css` (App Builder path, `crew.md`): full `--sk-*` list with the Designer's neutral values that pass AA (`packages/ui/src/tokens/tokens.css`) and the Haunted block with the `docs/design/README.md` values; the Designer reviews the PR.
    - _Requirements: 1.6_
  - [x] 1.5 `[AppBuilder]` `app.test.ts`: config, deck, compatibility, 20–30 cards, sources, contrast in both variants, no emoji, no `TODO` in an app's `ATTRIBUTION.md` or `README.md` (template exempt).
    - _Requirements: 1.7, 1.9_
  - [x] 1.6 `[AppBuilder]` `ATTRIBUTION.md`, `README.md`, `GENERATION.md` templates with headings and `TODO` markers; `slots/README.md`.
    - _Requirements: 1.9, 4.2_
  - [x] 1.7 `[AppBuilder]` `create-app.mjs`: name validation, refuse existing folder, sorted copy with exclusions, three-file id replacement, next-step output, Node built-ins only; a unit test copying into a temp dir and comparing bytes twice.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, N2_
  - [x] 1.8 `[AppBuilder]` Checkpoint: `pnpm check` passes (template builds its deck, tests pass, `next build` exports) and `git diff --stat main -- packages/` is empty.
    - _Requirements: 1.2, N3, N4_

- [x] 2. End-to-end support and smoke template (PR 2)
  - Depends on: group 1 (template `out/`). P4 done (`@playwright/test`).
  - [x] 2.1 `[QA]` `e2e/support/serve.mjs`: static server for an app's `out/` on 127.0.0.1, Node built-ins only; `e2e/playwright.config.ts` with `testDir` at the repo root matching `e2e/*.spec.ts` and `*-app/e2e/**/*.spec.ts`.
    - _Requirements: 9.2_
  - [x] 2.2 `[QA]` `e2e/support/play.ts`: keyboard-only play-through (reads action keys from the app's config, presses Enter on a Next control when feedback pauses), accessible-name assertions for actions and the variant toggle.
    - _Requirements: 9.2_
  - [x] 2.3 `[QA]` `e2e/templates/app-smoke.spec.ts` with placeholders for app name, card count and keys; `e2e/starter.spec.ts` instantiated for the template as its own proof.
    - _Requirements: 9.2_
  - [x] 2.4 `[QA]` Checkpoint: `pnpm check` passes and `e2e/starter.spec.ts` passes.

- [x] 3. Generator skill and hooks (PR 3)
  - Depends on: groups 1–2. P5 done (`crew.md` ownership).
  - [x] 3.1 `[AppBuilder]` `SKILL.md` with front matter (`name`, `description`, `contract-version: 1`), Contract, Procedure steps 1–10, Stop rules and exit states.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, N5_
  - [x] 3.2 `[AppBuilder]` Procedure detail in `SKILL.md`: brief sections and `needs-input` rules, mode and action rules, config rules (observed fields only, `meta` for rule inputs, size and balance, no custom function without reason, `parseAppConfig` loop).
    - _Requirements: 4.1, 5.1, 5.2, 5.3, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - [x] 3.3 `[AppBuilder]` `references/report.md` (reading the report, health criteria, one-change iterations, 5-iteration stop, `deck:check`), `references/brief.md`, `references/checklist.md`; procedure steps for theme, copy, attribution, tests and the proof.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2, 9.3, 10.1, 10.2, 10.3, 10.4, 4.2, 4.3_
  - [x] 3.4 `[AppBuilder]` `.kiro/hooks/new-swiperkit-app.kiro.hook` (user-triggered; verify the hook type, fallback per design Q5) and `.kiro/hooks/generated-app-guard.kiro.hook`; send both hook descriptions to the Storyteller for `docs/kiro-usage.md` "Hooks".
    - _Requirements: 11.1, 11.2, 11.3_
  - [x] 3.5 `[AppBuilder]` Dry run on the template's own placeholder sample into a scratch worktree (not committed) to check the skill reads end to end; fix wording gaps.
    - _Requirements: 3.3, 13.2_
  - [x] 3.6 `[AppBuilder]` Checkpoint: `pnpm check` passes.

- [x] 4. Briefs and samples (PR 4)
  - Depends on: nothing (`briefs/` is the Curator's). Can run in parallel with groups 1–3.
  - [x] 4.1 `[Curator]` Verify the third-app dataset: Toronto Waste Wizard URL, licence text (reuse with attribution), fields, availability and CSV distribution; keep it as primary if all hold, else switch to the Wikidata CC0 fallback (design "Third app", Q6); record findings in the brief.
    - _Requirements: 12.1, 12.3, 8.4_
  - [x] 4.2 `[Curator]` Commit `briefs/recycle/BRIEF.md` and `briefs/recycle/sample.*` (≥ 40 records spanning the three target bins plus some non-target categories, so the report shows drops).
    - _Requirements: 12.1_
  - [x] 4.3 `[Curator]` Commit `briefs/rehearsal/BRIEF.md` and sample on a different topic with an open licence.
    - _Requirements: 13.1_
  - [x] 4.4 `[Curator]` Checkpoint: `pnpm check` passes.

- [x] 5. Generate the third app (PR 5)
  - Depends on: groups 1–4; ui 2–5 (default card face and results, three actions, pause with Next; design U1–U3); data 1 (CSV reader, if the CSV distribution is used). P3 done (any `*-app` with its `boundary-words.json`).
  - [x] 5.1 `[AppBuilder]` Run the generator via the "New SwiperKit app" hook on `briefs/recycle/BRIEF.md`; commit `recycle-app/` exactly as generated, including `GENERATION.md` with every build iteration.
    - _Requirements: 12.2, 4.2, 4.3, 7.5_
  - [x] 5.2 `[AppBuilder]` Confirm the generated app uses three actions (or the logged two-action fallback), `pause` feedback, `shuffle` order, rules over the bin label, explanations from the dataset, no slots, and no network or LLM call at run time.
    - _Requirements: 12.2, 12.3, 12.4, N1_
  - [x] 5.3 `[Curator]` Review the Curator-owned generated files (design G1): `recycle-app/ATTRIBUTION.md`, `data/`, `deck.config.ts`, the `expected` block, `boundary-words.json`, `deck.json` and `deck.report.json` against the licence and the sample; request fixes through a re-run, not hand edits, unless the fix is a typo.
    - _Requirements: 8.4, 12.2_
  - [x] 5.4 `[Designer]` Review `recycle-app/theme.css` (distinct palette, AA in both variants, Haunted block intact) and screenshots at 390×844 and 320×568.
    - _Requirements: 8.1, 8.2, 8.3_
  - [x] 5.5 `[AppBuilder]` Confirm the generator wrote `recycle-app/boundary-words.json` (no generic code word such as `bin`) and pasted the core-untouched proof and `pnpm check:boundaries` output into `GENERATION.md`; confirm state `generated`.
    - _Requirements: 10.1, 10.2, 12.6_
  - [x] 5.6 `[AppBuilder]` Checkpoint: `pnpm check` passes and `git diff --stat <base> -- packages/` is empty, where `<base>` is the commit recorded as the `Base:` line of the run's `GENERATION.md` (`git rev-parse HEAD` at the start of the run).
    - _Requirements: 10.1, 10.4, N1_

- [x] 6. Third-app e2e and demo rehearsal (PR 6)
  - Depends on: group 5; group 2.
  - [x] 6.1 `[QA]` Review and run the generated `recycle-app/e2e/recycle.spec.ts` against `recycle-app/out/`: keyboard-only play of every card, Next on Enter, results reached, accessible names.
    - _Requirements: 12.5, 9.2_
  - [x] 6.2 `[QA]` Independently re-run the core-untouched proof on the PR branch and check the guard hook fired during generation (Kiro hook history or the log).
    - _Requirements: 10.1, 11.2_
  - [x] 6.3 `[QA]` Rehearsal: run the generator on `briefs/rehearsal/` in a scratch worktree, time it, and record the outcome and the demo beats (brief, hook, configs, report iteration, app, proof) in the PR.
    - _Requirements: 13.2, 13.3_
  - [x] 6.4 `[QA]` Checkpoint: `pnpm check` passes and all e2e specs pass.

- [ ] 7. Deploy the third app (PR 7, P1)
  - Depends on: group 6; foodsense group 6 (site-build pattern).
  - [ ] 7.1 `[AppBuilder]` Add `recycle-app` to the app list of `scripts/build-site.mjs` at `/which-bin/` (no new Vercel project, no `packages/` change), confirm the offline build, check it on the shared preview URL and the production URL (logged-out use on a phone, no third-party request, first card within 2 s on throttled 4G, `deck.json` size), and add the production URL to `recycle-app/README.md`.
    - _Requirements: 12.7, 14.1, 14.2, 14.4_
  - [ ] 7.2 `[AppBuilder]` Build the landing page in `site/` (static, no third-party request, one link per app in the build script's list, tokens and Haunted look from the shared theme); `[Designer]` reviews `site/` (layout, contrast, phone width) before merge.
    - _Requirements: 14.3_
  - [ ] 7.3 `[AppBuilder]` Checkpoint: `pnpm check` passes.

## Traceability

| Requirement | Tasks |
|---|---|
| 1.1–1.9 | 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8 |
| 2.1–2.5 | 1.7 |
| 3.1–3.5 | 3.1, 3.5 |
| 4.1–4.3 | 1.6, 3.2, 3.3, 5.1 |
| 5.1–5.3 | 3.2 |
| 6.1–6.6 | 3.2 |
| 7.1–7.5 | 3.3, 5.1 |
| 8.1–8.5 | 3.3, 4.1, 5.3, 5.4 |
| 9.1–9.3 | 2.1, 2.2, 2.3, 3.3, 6.1 |
| 10.1–10.4 | 3.3, 5.5, 5.6, 6.2 |
| 11.1–11.3 | 3.4, 6.2 |
| 12.1–12.7 | 4.1, 4.2, 5.1, 5.2, 5.3, 5.5, 6.1, 7.1 |
| 14.1–14.4 | 7.1, 7.2 |
| 13.1–13.3 | 3.5, 4.3, 6.3 |
| N1–N5 | N1: 5.6; N2: 1.7; N3: 1.8; N4: 1.8; N5: 3.1 |
