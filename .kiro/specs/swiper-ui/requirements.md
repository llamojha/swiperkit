Status: approved

# Requirements: swiper-ui

## Introduction

`@swiperkit/ui` is the React 19 rendering layer: client components that turn a validated app config and deck into the shared swipe grammar of the approved design (`docs/design/README.md`, `docs/design/flows.md`, `docs/design/poc/swipe.js`). Stat row on top, prompt, one faint line, the card, one feedback line, quiet text buttons with key hints; drag with tilt from the bottom edge, a choice label on the card, fly-off and flip-in; live announcements, reduced motion, and designed loading, empty, error, resume and results states. All game logic comes from `@swiperkit/core` (swiper-core spec); all types from `@swiperkit/schema` (swiper-schema spec). Visual values come only from theme tokens (CSS custom properties). The package imports nothing from Next.js; apps own the Next.js shell.

Glossary:

| Term | Meaning |
|---|---|
| Session | One `<SwipeSession>` instance: an engine, a session state, a store and the screen it shows |
| Screen | One of `loading`, `error`, `empty`, `resume`, `playing`, `results` |
| Stat | One column of the stat row: decorative icon, current value and a text label |
| Drag direction | The action direction the card is currently dragged toward (`left`, `right`, `up`, `down`), or none |
| Commit | Answering the current card by gesture, button or key |
| Preview | The marks on trait stats and the live line that show what the dragged action will change |
| Delta | The change in a trait's percentage shown briefly after an answer (`+12`, `−6`, `0`) |
| Copy | User-facing text, looked up by key (design "Copy keys") |
| Token | A `--sk-*` CSS custom property from the design token list |

## Requirements

### Requirement 1: Package boundaries and client rendering

**User Story:** As the crew, I want the UI package to be React-only client code over the public engine API, so that any Next.js app (or any React host) can render it and the core stays framework-free.

#### Acceptance Criteria

1. THE SYSTEM SHALL depend at run time on `@swiperkit/core`, `@swiperkit/schema` and the peer dependencies `react` and `react-dom` (19.x) only.
2. THE SYSTEM SHALL NOT import `next` or any `next/*` module, any app folder, or any non-public `@swiperkit/*` path (enforced by `pnpm check:boundaries` and a unit test).
3. THE SYSTEM SHALL mark every module that uses React state, effects or browser APIs with the `"use client"` directive, including `src/index.ts`.
4. THE SYSTEM SHALL NOT read `window`, `document`, `localStorage`, `matchMedia` or `crypto` during render, so that server prerendering produces markup without errors and hydration does not mismatch.
5. THE SYSTEM SHALL contain no application-domain words in identifiers, class names, default copy, comments or tests.
6. THE SYSTEM SHALL use no state, CSS or animation library; gestures use Pointer Events and motion uses CSS transforms and opacity.

### Requirement 2: Session wiring

**User Story:** As an app builder, I want one component that takes my config, deck, registry and storage and runs the whole game, so that the app shell stays a thin page.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `<SwipeSession>` with exactly the props in design "Public API".
2. WHEN `<SwipeSession>` mounts THE SYSTEM SHALL validate `config` with `parseAppConfig` and the deck with `parseDeck`, then call `createEngine({ config, deck, registry, onDiagnostic })`.
3. WHEN `deck` is a function THE SYSTEM SHALL call it once per load attempt and await its result while showing the loading screen.
4. IF config or deck validation fails, `createEngine` returns errors, or the deck loader rejects, THEN THE SYSTEM SHALL show the error screen and call `onEvent({ type: "error", errors })` with the issues or engine errors.
5. WHEN `storage` is omitted or `"local"` THE SYSTEM SHALL use `createWebStore(window.localStorage)` after mount, falling back to `createMemoryStore()` IF `localStorage` access throws; WHEN `storage` is `"none"` THE SYSTEM SHALL use `createMemoryStore()`; WHEN it is a `KeyValueStore` THE SYSTEM SHALL use it as given.
6. WHEN `seed` is omitted THE SYSTEM SHALL draw one 32-bit seed per new session from `crypto.getRandomValues` after mount; WHEN `seed` is given THE SYSTEM SHALL use it for every new session.
7. THE SYSTEM SHALL dispatch every answer through the engine (`applyAction` / `advance` / `restart`) and render only from the returned state, outcome, `progress`, `traitScores`, `availableActions` and `getResult`.
8. WHEN a transition returns an error THE SYSTEM SHALL keep the current state and screen, ignore the input, and call `onEvent({ type: "diagnostic", error })`.
9. WHEN `config` or `deck` props change identity after mount THE SYSTEM SHALL ignore the change; a new game needs a new `key` on `<SwipeSession>`.

### Requirement 3: Screen states

**User Story:** As a player, I want a designed screen for every situation, so that I never see a blank page or raw error text.

#### Acceptance Criteria

1. WHILE the deck loader is pending or the store has not been read after mount THE SYSTEM SHALL show the loading screen: a flat placeholder block, the loading title and body copy, inside an element with `role="status"`.
2. WHEN the session fails to start (Requirement 2.4) THE SYSTEM SHALL show the error screen with `role="alert"`, the error title and body copy, and a "Try again" button that repeats the load; THE SYSTEM SHALL NOT show issue messages, codes or paths.
3. WHEN the parsed deck has no cards THE SYSTEM SHALL show the empty screen with its title and body copy, and WHEN `exitHref` is set a link to it labelled with the empty-exit copy.
4. WHEN a stored session with at least one answer and phase other than `complete` is loaded THE SYSTEM SHALL show the resume screen with the answered and total counts, a "Keep going" button that continues that state and a "Start over" button that clears it and starts a new session.
5. WHEN a stored session in phase `complete` is loaded THE SYSTEM SHALL show the results screen for it without recording it as completed again.
6. WHEN the error, empty or resume screen appears THE SYSTEM SHALL move focus to its heading; the loading screen SHALL NOT move focus.
7. THE SYSTEM SHALL render an optional decorative state icon from the `stateIcon` slot on the loading, empty, error and resume screens, hidden from assistive technology.

### Requirement 4: Persistence

**User Story:** As a player, I want my progress kept on this device after every card, so that I can leave and come back.

#### Acceptance Criteria

1. WHEN a transition succeeds THE SYSTEM SHALL call `saveSession(store, engine, state)` after the new state is rendered, never before the next card is shown.
2. IF `saveSession`, `loadSession`, `clearSession` or `recordCompleted` returns an error THEN THE SYSTEM SHALL continue the game unchanged and call `onEvent({ type: "diagnostic", error })`.
3. WHEN a session reaches phase `complete` THE SYSTEM SHALL call `recordCompleted(store, engine, state, Date.now())` exactly once for that session.
4. WHEN the player chooses Play again or Start over THE SYSTEM SHALL call `clearSession`, start a new session with a new seed (Requirement 2.6), show the playing screen and call `onEvent({ type: "restart" })`.
5. THE SYSTEM SHALL NOT delay any animation or input on a storage call.

### Requirement 5: Card and card stack

**User Story:** As a player using any input, I want one clear card at a time that names itself, so that I always know what I am answering.

#### Acceptance Criteria

1. THE SYSTEM SHALL render the current card as an element with `role="group"`, `aria-roledescription="card"` and an accessible name from the card-label copy ("Card {position} of {total}: {title}").
2. THE SYSTEM SHALL render a default face with the card image (with `image.alt` as its alt text, `alt=""` when the card says decorative), else the glyph hidden from assistive technology, then the title and the description.
3. WHEN the `cardFace` slot is set THE SYSTEM SHALL render it as the card face with `{ card, position, total }`, and keep the card group, choice labels, gesture handling and back face around it.
4. THE SYSTEM SHALL render a back face for the flip-in from the `cardBack` slot (empty when unset), hidden from assistive technology.
5. THE SYSTEM SHALL keep at most one interactive card in the stack; a card that is flying off SHALL be inert (`inert` attribute), hidden from assistive technology and ignore pointer input.
6. THE SYSTEM SHALL keep card text inside the card at every supported size by sizing card content with container query units, and SHALL NOT truncate the title.

### Requirement 6: Gesture model

**User Story:** As a touch or mouse player, I want to drag the card toward an answer and have it react under my finger, so that swiping feels direct and forgiving.

#### Acceptance Criteria

1. WHEN a primary pointer (`isPrimary`, and `button === 0` for mouse) goes down on the interactive card in phase `answering` THE SYSTEM SHALL start a drag and capture the pointer; other pointers and buttons SHALL be ignored.
2. WHILE dragging THE SYSTEM SHALL translate the card by the pointer offset (vertical offset scaled by 0.25 on the horizontal axis) and rotate it by `clamp(dx / (width / 2), -1, 1) × --sk-tilt-max` around its bottom edge (`transform-origin: 50% 100%`).
3. THE SYSTEM SHALL take the drag direction from the dominant axis: horizontal when `|dx| >= |dy|`, else vertical; a direction counts only WHEN its offset exceeds 10px and an available action on the card declares that direction.
4. WHEN the pointer is released and the raw offset along the drag direction is at least `max(70px, 0.28 × card width)` (horizontal) or `max(70px, 0.28 × card height)` (vertical) THE SYSTEM SHALL commit the action that declares that direction.
5. WHEN the pointer is released below the threshold, the drag has no direction, or `pointercancel` fires THE SYSTEM SHALL spring the card back to rest over `--sk-motion-return` with `--sk-motion-ease-return`.
6. WHEN the pointer moves less than 6px between down and up THE SYSTEM SHALL treat it as a tap and do nothing.
7. THE SYSTEM SHALL set `touch-action: pan-y` on the card WHEN no available action declares `up` or `down`, and `touch-action: none` otherwise, so vertical page scroll keeps working for two-way decks.
8. THE SYSTEM SHALL implement the drag maths as pure functions (design "Gesture model") so they are unit-tested without a browser.

### Requirement 7: Choice label on tilt

**User Story:** As a player, I want to see which answer I am about to give while dragging, so that I can stop before committing to the wrong one.

#### Acceptance Criteria

1. WHILE dragging toward a direction THE SYSTEM SHALL show that action's label as a pill on the card, pinned to the card's inner edge (the edge facing the screen centre: top left when dragging right, top right when dragging left, top centre for up and bottom centre for down).
2. THE SYSTEM SHALL fade the pill in with distance: `opacity = min(1, |offset| / threshold × 2.5)`, and keep the other pills at opacity 0.
3. WHILE dragging THE SYSTEM SHALL clamp the visual offset so the visible pill stays at least 12px inside the viewport, and SHALL use the raw pointer offset for the commit threshold.
4. THE SYSTEM SHALL hide the pills from assistive technology, because the action buttons carry the same names.

### Requirement 8: Fly-off, flip-in and non-blocking answers

**User Story:** As a player, I want the next card ready the moment I answer, so that the game never makes me wait.

#### Acceptance Criteria

1. WHEN an action is committed by gesture, button or key THE SYSTEM SHALL dispatch it to the engine in the same event handler, before any animation runs.
2. WHEN the engine moves to the next card THE SYSTEM SHALL animate the answered card off in the committed direction (translate by 1.3 × card size, rotate by 1.6 × `--sk-tilt-max`, fade out over `--sk-motion-fly` with `--sk-motion-ease-fly`) and remove it when the animation ends.
3. WHEN a new card becomes current THE SYSTEM SHALL flip it in from its back (Y rotation 180° to 0°, backface hidden) over `--sk-motion-flip`, while it is already interactive.
4. WHEN the last card is answered THE SYSTEM SHALL disable the action buttons, finish the fly-off, then show the results screen.
5. WHEN the element animation API is unavailable THE SYSTEM SHALL apply the end state at once and continue.
6. THE SYSTEM SHALL NOT wait on storage, network or a timer before accepting the next answer, except the fly-off of the last card (8.4).

### Requirement 9: Action buttons

**User Story:** As a keyboard, switch or screen-reader player, I want a visible button for every action, so that I can play without gestures.

#### Acceptance Criteria

1. THE SYSTEM SHALL render one `<button type="button">` per declared action, ordered by direction `left`, `up`, `down`, `right`, visible at all times during play.
2. THE SYSTEM SHALL give each button its action label as its accessible name, show the label as visible text, and set `aria-keyshortcuts` to the action's `key`.
3. THE SYSTEM SHALL show the key as a key cap next to the label (arrow keys as `←` `↑` `↓` `→`, single characters upper-cased, other keys by name), hidden from assistive technology.
4. WHEN copy `action.<id>.sub` or the action's `hint` is set THE SYSTEM SHALL show it as a muted line under the label and reference it with `aria-describedby`.
5. WHEN an action is not available on the current card THE SYSTEM SHALL disable its button; WHEN the screen is not `playing` or the session is not in phase `answering` THE SYSTEM SHALL disable every action button.
6. THE SYSTEM SHALL make every button at least 44 × 44 CSS pixels.

### Requirement 10: Keyboard map

**User Story:** As a keyboard player, I want the keys shown on the buttons to answer from anywhere on the page, so that I can play fast without tabbing.

#### Acceptance Criteria

1. WHILE the playing screen is shown THE SYSTEM SHALL listen to `keydown` on the document and, WHEN `event.key` equals an available action's `key`, commit that action and call `preventDefault()`.
2. THE SYSTEM SHALL ignore a key event WHEN `altKey`, `ctrlKey` or `metaKey` is set, WHEN `event.repeat` is true, WHEN `event.defaultPrevented` is true, or WHEN the target is an `input`, `textarea`, `select` or editable element.
3. WHEN the session is in phase `feedback` (pause timing) THE SYSTEM SHALL advance on `Enter` or on the Next button, and ignore action keys.
4. WHEN Why? is open and `Escape` is pressed THE SYSTEM SHALL close it and return focus to the Why? button.
5. THE SYSTEM SHALL remove its document listeners when the playing screen unmounts.

### Requirement 11: Stat row

**User Story:** As a player, I want to see my stats with their names and values at all times, so that I never have to guess what an icon means.

#### Acceptance Criteria

1. THE SYSTEM SHALL render each stat as an icon, its current value and a short text label, all visible at all times (never only on hover or focus).
2. WHEN `stats` is omitted THE SYSTEM SHALL show, in classification, points, current streak and cards left, and in preference, one trait stat per entry of `config.traits.items` in declaration order.
3. WHEN a trait is unseen (`seen: false`) THE SYSTEM SHALL show `--` as its value, render its gauge empty, and announce it as not seen yet; otherwise THE SYSTEM SHALL show `{percent}%` and fill its gauge to `score`.
4. THE SYSTEM SHALL give each stat one screen-reader sentence from copy (for example "Score: 3", "Nature: 79 percent. 50 percent is neutral.") and hide the visible icon, value and label from assistive technology so nothing is read twice.
5. THE SYSTEM SHALL make each stat focusable (`tabIndex=0`) so its sentence is read on focus, and render the list with an accessible name from copy.
6. WHEN a stat's value changes after an answer THE SYSTEM SHALL pulse its icon once over `--sk-motion-pulse`.
7. THE SYSTEM SHALL take trait labels from `config.traits.items[].label` and stat labels from copy; labels SHALL NOT change with the theme variant.
8. WHEN the `statIcon` slot is set THE SYSTEM SHALL render it as the decorative icon with `{ stat }`; WHEN it is unset THE SYSTEM SHALL render a neutral gauge or dot so the column still has an icon.

### Requirement 12: Directional effect preview

**User Story:** As a preference player, I want to see which traits a card will move before I let go, so that each swipe is a deliberate choice.

#### Acceptance Criteria

1. WHILE dragging toward a direction in `preference` mode THE SYSTEM SHALL mark every trait stat the card carries (weight > 0) with an arrow whose direction is the sign of the dragged action's summed `traits` coefficient (`up` when positive, `down` when negative), in the `good` colour for up and the `bad` colour for down.
2. THE SYSTEM SHALL size each arrow by the card's weight for that trait: strength 1 for `w <= 1/3`, 2 for `w <= 2/3`, 3 (two arrows) above; and SHALL underline the trait's label in the arrow's colour and dim unmarked stats to 45% opacity.
3. WHILE previewing THE SYSTEM SHALL replace the faint line with the preview line from copy, naming the traits in descending weight, ties in declaration order ("Love it: Relaxation and Nature go up").
4. WHEN the drag direction changes to a direction THE SYSTEM SHALL announce the preview line once through the live region.
5. WHEN the drag ends, springs back or commits THE SYSTEM SHALL remove every preview mark and restore the faint line.
6. WHEN the dragged action's summed `traits` coefficient is 0 or the card carries no declared trait THE SYSTEM SHALL show no marks and no preview line.
7. WHEN mode is `classification` THE SYSTEM SHALL NOT preview anything while dragging, because a preview would reveal the answer.
8. THE SYSTEM SHALL carry direction by arrow shape and words, never by colour alone.

### Requirement 13: Swipe deltas

**User Story:** As a preference player, I want to see how much each trait moved after a swipe, so that the profile feels earned.

#### Acceptance Criteria

1. WHEN an answer changes trait scores THE SYSTEM SHALL show, above each trait stat the card carries, the change in rounded percent between `traitScores` before and after (`+12`, `−6` with a true minus sign, or `0`), in `good`, `bad` or muted colour respectively.
2. THE SYSTEM SHALL fade the delta out over about 1.7 s (constant `DELTA_HOLD_MS = 1700`) and replace it when a newer answer arrives.
3. WHEN a trait moves from unseen to seen THE SYSTEM SHALL show the delta from 50.
4. WHEN the gauge value changes THE SYSTEM SHALL animate the fill over `--sk-motion-pulse`.

### Requirement 14: Answer feedback

**User Story:** As a player, I want one short line about the card I just answered with an optional "Why?", so that I learn without being stopped.

#### Acceptance Criteria

1. THE SYSTEM SHALL reserve a feedback slot of at least a fixed minimum height between the card and the buttons so the layout does not move when feedback appears, and SHALL keep the page within one viewport when the slot's content is longer (Requirement 22.2).
2. WHEN `feedback.timing` is `inline` or `pause` and an action succeeds THE SYSTEM SHALL show one line that starts with the answered card's subject (Requirement 14.8), then: in classification a check or cross icon with the correct or wrong copy and the answer copy naming the expected action's label; in preference an up or down triangle with the traits that went up or down (from `outcome.traitDeltas`) or the no-change copy.
3. WHEN the outcome has an `explanation` THE SYSTEM SHALL show a Why? button with `aria-expanded` and `aria-controls` that toggles the explanation text below the line, without blocking the next card.
4. WHEN the player starts dragging the next card more than 6px THE SYSTEM SHALL fade the feedback line out over 160ms; WHEN a newer answer arrives THE SYSTEM SHALL replace the line and close Why?.
5. WHEN `feedback.timing` is `pause` THE SYSTEM SHALL keep the answered card in place, show a Next button after the line, move focus to it, and advance on activation.
6. WHEN `feedback.timing` is `end` or `none` THE SYSTEM SHALL show no feedback line; the results screen carries the review.
7. THE SYSTEM SHALL never signal right or wrong by colour alone: an icon and words SHALL accompany the colour.
8. THE SYSTEM SHALL take the subject of the feedback line and of its announcement from the optional `cardSubject(card)` prop, and SHALL use `card.title` WHEN the prop is absent or returns an empty string.
9. WHEN the feedback answer line is taller than its box THE SYSTEM SHALL scroll it inside its own box, SHALL make that box a tab stop only while it overflows, and SHALL keep the Why? and Next buttons outside the scrolling box; WHEN the Why? text is open THE SYSTEM SHALL cap it at 40% of the viewport height and scroll it inside; THE SYSTEM SHALL keep the full feedback text in the live region.

### Requirement 15: Live announcements

**User Story:** As a screen-reader player, I want each result spoken once in plain words, so that I can follow the game without seeing it.

#### Acceptance Criteria

1. THE SYSTEM SHALL render one visually hidden `aria-live="polite"` `aria-atomic="true"` region per session and route every announcement through it; the visible feedback line SHALL NOT be a live region.
2. WHEN an answer succeeds THE SYSTEM SHALL announce, from copy: in classification the card, correct or not quite, the expected label, the points and the streak, plus the Why hint when an explanation exists; in preference the card, the action label and each changed trait with its percent change ("Nature up 12", "Culture unchanged").
3. WHEN the next card is shown THE SYSTEM SHALL append the next-card copy with its title to the same announcement, or the last-card copy after the final answer.
4. WHEN the results screen opens after play THE SYSTEM SHALL announce the `results.announce` copy, filling these placeholders from the `SessionResult`: `{answered}` and `{total}` always; `{correct}` and `{points}` WHEN a `score-summary` section exists; `{archetype}` (the archetype's name) WHEN a `trait-profile` section exists. A placeholder whose section is absent SHALL render as empty text. The default copy uses none of them, so an app can say "You sorted {correct} of {total} foods right" or name the player's type without a slot.
5. WHEN the same text must be announced twice in a row THE SYSTEM SHALL clear the region and set the text again on the next frame so it is spoken again.
6. WHEN `feedback.timing` is `end` or `none` THE SYSTEM SHALL announce only the next-card or last-card copy after each answer.

### Requirement 16: Progress

**User Story:** As a player, I want to see how far I am through the deck, so that I know how much is left.

#### Acceptance Criteria

1. THE SYSTEM SHALL render a thin progress line with `role="progressbar"`, `aria-valuemin=0`, `aria-valuemax=total`, `aria-valuenow=answered`, `aria-valuetext` from copy ("3 of 8 cards finished") and an accessible name from copy.
2. WHEN no card has been answered THE SYSTEM SHALL show the first-run line under the prompt (copy `hint.first`, defaulting to `config.app.instruction`); after the first answer THE SYSTEM SHALL show the position copy ("4 / 8") in the same place.
3. WHEN copy `prompt` is set THE SYSTEM SHALL show it as one short line above the faint line.
4. THE SYSTEM SHALL never show `answered` greater than `total` (invariant 3 as rendered).

### Requirement 17: Results

**User Story:** As a player, I want a clear result screen that explains every number, so that I know what I achieved and what to do next.

#### Acceptance Criteria

1. WHEN `engine.getResult(state)` is non-null THE SYSTEM SHALL show the results screen with a heading and one block per result section in config order.
2. THE SYSTEM SHALL render default sections: `score-summary` (correct of answered, best streak, a headline from copy chosen by accuracy), `category-breakdown` (a review list of the review cards with their expected label and explanation, or the perfect-round copy), `trait-profile` (archetype name, each trait's percent or "not seen yet", and the copy note that 50% is neutral), `recommend` (each item's title, `percent`% match and one sentence explaining how match is computed) and `custom` (nothing, unless the `results` slot renders it).
3. WHEN the `results` slot is set THE SYSTEM SHALL render it instead of the default sections, with `{ result, config, deck, traitScores, copy }`, keeping the heading, restart button, exit link and focus behaviour.
4. THE SYSTEM SHALL show a Play again button (Requirement 4.4) and, WHEN `exitHref` is set, a link to it labelled with the exit copy.
5. WHEN the results screen opens THE SYSTEM SHALL move focus to the results heading.
6. THE SYSTEM SHALL label every number on the results screen with words that say what it is.
7. WHEN the session completes THE SYSTEM SHALL call `onEvent({ type: "complete", result })` once.

### Requirement 18: Focus management

**User Story:** As a keyboard player, I want focus to stay somewhere sensible through every transition, so that I never lose my place.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a visible focus ring on every focusable element via `:focus-visible` (2px `--sk-color-focus` outline, 3px offset).
2. WHEN an action is committed by a button THE SYSTEM SHALL keep focus on that button while it stays enabled.
3. WHEN the focused element is removed or disabled by a transition THE SYSTEM SHALL move focus to the current card group (`tabIndex=-1`), or to the screen heading when no card is shown, never to `document.body`.
4. WHEN Keep going is chosen on the resume screen THE SYSTEM SHALL move focus to the current card group.
5. WHEN the pause Next button advances THE SYSTEM SHALL move focus to the action button last used, or the first enabled action button.
6. THE SYSTEM SHALL keep the tab order: theme toggle (when rendered by the app), stats, Why? or Next when shown, action buttons.

### Requirement 19: Reduced motion

**User Story:** As a player who is sensitive to motion, I want animations replaced by instant changes or fades, so that the game is comfortable.

#### Acceptance Criteria

1. THE SYSTEM SHALL read `prefers-reduced-motion: reduce` with `matchMedia` after mount and follow changes while mounted.
2. WHILE reduced motion is on THE SYSTEM SHALL drag without rotation, skip the flip-in, spring-back animation, pulse and gauge fill transition, and replace the fly-off with an opacity fade of at most 160ms.
3. WHILE reduced motion is on THE SYSTEM SHALL show deltas without fading and remove them after `DELTA_HOLD_MS`.
4. THE SYSTEM SHALL keep the loading placeholder still under reduced motion.
5. THE SYSTEM SHALL also disable these animations through a `@media (prefers-reduced-motion: reduce)` block in its stylesheet, so the first paint is already correct.

### Requirement 20: Theme tokens and variants

**User Story:** As a designer, I want every visual value to come from theme tokens, so that FoodSense, TravelTaste and Haunted are themes, not component changes.

#### Acceptance Criteria

1. THE SYSTEM SHALL read colours, type, spacing, radius, shadow, card shape, motion and tilt only from the `--sk-*` custom properties in the design token list (design "Theme tokens").
2. THE SYSTEM SHALL NOT contain colour literals (`#hex`, `rgb(`, `hsl(`, named colours) in its components or stylesheet outside `src/tokens/` (checked by a unit test).
3. THE SYSTEM SHALL export its stylesheet as `@swiperkit/ui/styles.css`, with all class names prefixed `sk-`, and the Designer's default tokens as `@swiperkit/ui/tokens.css`.
4. THE SYSTEM SHALL use every `--sk-color-<x>` only with its paired `--sk-color-on-<x>` (or `text` on `bg`, `muted` on `bg`, `on-surface` / `surface-muted` on `surface`), never across pairs.
5. WHEN `variant` is set THE SYSTEM SHALL set `data-sk-variant="<id>"` on the session root as a state hook and use the variant's copy (Requirement 21.2). `data-sk-variant` carries no tokens: the variant's tokens come from the app's theme CSS, which scopes on `data-theme-variant` set by the app shell on the app root.
6. THE SYSTEM SHALL export `<ThemeVariantToggle>`, a toggle button with `aria-pressed` and an accessible name from its label, for apps that declare `theme.variants`.

### Requirement 21: Copy

**User Story:** As an app author, I want every user-facing word to come from overridable copy with plain defaults, so that each app speaks its own language without code.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `defaultCopy` with an English default for every key in design "Copy keys", written in plain everyday words with no engine terms ("action id", "mode", "schema", "strategy", "deck" excepted only where a player would say it).
2. THE SYSTEM SHALL resolve a key in this order: `props.copy[key]`, `config.copy["variants.<variant>.<key>"]` WHEN a variant is set, `config.copy[key]`, `defaultCopy[key]`.
3. THE SYSTEM SHALL fill `{name}` placeholders from the values the design lists for each key, leave unknown placeholders empty, and treat `{{` / `}}` as literal braces.
4. THE SYSTEM SHALL join lists of names with the `list.and` copy ("A, B and C").
5. THE SYSTEM SHALL NOT override action labels through copy; action labels come only from `config.actions[].label`.

### Requirement 22: Layout

**User Story:** As a phone player, I want the whole game to fit my screen, so that I can play without scrolling.

#### Acceptance Criteria

1. THE SYSTEM SHALL lay out, top to bottom: progress line, stat row, prompt, faint line, card stage, feedback slot, action buttons, centred within `--sk-app-width`.
2. THE SYSTEM SHALL make the play screen exactly one viewport tall (`100dvh`) so the card stage and the feedback slot share the remaining height; WHEN the viewport is 390 × 844 or 320 × 568 CSS pixels, or less than 640px tall, THE SYSTEM SHALL show the stat row, prompt, card, feedback line, Next and every action button without vertical or horizontal scrolling, in every feedback state (verified by the apps' Playwright tests, `testing.md`); WHILE the feedback pause makes the card unanswerable THE SYSTEM SHALL allow the stage a smaller minimum height than while a card is answerable.
3. THE SYSTEM SHALL let the card stage take the remaining height and size the card inside it from `--sk-card-ratio` and `--sk-card-max`.
4. WHEN the viewport is narrower than 360px and the stat row has more than 4 stats THE SYSTEM SHALL wrap it into rows of at most 3.
5. THE SYSTEM SHALL work from 320px wide up to desktop with no fixed-width element wider than the viewport.
6. WHERE the app passes the optional `footer` extension point THE SYSTEM SHALL render it inside the session container as the last row on every screen, sized to its own height, after the action buttons in tab order; WHEN `footer` is not passed THE SYSTEM SHALL render nothing for it. (Producer-approved addition: app shells place the variant toggle and data credit inside the one-viewport layout of 22.2.)

### Requirement 23: Testing

**User Story:** As the crew, I want the UI's logic and accessible names covered by fast unit tests, so that regressions are caught in `pnpm check` without a browser.

#### Acceptance Criteria

1. THE SYSTEM SHALL test pure logic (gesture maths, copy resolution and formatting, stat and preview derivation, delta computation, screen controller) with Vitest.
2. THE SYSTEM SHALL test components with Vitest and Testing Library in a DOM environment, querying by role and accessible name.
3. THE SYSTEM SHALL test that every action button's accessible name equals its action label, that every stat exposes its sentence, and that the card group carries its name.
4. THE SYSTEM SHALL test a full keyboard-only play-through of a generated two-action deck in each mode to the results screen, using an in-memory store and a fixed seed.
5. THE SYSTEM SHALL NOT include Playwright tests; browser smoke and layout checks belong to the apps and `e2e/`.
6. Tests SHALL use a fixed seed, an injected store and fake timers; none SHALL depend on real time.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | THE SYSTEM SHALL contain no `any` in its public API and SHALL export exactly the names listed in design "Public API". |
| N2 | THE SYSTEM SHALL respond to a commit (state rendered, next card interactive) within one frame of the input event on a mid-range phone; the engine call is synchronous (swiper-core N6). |
| N3 | THE SYSTEM SHALL meet WCAG 2.2 AA for its own markup: names, roles, states, focus visible, target size, no information by colour alone. Contrast of token pairs is the Designer's (design README "Contrast"). |
| N4 | THE SYSTEM SHALL use no emoji in components, default copy, tests or stories. |
| N5 | THE SYSTEM SHALL keep interaction logic free of direction meanings: directions map to actions only through `action.direction`. |

## Design rules traced

| Rule (steering / design docs) | Requirement |
|---|---|
| Never an icon alone | 11.1, 11.4, 11.8, 12.8 |
| Choice label on tilt, clamped into viewport | 7.1–7.3 |
| Pivot from bottom edge, flip-in, pulse | 6.2, 8.3, 11.6 |
| Non-blocking feedback with Why? | 8.1, 8.6, 14.2–14.4 |
| Every action has button + key, keys shown | 9.1–9.3, 10.1 |
| aria-live announcements, nothing read twice | 11.4, 15.1–15.6 |
| Reduced motion | 19.1–19.5 |
| Theme tokens, Haunted as config | 20.1–20.6, 21.2 |
| Designed states, no raw error text | 3.1–3.7 |
| 390×844 and 320px fit, 44px targets | 9.6, 22.1–22.5 |
| Animations never wait on network or storage | 4.5, 8.6 |
