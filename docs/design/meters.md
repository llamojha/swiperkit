# Meters mode: stat row, end screen, small screens

Status: Designer note for task 2.4 of the `meters-mode` spec. Written with the UI code, not yet reviewed on screenshots (the viewport run is task 6.2 on the proof app). It follows the grammar in [`README.md`](README.md): stat row on top, prompt, card, quiet buttons. A meters app changes the stats and the end screen only.

## Stat row: bars

- One column per bar, in declaration order. Each column is the same three things as a trait: a small vertical gauge, the value as a whole number, and the label. Icon, value and label are always visible. The screen-reader sentence reads "Budget: 62 of 100. The run ends if it reaches 0."
- The gauge is flat: a track (`--sk-color-gauge`) and a fill (`--sk-color-accent`) that grows from the bottom. An app may replace the gauge with its own icon through the `statIcon` slot, keyed by the bar's `icon` string.
- **Loss tick.** A bar that can end the run carries a short 2px line past the end of the gauge that ends it: below the gauge for a minimum, above it for a maximum, both for `both`. The tick is a shape, so colour is not the only signal, and the sentence says the same in words. It is drawn in `--sk-color-bad` on the page background, which the existing pair `bad` on `bg` already holds at 4.5:1 in every theme. No new colour token was needed, so no app theme changes. The pair is listed again as a `ui` pair in `required-pairs.json` so the tick is covered by name.
- **Change.** After an answer each bar that moved shows its applied change above the gauge ("+10", "−5"): the amount after clamping, not the card's amount. Colour follows the run: a change toward the ending side is `bad`, away from it `good`, and a bar that cannot end the run (or ends at `both`) is muted. The sign is always in the text.
- **Change slot.** The number has its own slot above the icon: the column reserves 5 units (20 px) of top padding, the number is 4 units tall and sits 1 unit down, and its rise on fade is 1 unit, so it never leaves the slot. The slot is the same at 390x844 and 320x568 (the short-screen rule that shrinks the padding for trait stats does not apply to bars) and inside the 7+ strip, where the strip would otherwise clip the number. The card gives up the 16 px; it keeps its floor size. Checked by `launch-week-app/e2e/meters-deltas.spec.ts` with bounding boxes for 1, 3, 6, 7 and 24 bars, both sizes, neutral and Haunted.
- **Motion.** The fill grows over `--sk-motion-pulse` and the icon pulses once when the value changes. Under reduced motion neither happens: the fill jumps, the pulse is off, and the change value stays for its full hold time without fading.
- No preview. Meters never show which bars a swipe will move before the answer.

## 320 px and up

At 320 px the row has 288 px of content (16 px page padding on each side).

| Bars | Behaviour | Width per bar at 320 px |
|---|---|---|
| 1 to 6 | One even row. The gap shrinks to `--sk-space-1` so six bars get about 44 px. A label that does not fit is cut with an ellipsis on one line; the full label stays in a `title` and in the sentence. The usual wrap into rows of three below 360 px is switched off for bars so the row keeps its height and the card keeps its place. | about 44 px with six |
| 7 to 24 | A horizontal strip with a fixed height. Each column is 1.5 times `--sk-touch-target` (66 px) wide, the strip scrolls sideways with snap on the start edge, and a bar scrolls into view when it takes keyboard focus. | 66 px |

The row never changes height, so the card, the choice buttons and the key hints stay on screen at 320x568. A strip shows about four bars at once at 320 px; the remaining bars are reached by scrolling or by Tab.

## End screen

Order from top: the results heading (it takes focus), the bars section, then the lessons section (task 3.5, a slot is reserved), then Play again and the exit link.

- **Bars section.** A heading that says why the run ended: "You reached the last card." or "The run ended early. Budget reached its lowest point." An app may set `results.meters.end.<bar>.<min or max>` to word a specific ending. Below it one row per bar: label, final value, a flat horizontal track with a mark where the bar started, and the range in words ("started at 50, range 0 to 100"). The bar that ended the run is named in the heading.
- Rows are a list, one line of text each at 320 px; the label wraps instead of being cut, because the end screen scrolls.
- The section uses the result tokens already used by the traits list. No new colour or size is introduced.

## Tokens

No new token. The loss tick reuses `--sk-color-bad`; the strip column width is derived from `--sk-touch-target`. `check:tokens` passes with the extra pair in base, Haunted and all three app themes.
