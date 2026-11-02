# Tasks: swiper-ui

Owner of every task: `[UI]`. Each numbered group is one reviewable PR into `main`. Builders tick boxes; only start once `requirements.md` says `Status: approved`.

Prerequisites owned by others (ask the owner with the exact change, `crew.md`):

| Needed | Owner | Before |
|---|---|---|
| Root dev dependencies and `vitest.config.ts` (jsdom for `packages/ui/**`) (design U9) | Producer | done 2026-11-02 |
| Root `tsconfig.json` reference to `packages/ui` (design U9) | Producer | when group 1 lands |
| `packages/ui/src/tokens/tokens.css` with every token in design "Theme tokens" (design U8) | Designer | group 3 merges |
| swiper-core `recommend` uses the weighted mean (design U3) | Engine (approved core spec, task 4.2) | group 5 merges |

Dependencies on the contract specs:

| Group | Needs merged | Can start early against |
|---|---|---|
| 1. Package, copy, pure logic | swiper-schema 1–4 types | **contract types only**, plus `test/stub-engine.ts` typed against the swiper-core `Engine` interface |
| 2. Presentational components | swiper-schema 3–4 types | **contract types only** |
| 3. Gestures, motion, styles | none beyond group 2 | **contract types only** |
| 4. `<SwipeSession>` wiring | swiper-core 2 (engine), 5 (persistence) for the swap | **typed stub**: `test/stub-engine.ts` plus a stub of the persist functions; swap to real core in 4.9 |
| 5. Results and full play-through | swiper-core 4 (results), 5 | none: needs the real engine |

- [x] 1. Package setup, copy and pure view logic (PR 1)
  - [x] 1.1 `[UI]` Update `packages/ui/package.json` (`exports` for `.`, `./styles.css`, `./tokens.css`; peers `react`/`react-dom` ^19) and add `packages/ui/tsconfig.json` (`jsx: react-jsx`, references schema and core). Add `"use client"` to `src/index.ts`.
    - _Requirements: 1.1, 1.3, 20.3_
  - [x] 1.2 `[UI]` Add `test/stub-engine.ts`: a typed implementation of the swiper-core `Engine` interface (sequential order, both modes, `pause`/`inline`/`end`/`none` timing, `traitScores` with the prior), and `test/fixtures.ts` with domain-free configs and decks.
    - _Requirements: 23.1, 23.6_
  - [x] 1.3 `[UI]` Add `src/copy/defaults.ts` (`defaultCopy`, every key in design "Copy keys") and `src/copy/copy.ts` (`resolveCopy` precedence, `formatCopy`, `joinList`).
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5_
  - [x] 1.4 `[UI]` Add `src/gesture/math.ts`: `dragFrame`, `clampToViewport`, `isTap`, `releaseOutcome` per design "Gesture model".
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 6.8, 7.2, 7.3_
  - [x] 1.5 `[UI]` Add `src/views/stats.ts`, `preview.ts`, `deltas.ts`, `feedback.ts` per design "Views", including default stats by mode, unseen traits, strength buckets, preview line order, deltas from unseen as 50, the feedback subject (`cardSubject` or title), and announcement text.
    - _Requirements: 11.2, 11.3, 11.4, 11.7, 12.1, 12.2, 12.3, 12.6, 12.7, 13.1, 13.3, 14.2, 14.6, 14.8, 15.2, 15.3, 15.6_
  - [x] 1.6 `[UI]` Add `src/session/controller.ts`: the pure `UiState` reducer with every row of design "Session controller".
    - _Requirements: 2.8, 3.1, 3.2, 3.3, 3.4, 3.5, 4.4_
  - [x] 1.7 `[UI]` Unit tests for 1.3–1.6 (tables in design "Testing strategy").
    - _Requirements: 23.1, 6.4, 12.2, 13.1, 21.2_
  - [x] 1.8 `[UI]` Static test: no `next` import, no deep `@swiperkit/*/src` import, no emoji code points, `"use client"` first in every `.tsx` and `src/index.ts`, no domain words; `package.json` lists only the allowed dependencies and peers.
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, N4_
  - [x] 1.9 `[UI]` Checkpoint: `pnpm check` passes (includes the boundary check).
    - _Requirements: 1.2_

- [x] 2. Presentational components and accessible names (PR 2)
  - [x] 2.1 `[UI]` Add `Card.tsx`: group role, roledescription, label; default face (image alt, decorative glyph, title, description); `face` slot; `back` face; choice pills (aria-hidden) placed on the inner edge.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6, 7.1, 7.4_
  - [x] 2.2 `[UI]` Add `ActionBar.tsx` and `KeyCap.tsx`: one button per action in direction order, label as name, `aria-keyshortcuts`, key cap text, sublabel with `aria-describedby`, disabled rules, 44px minimum.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_
  - [x] 2.3 `[UI]` Add `StatRow.tsx`: icon + value + label always visible, sentence for assistive technology, visible parts hidden, focusable stats, named list, `statIcon` slot with a neutral fallback icon, preview arrows and underline, dimming, delta slot, pulse key.
    - _Requirements: 11.1, 11.3, 11.4, 11.5, 11.6, 11.8, 12.1, 12.2, 12.8, 13.1_
  - [x] 2.4 `[UI]` Add `Feedback.tsx`: reserved slot, subject + icon + words, Why? (`aria-expanded`, `aria-controls`), fade class, pause Next button.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.7_
  - [x] 2.5 `[UI]` Add `Progress.tsx` (progressbar semantics) and the prompt / faint-line element (first-run, position, live preview).
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 12.3_
  - [x] 2.6 `[UI]` Add `StateScreen.tsx` (loading/error/empty/resume with roles, heading focus, `stateIcon` slot) and `ThemeVariantToggle.tsx` (`aria-pressed`, name).
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.6, 3.7, 20.6_
  - [x] 2.7 `[UI]` Component tests: names and roles of every component above; Why? toggling; state headings focused; stat sentences present and visible parts hidden.
    - _Requirements: 23.2, 23.3, 3.6, 9.2, 11.4, 14.3, 16.1_
  - [x] 2.8 `[UI]` Checkpoint: `pnpm check` passes.

- [x] 3. Gestures, motion, reduced motion and stylesheet (PR 3)
  - [x] 3.1 `[UI]` Add `src/gesture/usePointerDrag.ts`: primary-pointer start and capture, rAF-throttled frames, release and cancel handling, tap ignored, `touch-action` by declared directions.
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 6.7_
  - [x] 3.2 `[UI]` Viewport clamp of the visible pill (up to three passes) using `clampToViewport`; commit uses the raw distance.
    - _Requirements: 7.2, 7.3_
  - [x] 3.3 `[UI]` Add `src/gesture/motion.ts`: fly-off, spring-back, flip-in with token durations and a no-`animate` fallback.
    - _Requirements: 6.5, 8.2, 8.3, 8.5_
  - [x] 3.4 `[UI]` Add `CardStack.tsx`: one interactive card, inert leaving layer removed on animation end, flip-in of the new current card, last-card handling via `exit` and `onExitDone`.
    - _Requirements: 5.5, 8.2, 8.3, 8.4_
  - [x] 3.5 `[UI]` Add `src/session/useReducedMotion.ts` (matchMedia after mount, live) and apply reduced behaviour to drag, fly-off, flip, spring, pulse, fill and deltas.
    - _Requirements: 19.1, 19.2, 19.3, 19.4_
  - [x] 3.6 `[UI]` Add `src/styles/swiperkit.css`: `sk-` classes, layout grammar and stage sizing with container queries, stat row wrap below 360px, focus ring, colour pairs per design usage map, reduced-motion media block, delta fade with `DELTA_HOLD_MS`; import `../tokens/tokens.css`.
    - _Requirements: 5.6, 13.2, 13.4, 18.1, 19.5, 20.1, 20.3, 20.4, 22.1, 22.3, 22.4, 22.5_
  - [x] 3.7 `[UI]` Static test: no colour literals in `src/` outside `src/tokens/`; every `var(--sk-…)` used is in the design token list.
    - _Requirements: 20.1, 20.2_
  - [x] 3.8 `[UI]` Component tests: pointer drag commits past the threshold, springs back below it, ignores taps and secondary buttons, toward an undeclared direction always springs back; pill opacity follows distance.
    - _Requirements: 6.1, 6.3, 6.4, 6.5, 6.6, 7.2_
  - [x] 3.9 `[UI]` Checkpoint: `pnpm check` passes.

- [ ] 4. `<SwipeSession>` wiring, keyboard, announcements, focus and persistence (PR 4)
  - [x] 4.1 `[UI]` Add `src/session/useSessionController.ts`: parse config and deck, deck loader with attempt numbers, `createEngine` with `onDiagnostic`, store selection (`local` with memory fallback, `none`, injected), seed per new session, `loadSession` routing to screens.
    - _Requirements: 1.4, 2.2, 2.3, 2.4, 2.5, 2.6, 2.9, 3.1, 3.4, 3.5_
  - [x] 4.2 `[UI]` Add `SwipeSession.tsx` with exactly the props in design "Public API": composes progress, stats, prompt, stack, feedback and action bar; renders only from engine-derived views; `data-sk-variant`; `className`.
    - _Requirements: 2.1, 2.7, 20.5, 22.1, N1, N5_
  - [x] 4.3 `[UI]` Commit path: same-handler dispatch from gesture, button and key; `before` trait scores for deltas; error transitions ignored with `diagnostic`; buttons disabled when not answering; pause `advance`.
    - _Requirements: 2.7, 2.8, 8.1, 8.4, 8.6, 9.5, 14.5, N2_
  - [x] 4.4 `[UI]` Persistence effects: `saveSession` after render, `recordCompleted` once, `clearSession` on restart, storage errors as diagnostics, nothing awaits storage.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 4.5 `[UI]` Add `src/session/useKeyboard.ts`: action keys from config, ignore rules, Enter for pause Next, Escape closes Why?, cleanup on unmount.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_
  - [x] 4.6 `[UI]` Add `src/session/useAnnouncer.tsx`: one polite atomic region, clear-and-set for repeats; wire answer, next/last, preview-once-per-side and results announcements.
    - _Requirements: 12.4, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6_
  - [x] 4.7 `[UI]` Focus management: keep focus on the used button, fall back to the card group or heading, Keep going to the card group, Next back to the last action button, tab order.
    - _Requirements: 18.2, 18.3, 18.4, 18.5, 18.6_
  - [x] 4.8 `[UI]` Wire preview and feedback fade to drag events (preference only, cleared on release; fade after 6px).
    - _Requirements: 12.1, 12.5, 12.7, 14.4_
  - [ ] 4.9 `[UI]` Swap the stub for the real `@swiperkit/core` engine and persist functions once core groups 2 and 5 are merged; keep the stub only for tests that need a failing store. **Open: waits on core C2+C5.**
    - _Requirements: 2.2, 2.7_
  - [x] 4.10 `[UI]` Component tests: error screen for an invalid deck shows no issue text and emits `error`; empty deck; resume Keep going / Start over; a stored complete session opens results without recording; throwing store keeps playing; key repeat and keys in a text input ignored; live region text after an answer in each mode.
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 4.2, 10.2, 15.2, 23.2_
  - [x] 4.11 `[UI]` Checkpoint: `pnpm check` passes.

- [ ] 5. Results and full keyboard play-through (PR 5)
  - [ ] 5.1 `[UI]` Add `Results.tsx` and `ResultSections.tsx`: heading with focus, sections in config order, default renderers for the five kinds, every number labelled, `results` slot, Play again, exit link, `complete` event once.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_
  - [ ] 5.2 `[UI]` Last-card flow: fly-off then results, results announcement, `recordCompleted` once.
    - _Requirements: 8.4, 15.4, 4.3_
  - [ ] 5.3 `[UI]` Component tests: keyboard-only play-through to results in classification and preference (generated two-action decks, fixed seed, memory store, fake timers); unseen traits show "not seen yet" on results; recommend note present.
    - _Requirements: 23.4, 23.6, 17.2, 11.3_
  - [ ] 5.4 `[UI]` Hand the layout and motion checks to QA: list the 390 × 844 and 320 × 568 fit, reduced-motion and keyboard-only checks for the apps' Playwright smoke tests in the PR description.
    - _Requirements: 22.2, 23.5, N3_
  - [ ] 5.5 `[UI]` Checkpoint: `pnpm check` passes.
