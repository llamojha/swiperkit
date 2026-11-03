---
inclusion: fileMatch
fileMatchPattern: ["packages/ui/**", "*-app/**", "**/*.css", "**/*.tsx"]
---

# Design and UX rules

Design and Presentation are 40% of the judged score. A finished, polished product beats more features.

## Visual language: slick and minimal

The reference is the card-swiping kingdom game *Reigns*: one card in the centre, a few stat icons along the top, flat art, a small palette and a lot of calm space. Use it for the **feel only**. Never copy its art, icons, fonts, names or layout pixel for pixel.

- **No emojis anywhere** in UI, cards, copy, docs screenshots or the demo. All imagery is original inline SVG or CSS shapes: flat, geometric, 2–3 colours per illustration.
- **Flat surfaces:** no gradients, textures, patterns or glows. At most one soft shadow, under the card.
- **Small palette:** one background, one card colour, one ink colour and one accent per theme, plus the semantic colours for right and wrong.
- **One typeface family per app**, using size, weight, letter-spacing and small caps for hierarchy. Prefer few words on screen.
- **Layout grammar shared by every app:** stat row on top, prompt above the card, the card, choice labels that appear on the card as it tilts, then quiet text buttons underneath for button and keyboard users.
- **Motion is the delight:** the card pivots from its bottom edge, the next card flips in, and stat icons fill or drain with a short pulse. All of it is off under reduced motion.
- **Apps differ by palette, illustration subject and result layout.** They share the grammar above, and that shared grammar is the skeleton.
- **The Haunted theme** follows the same rules: a palette swap plus one quiet motif. No mist, cobwebs or flicker.

## Theming

- All visual values (color, type, spacing, radius, shadow, motion) are **theme tokens** from the app's theme config, exposed as CSS custom properties. No hard-coded colors or sizes in `@swiperkit/ui` components.
- FoodSense and TravelTaste must look like different products: different palette, typography, card shape, motion style and result layout, not just different colors.
- The Halloween theme is a theme config like any other. It must not need component changes.
- Set every background together with its foreground color, and verify the pair meets WCAG AA contrast (4.5:1 for text, 3:1 for large text and UI elements) in every theme.

## Interaction

- The first screen shows what to do within seconds: one short instruction and visible action labels on both sides of the card.
- Drag gives immediate feedback: the card tilts and the action label for that direction appears.
- Every action has a visible button and a keyboard key (default: Left/Right arrows; Up/Down when declared). The keys are shown in the UI.
- Under `prefers-reduced-motion`, swipe animations become instant or a fade.
- Animations never wait on network or storage.

## Accessibility

- Semantic HTML. Buttons are `<button>` with accessible names taken from the action label.
- A visible focus ring on every control.
- Announce each result (correct/incorrect, trait change) through an `aria-live="polite"` region.
- Images have alt text from the card data. Decorative ones use `alt=""`.

## States

Each screen has designed loading, empty, error and completed states. No blank screens and no raw error text.

## Language

- User-facing labels use plain, everyday words ("Not for me", "Love it", "Healthy", "Occasional"). Never engine terms like "action id", "mode", "schema" or "strategy".
- Explain every score or metric where it appears: what it is and how to read it. No bare acronyms or numbers.
- **Never an icon alone.** Every stat icon carries a visible text label and its current value, always on screen, not only on hover or focus. Anything that previews an effect (which stats a card will move) names the stat and shows the direction (up or down) in words or a clear arrow, not just a dot.

## Layout

Mobile-first. Work from 320px phones up to desktop. Touch targets at least 44×44px.
