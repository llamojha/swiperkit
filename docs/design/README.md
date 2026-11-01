# SwiperKit design direction

Status: proof of concept by the Designer. A clickable prototype lives in [`poc/`](poc/README.md). Screens and states are in [`flows.md`](flows.md).

**Thesis.** One swipe skeleton (the card stack, drag, tilt, buttons, keys, live announcements, progress, states) with every visual decision read from tokens. FoodSense and TravelTaste differ in six things at once: audience, palette, type, card shape, motion and result layout. In the PoC the whole interaction is one file, `poc/swipe.js`. The apps add only data and a few render functions.

| | FoodSense | TravelTaste |
|---|---|---|
| Audience | Kids and families learning everyday food choices | Adults discovering how they like to travel |
| Mode | Classification: right or wrong, explained | Preference: no right answer, traits add up |
| Mood | Playful, warm, loud, safe | Calm, editorial, a little wistful |
| Page | Cream paper with a dot pattern, light | Deep ocean blue, dark |
| Card shape | Portrait sticker: 32px radius, 4px ink outline, hard offset shadow, round emoji tile centred | Postcard: 4px radius, 1px gold hairline, soft deep shadow, art panel on top with a stamp mark, caption below |
| Type | Rounded sans (`ui-rounded`, Arial Rounded), 800 weight, base 18px | Serif display (Iowan/Palatino/Georgia) with a clean sans body, base 15px, small caps labels with letter-spacing |
| Buttons | Fat pills, 4px outline, pressed-key shadow | Flat rectangles, 1px gold outline |
| Motion | Springy. Overshoot ease, 480ms fly, 18° tilt, bouncy snap-back | Glide. No overshoot, 520ms fly, 6° tilt, slow bar fills |
| Feedback | Stops after each card. A "Correct!/Not quite" panel explains, then **Next card** | Never stops. A one-line "Your Adventure bar went up" note and a live trait meter |
| Result layout | Centred single column: score ring, "know well" stickers, "Review these" cards | Left-aligned editorial: big serif traveller type, traits and places in two columns, then a share card |

## FoodSense

- **Palette.** Cream `#FFF6E5` page, ink `#2A1F14`, orange `#C2410C` for primary actions, warm orange `#FFC27A` for Occasional, fresh green `#8EE08A` for Healthy, deeper green `#1E7A3C` / brick `#B3361B` for correct / not quite. Colour is never the only signal: badges carry ✔ / ✖ and words.
- **Voice.** Short, friendly, concrete. "Oops, the cards got scrambled." Every number is explained: "Score 3 (1 point for each food sorted right)".
- **Why this look.** Kids read shapes first: big round emoji, big word, two big buttons the colour of the labels. The hard shadows and thick outlines read as stickers.
- **Result.** The ring shows the score as a share of the circle. "You know these well" lists topics where every card was right. "Review these" shows only the misses, each with the one-line reason.

## TravelTaste

- **Palette.** Night blue `#0F2230`, warm paper `#F6F0E4` for cards, sand text `#F3EEE2`, gold `#E9B44C` for accents and outlines, coral `#F2836B` for Love it, slate `#2C4455` for Not for me.
- **Voice.** Calm, adult, no scoring words. "Nothing added. We will look for what you do like."
- **Why this look.** Travel content is aspirational. A postcard with a stamp and serif title frames each place as something to desire, and the dark page lets art panels glow.
- **Result.** The traveller type is the headline (named after the strongest trait). Each trait bar has a plain sentence saying what it means, and a line explains the percentage: "how much of that trait you loved in these eight places. 100% means all of it." The three places show "% match": the average of your scores for what the place is known for. The share card is a 4:5 portrait with the type name and top three traits.

## Haunted theme layer

A third token set (`poc/haunted.css`) that sits on top of either app. It changes **colour, glow and decoration only**, so each app keeps its own type, card shape, motion and layout. No component changed.

- Palette: night purple `#140B22`, ghost white `#F5ECFF`, pumpkin `#FF8A1F`, witch purple `#6B33A3`, slime green `#7CFFB2`.
- Orange glow on cards and buttons (`--sk-glow`, `--sk-shadow-card`). Postcard art is desaturated and purple-shifted through `--sk-art-filter`.
- Decoration through pseudo-elements only (hidden from screen readers): drifting mist, a cobweb in the corner, a 👻 after the title, a slow candle flicker on the current card.
- `prefers-reduced-motion` stops the mist and flicker.
- Switch it with the 🎃 button or `?theme=haunted`. Choice is remembered in `localStorage`.
- Idea for the real build: ship it as a theme config, with optional spooky copy (for example "Spooky snacks") as deck content, not code.

## Contrast (WCAG AA)

Every text pair was computed with the WCAG 2.x relative-luminance formula. Text needs 4.5:1, outlines and focus rings (UI) need 3:1. The focus ring is drawn outside the element with a 3px offset, so it always sits on the page background (a card is only focused by script, never by Tab, in TravelTaste; in FoodSense it sits on the page too). The art gradients in TravelTaste cards carry no text. Bars: the fill is accent colour on a track; the value is always printed as text next to it, so the bar itself is decorative.

**FoodSense**

| Pair | Foreground / background | Ratio | Needs | Result |
|---|---|---|---|---|
| Body text | #2A1F14 on #FFF6E5 | 15.0:1 | 4.5 | pass |
| Secondary text | #5E4B3A on #FFF6E5 | 7.7:1 | 4.5 | pass |
| Card text | #2A1F14 on #FFFFFF | 16.1:1 | 4.5 | pass |
| Button/accent label | #FFFFFF on #C2410C | 5.2:1 | 4.5 | pass |
| “Occasional/Not for me” label | #3B1F00 on #FFC27A | 9.6:1 | 4.5 | pass |
| “Healthy/Love it” label | #0E3A12 on #8EE08A | 8.1:1 | 4.5 | pass |
| Correct badge | #FFFFFF on #1E7A3C | 5.4:1 | 4.5 | pass |
| Incorrect badge | #FFFFFF on #B3361B | 6.1:1 | 4.5 | pass |
| Chip / hint text | #2A1F14 on #FFE3A8 | 12.9:1 | 4.5 | pass |
| Card & button outline on page (UI) | #2A1F14 on #FFF6E5 | 15.0:1 | 3 | pass |
| Focus ring on page (UI) | #1D4ED8 on #FFF6E5 | 6.2:1 | 3 | pass |
| Focus ring on card (UI) | #1D4ED8 on #FFFFFF | 6.7:1 | 3 | pass |

**TravelTaste**

| Pair | Foreground / background | Ratio | Needs | Result |
|---|---|---|---|---|
| Body text | #F3EEE2 on #0F2230 | 14.0:1 | 4.5 | pass |
| Secondary text | #B9C4CC on #0F2230 | 9.2:1 | 4.5 | pass |
| Card text | #1B2A33 on #F6F0E4 | 13.0:1 | 4.5 | pass |
| Button/accent label | #1B1405 on #E9B44C | 9.7:1 | 4.5 | pass |
| “Occasional/Not for me” label | #F3EEE2 on #2C4455 | 8.8:1 | 4.5 | pass |
| “Healthy/Love it” label | #2A0F08 on #F2836B | 7.0:1 | 4.5 | pass |
| Correct badge | #06240F on #7FD6A4 | 9.5:1 | 4.5 | pass |
| Incorrect badge | #2A0F08 on #F2836B | 7.0:1 | 4.5 | pass |
| Chip / hint text | #1B2A33 on #E3D9C3 | 10.5:1 | 4.5 | pass |
| Card & button outline on page (UI) | #E9B44C on #0F2230 | 8.6:1 | 3 | pass |
| Focus ring on page (UI) | #7CC4FF on #0F2230 | 8.7:1 | 3 | pass |

**Haunted**

| Pair | Foreground / background | Ratio | Needs | Result |
|---|---|---|---|---|
| Body text | #F5ECFF on #140B22 | 16.6:1 | 4.5 | pass |
| Secondary text | #C9B8E0 on #140B22 | 10.4:1 | 4.5 | pass |
| Card text | #F5ECFF on #231338 | 15.0:1 | 4.5 | pass |
| Button/accent label | #1A0B00 on #FF8A1F | 8.2:1 | 4.5 | pass |
| “Occasional/Not for me” label | #FFFFFF on #6B33A3 | 8.0:1 | 4.5 | pass |
| “Healthy/Love it” label | #1A0B00 on #FF8A1F | 8.2:1 | 4.5 | pass |
| Correct badge | #06240F on #7CFFB2 | 13.3:1 | 4.5 | pass |
| Incorrect badge | #2B0000 on #FF7B7B | 7.6:1 | 4.5 | pass |
| Chip / hint text | #F5ECFF on #3A2459 | 11.6:1 | 4.5 | pass |
| Card & button outline on page (UI) | #FF8A1F on #140B22 | 8.1:1 | 3 | pass |
| Focus ring on page (UI) | #7CFFB2 on #140B22 | 15.3:1 | 3 | pass |
| Focus ring on card (UI) | #7CFFB2 on #231338 | 13.8:1 | 3 | pass |

## Type scale

Sizes are tokens; each app sets its own.

| Token | FoodSense | TravelTaste | Use |
|---|---|---|---|
| `--sk-text-sm` | 1rem (16px) | 0.8125rem (13px) | Notes, meter labels, key hints |
| `--sk-text-base` | 1.125rem (18px) | 0.9375rem (15px) | Body, card lines |
| `--sk-text-lg` | 1.375rem | 1.125rem | Tags, section titles |
| `--sk-text-xl` | 1.875rem | 1.75rem | App title, card title |
| `--sk-text-2xl` | 2.5rem | 2.5rem | Food name, traveller type, score |

Minimum text is 13px and only for secondary notes on high-contrast pairs. Touch targets are at least 44×44px (buttons are 64px tall).

## Shared token list for `@swiperkit/ui`

All names are CSS custom properties. Components read only these. The Designer owns the values; `*-app/theme.ts` should export the same names. Values below: FoodSense / TravelTaste. Haunted overrides colour, glow and art filter for either app.

| Token | FoodSense | TravelTaste | Haunted |
|---|---|---|---|
| `--sk-color-bg` | `#FFF6E5` | `#0F2230` | `#140B22` |
| `--sk-color-text` | `#2A1F14` | `#F3EEE2` | `#F5ECFF` |
| `--sk-color-muted` | `#5E4B3A` | `#B9C4CC` | `#C9B8E0` |
| `--sk-color-surface` | `#FFFFFF` | `#F6F0E4` | `#231338` |
| `--sk-color-on-surface` | `#2A1F14` | `#1B2A33` | `#F5ECFF` |
| `--sk-color-accent` | `#C2410C` | `#E9B44C` | `#FF8A1F` |
| `--sk-color-on-accent` | `#FFFFFF` | `#1B1405` | `#1A0B00` |
| `--sk-color-left` | `#FFC27A` | `#2C4455` | `#6B33A3` |
| `--sk-color-on-left` | `#3B1F00` | `#F3EEE2` | `#FFFFFF` |
| `--sk-color-right` | `#8EE08A` | `#F2836B` | `#FF8A1F` |
| `--sk-color-on-right` | `#0E3A12` | `#2A0F08` | `#1A0B00` |
| `--sk-color-good` / `-on-good` | `#1E7A3C` / `#FFFFFF` | `#7FD6A4` / `#06240F` | `#7CFFB2` / `#06240F` |
| `--sk-color-bad` / `-on-bad` | `#B3361B` / `#FFFFFF` | `#F2836B` / `#2A0F08` | `#FF7B7B` / `#2B0000` |
| `--sk-color-chip` / `-on-chip` | `#FFE3A8` / `#2A1F14` | `#E3D9C3` / `#1B2A33` | `#3A2459` / `#F5ECFF` |
| `--sk-color-border` | `#2A1F14` | `#E9B44C` | `#FF8A1F` |
| `--sk-color-focus` | `#1D4ED8` | `#7CC4FF` | `#7CFFB2` |
| `--sk-color-track` | `#F0DCC0` | `#27465A` | `#3A2459` |
| `--sk-font-body` | rounded sans stack | clean sans stack | (app) |
| `--sk-font-display` | rounded sans stack | serif stack | (app) |
| `--sk-weight-display` | 800 | 500 | (app) |
| `--sk-letter-display` | 0 | -0.01em | (app) |
| `--sk-leading` | 1.5 | 1.55 | (app) |
| `--sk-text-sm` / `-base` / `-lg` / `-xl` / `-2xl` | 1 / 1.125 / 1.375 / 1.875 / 2.5 rem | 0.8125 / 0.9375 / 1.125 / 1.75 / 2.5 rem | (app) |
| `--sk-space-unit` | 5px | 4px | (app) |
| `--sk-radius-card` | 32px | 4px | (app) |
| `--sk-radius-button` | 999px | 2px | (app) |
| `--sk-border-width` | 4px | 1px | (app) |
| `--sk-shadow-card` | `6px 6px 0 border` | `0 24px 48px -12px #0008` | glow + border ring |
| `--sk-shadow-button` | `0 4px 0 border` | none | orange glow |
| `--sk-app-width` | 480px | 720px | (app) |
| `--sk-motion-fly` / `-ease-fly` | 480ms / spring overshoot | 520ms / smooth ease-out | (app) |
| `--sk-motion-return` / `-ease-return` | 420ms / stronger spring | 360ms / smooth | (app) |
| `--sk-motion-feedback` | 320ms | 400ms | (app) |
| `--sk-tilt-max` | 18deg | 6deg | (app) |
| `--sk-glow` | none | none | `0 0 22px #FF8A1F73` |
| `--sk-art-filter` | none | none | desaturate, darken, hue shift |
| `--sk-decor-opacity` | 0 | 0 | 1 |

Notes for the UI mate:

- Every `-on-` token is the text colour for the token without the suffix. Never mix across pairs.
- Card layout is **not** a token: the card body is a slot the app fills (`.fs-card`, `.tt-card` in the PoC). Result layout is the same: a slot. The PoC puts those rules in each app's theme file; in the real build they belong to the app's card and result templates, with tokens inside.
- Per-card art colours in TravelTaste (`--art-a`, `--art-b`) are content, set from the deck data, not theme.
