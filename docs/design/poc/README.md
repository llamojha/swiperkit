# SwiperKit design PoC

**This is a design prototype, not production code.** It exists to prove that one swipe foundation can look and feel like two products plus a Halloween theme, before the engine exists. The look is slick and minimal: flat, one card in the centre, a stat row on top, original inline SVG art, no emojis. It is plain HTML, CSS and vanilla JS: no build, no dependencies, no network, no web fonts.

## Open it

Open `docs/design/poc/index.html` in a browser (double-click works). Pick FoodSense or TravelTaste. Use the Haunted switch for the Haunted theme. The index also links to the loading, error, empty and resume screens. Add `?theme=haunted` to any page to start Haunted.

## Files

| File | Role |
|---|---|
| `swipe.js` | The one shared skeleton: drag with tilt from the bottom edge, choice label pinned to the card's inner edge (clamped into the viewport), buttons, arrow keys, card flip, live announcements, progress, resume, state screens, theme switch. Knows nothing about food or travel. |
| `foodsense.js`, `traveltaste.js` | Each app: its cards, scoring, default copy (`texts`), stat row and result markup. TravelTaste also supplies the drag preview (`preview`, `previewLine`) and gauge updates with swipe deltas (`updateStats`). |
| `art-foodsense.js`, `art-traveltaste.js` | The app art: flat SVG illustrations, stat icons and the wordmark mark. |
| `haunted-copy.js` | Haunted copy map: a plain config object of a few wording swaps per app. Action labels are never in it. |
| `tokens.css` | The shared token names with neutral defaults. |
| `skeleton.css` | Shared structure and illustration colour roles. Reads tokens only. |
| `theme-foodsense.css`, `theme-traveltaste.css` | Per-app token values, the colours of each illustration, plus that app's card and result layout. |
| `haunted.css` | Haunted layer: a palette swap plus the ghost motif. Works on either app. |
| `screenshots/` | Viewport shots (phone 390x844 at 2x, desktop 1440x900); see its README. |

Progress is saved in `localStorage` on this device; "Start over" or "Play again" clears it.
