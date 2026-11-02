# SwiperKit design direction

Status: proof of concept by the Designer, round 5 (trait prior, visible drag label, clear previous-card feedback). A clickable prototype lives in [`poc/`](poc/README.md). Screens and states are in [`flows.md`](flows.md).

**Thesis.** One swipe skeleton (stat row, prompt, card stack, drag, tilt, choice label, quiet buttons, keys, live announcements, progress, states) with every visual decision read from tokens. The look is slick and minimal, in the spirit of card-swiping kingdom games: one card in the centre, a few icons along the top, flat art, a small palette, a lot of calm space. This is the feel only. The art, icons, type and layout here are original.

The shared grammar is the skeleton story. FoodSense and TravelTaste differ in palette, typeface, illustration subject, card proportion, motion and result layout. They read as two products and are one `swipe.js` (no domain logic) plus data.

## Visual language

- **No emojis anywhere.** UI, cards, copy, docs and screenshots use none. Every picture is original inline SVG built from basic shapes: flat, geometric, three colour roles plus a background. Stat icons are small flat silhouettes. Each app has a small wordmark mark in SVG. Keys are drawn as small outlined key caps with arrow characters.
- **Flat.** No gradients, textures, dot patterns, glows or heavy borders. The only shadow is one soft shadow under the card. Hairlines are 1px.
- **Small palette per theme.** Background, card, ink, one accent, plus a "right" and a "wrong" colour. Secondary text and a track tone are derived.
- **One type family per app.** Hierarchy comes from size, weight, tracking and small-caps style labels (uppercase, letter-spaced), not from a second font.
- **Few words.** The prompt is one short line. The how-to is one faint line before the first swipe, then it becomes "n / 8". There is no boxed instruction panel.

### Layout grammar (both apps)

```
 < Demos        [mark] AppName        [ghost] Haunted off      nav row
 ───────────────────────────────────────────────────          2px progress line
              stat row (icons, no boxes)
                    short prompt
             one faint line, then "3 / 8"
          ┌─────────────────────────────┐
          │ [CHOICE LABEL, top corner]  │  card, centred, generous space
          │       flat illustration     │
          │   caption under the picture │
          └─────────────────────────────┘
             one quiet feedback line [Why?]
   <- Left choice                      Right choice ->     text buttons with key hints
        muted sublabel                    muted sublabel
```

- **Choice label.** While dragging, a small pill with the action name appears ON the card, pinned to its inner edge, the edge facing the screen centre (right drag: top left of the card; left drag: top right). It fades in with distance. The visual drag is also clamped so the label always stays fully inside the viewport, even when the card slides toward the edge. The answer threshold uses the raw pointer distance and does not change.
- **Stat row.** Never an icon alone. Every stat is a column of three things, always visible (never only on hover or focus): the icon, its current value, and a short text label under it. FoodSense: **Score**, **Streak**, **Left** (icon and number side by side, the label in small caps under them). TravelTaste: six trait gauges with the value (`62%`, or `--` when unseen) and the trait name under each (below). Labels never change with the theme; Haunted only swaps the colours. The hover tip is gone because the words are already on screen. Screen readers get one full sentence per stat ("Score: 3 foods sorted right"), and the visible pieces are hidden from them so nothing is read twice.
- **First-run line.** Before the first swipe the faint line under the prompt is one sentence that explains the stat row: TravelTaste "Each trait starts at 50%. Love a place to raise its traits."; FoodSense "Sort each food. Get it right to grow your streak." After the first swipe it becomes the quiet "2 / 8".
- **Buttons.** Quiet text buttons, left and right, each with a key cap, the action label and one muted line. They stay visible at all times and are at least 44px tall.
- **Feedback.** One line in a reserved slot between card and buttons, so nothing jumps. "Why?" opens a short explanation over the lower card edge. It never blocks the next card. The line describes the card that was just answered, so it starts with that card's short name ("Quiet villa: Relaxation and Nature went up." / "Broccoli: Correct. It is an Everyday food."), and it fades out (160ms) as soon as the user starts dragging the next card.

### TravelTaste trait gauges and preview

Six flat silhouettes (Adventure peak, Culture temple, Food bowl, Nature leaf, Nightlife moon, Relaxation sun on a horizon). Each fills from the bottom like a gauge: empty (track colour) means 0, full accent means 100%, half means 50% (neutral). A trait no card has touched yet stays empty, shows `--` as its value and reads "not seen yet" to screen readers. The percentage is always printed under the icon, with the trait name beneath it ("Nature: 79 percent. 50 percent is neutral." for screen readers).

**Effect preview while dragging.** Every trait the card will move gets a coloured arrow above its icon: an up arrow in the `good` colour on the Love it side, a down arrow in the `bad` colour on the Not for me side. Size follows the card's weight for that trait: a small arrow for weight 1, a larger arrow for weight 2, two larger arrows for weight 3. The trait's name is underlined in the same colour, and the traits the card will not move dim to 45%. Direction is carried by the arrow shape and the words, not by colour alone. One live line replaces the faint line above the card and names the traits, strongest first: "Love it: Relaxation and Nature go up", or "Not for me: Relaxation and Nature go down". The same sentence goes to the aria-live region once each time the drag crosses to a side. Everything returns to normal on release or spring-back.

**Change after a swipe.** On release (or a button press) the affected gauges fill or drain and pulse once, and the change appears in the same slot the arrows used, above the icon: `+12` in the `good` colour or `−6` in the `bad` colour (`0` in muted ink when nothing moved). It fades out over about 1.7s. With `prefers-reduced-motion` it appears without any animation and is removed after the same time. The aria-live announcement carries the numbers ("Relaxation up 50, Nature unchanged").

Label fit: at 390px the six columns are about 62px wide. Labels are sentence case at 12px with no extra letter spacing, because uppercase or synthesised small caps made "Relaxation" wider than its column. FoodSense, with only three stats, uses real uppercase small labels. Below 360px the TravelTaste row becomes two rows of three (icon on the left, value over name on the right). Trait maths is unchanged (engine formula, ADR 0002): every trait starts at 50%, Love it adds `+1 × w` to the profile, Not for me adds `-0.5 × w`, `score = clamp01(0.5 + 0.5 × profile / exposure)`, place match is `sum(w × score) / sum(w)`.

### Motion

| Moment | What happens | Token |
|---|---|---|
| Drag | The card pivots from its bottom edge (`transform-origin: 50% 100%`) and tilts with the pointer. The choice label fades in. | `--sk-tilt-max` |
| Release past the threshold | The card flies off and keeps tilting. | `--sk-motion-fly`, `--sk-motion-ease-fly` |
| Release before it | The card springs back. | `--sk-motion-return`, `--sk-motion-ease-return` |
| Next card | The next card flips in from its back (a Y rotation, backface hidden). The back shows the app mark, or the ghost in Haunted. | `--sk-motion-flip` |
| Stat change | The affected icons scale up and settle once. TravelTaste gauges also fill or drain, and a `+12` / `−6` fades out above them. | `--sk-motion-pulse`, `--sk-motion-feedback` |

FoodSense is springy (overshoot on snap-back, 12° tilt, bigger pulse). TravelTaste glides (no overshoot, 6° tilt, slower fills). **Under `prefers-reduced-motion`** there is no tilt, flip, pulse, spring or fill transition, and the `+12` / `−6` change shows without fading (then disappears after the same 1.7s). The card fades out instantly and the next card simply appears. Animations never wait on network or storage.

## FoodSense

| | |
|---|---|
| Audience and mode | Kids and families. Classification with right and wrong answers, explained. |
| Palette | Cream page, off-white card, warm ink, one terracotta accent, green and brick for right and wrong. |
| Type | Friendly rounded sans (`ui-rounded`, Nunito, Arial Rounded), weight 800 for titles. |
| Card | Portrait 5:6, 28px radius. A round pale wash holds the food, the name is large, one muted line of facts sits below. |
| Illustration subject | One food per card (broccoli, fizzy drink, apple, chips, lentil soup, donut, yogurt, chocolate spread), built from circles, rounded rectangles and a few paths. |
| Words | One pair everywhere: **Everyday food** (right) and **Sometimes food** (left). |
| Feedback | "Correct" or "Not quite", the right group named, and **Why?**. Colour is never the only signal: an icon (check or cross) and words come with it. |
| Result | Centred. A big score ("6 / 8"), one short line, then **Review these**: a clean list of the missed foods, each with its own small illustration and the one-line reason. |

## TravelTaste

| | |
|---|---|
| Audience and mode | Adults. Preference: no right answer, traits add up. |
| Palette | Deep slate page, a slightly lighter card, warm paper ink, one muted gold accent, sage and clay for right and wrong. |
| Type | One serif family (Iowan Old Style, Palatino, Georgia). Small-caps style labels for kickers and section titles. |
| Card | Portrait 10:13, 6px radius. A full-width flat scene on top, kicker, serif title and an optional line below. |
| Illustration subject | One travel scene per card (mountain huts, night market, beach villa, museum, camper van, rooftop city, thermal pools, cooking class). Scenes use a sky or background colour plus three shape colours. |
| Feedback | One line that starts with the previous card's short name: "Quiet villa: Relaxation and Nature went up." (or "went down a little") with a small up or down triangle. The gauges carry the detail. |
| Result | Left-aligned and editorial. The traveller type as a large title, a 3×2 grid of trait gauges with percentages, three places with match percentages, then a flat 4:5 share poster (one scene, type, top three traits, one place, wordmark). The poster is a preview only. |

## Haunted theme layer

`poc/haunted.css` is a palette swap that works on either app and needs no component change. It sets the same tokens and remaps the illustration colour roles, so every picture turns into purples plus the one orange accent. There is **one quiet motif**: a small ghost silhouette. It appears on the back of each card (visible during the flip), on the loading, empty, error and resume screens, and inside the theme switch. No mist, cobwebs, flicker or glow. Type, card shape and motion stay with each app.

- Switch it with the Haunted button or `?theme=haunted`. The choice is remembered in `localStorage`.
- **Copy map.** `poc/haunted-copy.js` swaps a few wording keys per app: the prompt, the faint line, the button sublabels ("a crypt treat", "monster fuel", "let it haunt someone else", "sign me up"), the results headlines ("Spooky snacks, sorted!", "Phantom traveller") and a section title. Action labels and what actions do never change. In the real build this is theme config next to the colour tokens.

## Above the fold (phones)

At 390×844 the stat row, prompt, card and both buttons fit without scrolling in both apps and both themes (verified in headless Chrome: lowest button edge at 836px, no horizontal scroll). The stage takes the height that is left, the card is sized inside it and the card content scales with the card height (container query units). At 320×568 it still fits (lowest button edge at 560px). Stat row heights: TravelTaste 78px at 390 and 88px at 320 (two rows); FoodSense 55px at both. Below 360px wide the nav drops the words "Demos" and "Haunted" and keeps the icons (they keep accessible names).

## Contrast (WCAG AA)

All ratios use the WCAG 2.x relative-luminance formula, computed with a script from the exact token values. Text needs 4.5:1. Icons, gauges, the focus ring and other UI need 3:1. The soft wash behind a FoodSense illustration and the thin progress line are decoration, so they have no ratio requirement (progress is also printed as "n / 8" and exposed as a progress bar).

**FoodSense**

| Pair | Colours | Ratio | Needs | Result |
|---|---|---|---|---|
| Text on page | #2B2118 on #F8EFDF | 13.8:1 | 4.5 | pass |
| Secondary text on page | #6A5846 on #F8EFDF | 5.9:1 | 4.5 | pass |
| Text on card | #2B2118 on #FFFDF9 | 15.5:1 | 4.5 | pass |
| Secondary text on card | #6A5846 on #FFFDF9 | 6.7:1 | 4.5 | pass |
| Primary button label | #FFFFFF on #C2410C | 5.2:1 | 4.5 | pass |
| Choice label on card (card colour on ink) | #FFFDF9 on #2B2118 | 15.5:1 | 4.5 | pass |
| Correct text and icon on page | #1E7A3C on #F8EFDF | 4.7:1 | 4.5 | pass |
| Correct on card | #1E7A3C on #FFFDF9 | 5.3:1 | 4.5 | pass |
| Not quite text and icon on page | #B3361B on #F8EFDF | 5.3:1 | 4.5 | pass |
| Not quite on card | #B3361B on #FFFDF9 | 6.0:1 | 4.5 | pass |
| Accent icons on page (UI) | #C2410C on #F8EFDF | 4.5:1 | 3 | pass |
| Focus ring on page (UI) | #1D4ED8 on #F8EFDF | 5.9:1 | 3 | pass |
| Focus ring on card (UI) | #1D4ED8 on #FFFDF9 | 6.6:1 | 3 | pass |

**TravelTaste**

| Pair | Colours | Ratio | Needs | Result |
|---|---|---|---|---|
| Text on page | #ECE6D8 on #141B22 | 14.0:1 | 4.5 | pass |
| Secondary text on page | #A9B3BB on #141B22 | 8.1:1 | 4.5 | pass |
| Text on card | #ECE6D8 on #232F3A | 11.0:1 | 4.5 | pass |
| Secondary text on card | #A9B3BB on #232F3A | 6.4:1 | 4.5 | pass |
| Primary button label | #1A1405 on #D9A94A | 8.5:1 | 4.5 | pass |
| Choice label on card (card colour on ink) | #232F3A on #ECE6D8 | 11.0:1 | 4.5 | pass |
| Correct text and icon on page | #7FC8A0 on #141B22 | 8.8:1 | 4.5 | pass |
| Correct on card | #7FC8A0 on #232F3A | 6.9:1 | 4.5 | pass |
| Not quite text and icon on page | #E8917B on #141B22 | 7.2:1 | 4.5 | pass |
| Not quite on card | #E8917B on #232F3A | 5.7:1 | 4.5 | pass |
| Gauge fill on page (UI) | #D9A94A on #141B22 | 8.0:1 | 3 | pass |
| Empty gauge on page (UI) | #5F6E7B on #141B22 | 3.3:1 | 3 | pass |
| Focus ring on page (UI) | #8EC5FF on #141B22 | 9.6:1 | 3 | pass |
| Focus ring on card (UI) | #8EC5FF on #232F3A | 7.5:1 | 3 | pass |

**Haunted**

| Pair | Colours | Ratio | Needs | Result |
|---|---|---|---|---|
| Text on page | #EDE7F6 on #110E18 | 15.8:1 | 4.5 | pass |
| Secondary text on page | #B5AACB on #110E18 | 8.7:1 | 4.5 | pass |
| Text on card | #EDE7F6 on #1C1727 | 14.5:1 | 4.5 | pass |
| Secondary text on card | #B5AACB on #1C1727 | 8.0:1 | 4.5 | pass |
| Primary button label | #1A0B00 on #FF8A3D | 8.2:1 | 4.5 | pass |
| Choice label on card (card colour on ink) | #1C1727 on #EDE7F6 | 14.5:1 | 4.5 | pass |
| Correct text and icon on page | #7EE0A8 on #110E18 | 11.9:1 | 4.5 | pass |
| Correct on card | #7EE0A8 on #1C1727 | 10.9:1 | 4.5 | pass |
| Not quite text and icon on page | #FF9393 on #110E18 | 9.0:1 | 4.5 | pass |
| Not quite on card | #FF9393 on #1C1727 | 8.2:1 | 4.5 | pass |
| Accent icons and gauge fill on page (UI) | #FF8A3D on #110E18 | 8.1:1 | 3 | pass |
| Empty gauge on page (UI) | #6F6390 on #110E18 | 3.5:1 | 3 | pass |
| Focus ring on page (UI) | #9FD0FF on #110E18 | 11.8:1 | 3 | pass |
| Focus ring on card (UI) | #9FD0FF on #1C1727 | 10.8:1 | 3 | pass |

The stat tip (hover and focus) is page ink on a page-coloured label, the same pair as "Text on page". Illustration colours carry no text. Meaning never relies on colour alone: choice labels are words, feedback has an icon and words, gauges have a percentage in text.

## Type

One family per app, so hierarchy is size, weight and tracking.

| Token | FoodSense | TravelTaste | Use |
|---|---|---|---|
| `--sk-font` | rounded sans stack | serif stack | Everything |
| `--sk-weight-title` | 800 | 600 | Titles, prompt, button labels |
| `--sk-caps` | 0.1em | 0.18em | Letter-spacing for small-caps labels |
| `--sk-text-xs` | 0.8125rem | 0.75rem | Hint, sublabels, choice label |
| `--sk-text-sm` | 0.9375rem | 0.8125rem | Feedback line, notes |
| `--sk-text-base` | 1.0625rem | 0.9375rem | Body, button labels |
| `--sk-text-lg` | 1.375rem | 1.125rem | Prompt, stat numbers |
| `--sk-text-xl` | 1.875rem | 1.75rem | Index titles |
| `--sk-text-2xl` / `-3xl` | 2.5 / 4.5rem | 2.75 / 3.5rem | Traveller type, score |

Minimum text is 12px (the small-caps labels and the hint line) on pairs with at least 5.9:1. Touch targets are at least 44×44px.

## Shared token list for `@swiperkit/ui`

All names are CSS custom properties. Components read only these. The Designer owns the values; `*-app/theme.ts` should export the same names. A theme is one background, one card, one ink, one accent, plus good and bad.

| Token | FoodSense | TravelTaste | Haunted |
|---|---|---|---|
| `--sk-color-bg` | `#F8EFDF` | `#141B22` | `#110E18` |
| `--sk-color-text` | `#2B2118` | `#ECE6D8` | `#EDE7F6` |
| `--sk-color-muted` | `#6A5846` | `#A9B3BB` | `#B5AACB` |
| `--sk-color-surface` (card) | `#FFFDF9` | `#232F3A` | `#1C1727` |
| `--sk-color-on-surface` | `#2B2118` | `#ECE6D8` | `#EDE7F6` |
| `--sk-color-surface-muted` | `#6A5846` | `#A9B3BB` | `#B5AACB` |
| `--sk-color-accent` | `#C2410C` | `#D9A94A` | `#FF8A3D` |
| `--sk-color-on-accent` | `#FFFFFF` | `#1A1405` | `#1A0B00` |
| `--sk-color-good` | `#1E7A3C` | `#7FC8A0` | `#7EE0A8` |
| `--sk-color-bad` | `#B3361B` | `#E8917B` | `#FF9393` |
| `--sk-color-track` (empty gauge, progress line) | `#E8D8BE` | `#5F6E7B` | `#6F6390` |
| `--sk-color-wash` (tint behind art) | `#F6E8D2` | `#2B3945` | `#2A2238` |
| `--sk-color-focus` | `#1D4ED8` | `#8EC5FF` | `#9FD0FF` |
| `--sk-font` | rounded sans stack | serif stack | (app) |
| `--sk-leading` | 1.5 | 1.55 | (app) |
| `--sk-weight-title` | 800 | 600 | (app) |
| `--sk-caps` | 0.1em | 0.18em | (app) |
| `--sk-text-xs` … `-3xl` | see Type | see Type | (app) |
| `--sk-space-unit` | 4px | 4px | (app) |
| `--sk-radius-card` | 28px | 6px | (app) |
| `--sk-shadow-card` (the one shadow) | `0 20px 28px -18px` warm brown | `0 26px 34px -22px` black | `0 22px 30px -20px` black |
| `--sk-card-ratio` (height / width) | 1.2 | 1.3 | (app) |
| `--sk-card-max` | 340px | 340px | (app) |
| `--sk-app-width` | 480px | 560px | (app) |
| `--sk-stats-gap` | 28px | 12px | (app) |
| `--sk-motion-fly` / `-ease-fly` | 400ms / ease-in | 520ms / smooth | (app) |
| `--sk-motion-return` / `-ease-return` | 460ms / spring | 380ms / smooth | (app) |
| `--sk-motion-flip` | 420ms | 520ms | (app) |
| `--sk-motion-pulse` | 480ms | 640ms | (app) |
| `--sk-motion-feedback` | 240ms | 420ms | (app) |
| `--sk-tilt-max` | 12deg | 6deg | (app) |

Illustration colour roles are not global tokens. Each picture uses `--c0` (scene background) and `--c1` to `--c3` (fills and strokes), set per subject by the app theme (for example `.ill--broccoli`) and remapped as a group by the Haunted layer. Removed since round 2: left, right, chip, border, on-good, on-bad, glow, art filter, decor opacity, display font.

Notes for the UI mate:

- Every `on-` token is the text colour for the token without the suffix. Never mix across pairs.
- Card art and layout are slots the app fills (`.fs-card`, `.tt-card` in the PoC). Result layout is a slot too.
- Illustrations are decorative (`aria-hidden`). The card group carries its name from the card data, so no information lives only in a picture.
