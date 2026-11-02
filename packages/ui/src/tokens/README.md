# @swiperkit/ui design tokens

Source of truth for every visual value in SwiperKit. Components in `packages/ui` read these custom properties and nothing else. Apps override them and nothing else.

## The rule

- **Components read tokens only.** No hard-coded colour, size, duration or shadow in a component. A component that needs a new value asks the Designer for a new token in `base.css`.
- **Apps override tokens only.** An app's `theme.css` (and its Haunted values) contains custom properties inside `[data-app="..."]` and variant scopes. No component selectors, no rules.
- **Every background has a foreground.** Page `bg` with `text` and `muted`; card `surface` with `on-surface` and `surface-muted`; `accent` with `on-accent`. Never mix across pairs.
- Colour is never the only signal. `good` and `bad` always come with words or an icon shape.

## Files

| File | Purpose |
|---|---|
| `base.css` | The contract: every token with a neutral default, plus the reduced-motion override. Load first. |
| `haunted.css` | Variant layer. Palette swap and motif hooks for any app. Load last. Active under `data-theme-variant="haunted"` on the app root or an ancestor. |
| `required-pairs.json` | Colour pairs that must meet WCAG AA (text 4.5:1, UI 3:1). |
| `check-tokens.mjs` | Contract check (see below). |

App themes live next to the app: `<app>/theme.css`. Load order: `base.css`, the app theme, `haunted.css`.

## Scene palettes

Illustrations read `--sk-art-bg` and `--sk-art-1` to `--sk-art-3`. An app with several illustration subjects may also define `--sk-scene-<key>-bg|1|2|3` (the only tokens allowed outside `base.css`). A picture reads `var(--sk-scene-<key>-1, var(--sk-art-1))`, so a scene with no value falls back to the shared roles. The app's Haunted block points each scene back at `--sk-art-*`.

## Reduced motion

Under `prefers-reduced-motion: reduce`, `base.css` sets every duration to `0ms` and `--sk-tilt-max` to `0deg`, with doubled selectors so it wins over any app theme. The swipe code must treat a `0ms` duration as "finish now" and must not wait for `transitionend`. `--sk-motion-delta-hold` is not zeroed: a change value such as "+12" still shows for its full time, without fading.

## Layout

Checked at 320px and 390px phones (`--sk-viewport-min`, `--sk-viewport-ref`). Media queries cannot read variables, so the two breakpoints are mirrored by hand: `max-width: 359px` for the compact layout and `min-width: 720px` for the roomy one. Every pressable control is at least `--sk-touch-target` (44px) in both directions.

## Variant layer

`haunted.css` sets the palette (all `--sk-color-*`), the card shadow, default illustration roles and four motif hook tokens (`--sk-motif-*-display`). A component shows the app mark with `display: var(--sk-motif-back-mark-display)` and the variant motif with `display: var(--sk-motif-back-ghost-display)`. The layer needs no component change.

## Token table

Defaults are the neutral values in `base.css`.

| Name | Role | Default |
|---|---|---|
| `--sk-color-bg` | Page background. Pair: text, muted. | `#fbfaf7` |
| `--sk-color-text` | Text on the page. Pair of bg. | `#1c1c1c` |
| `--sk-color-muted` | Secondary text on the page. | `#555555` |
| `--sk-color-surface` | Card background. Pair: on-surface, surface-muted. | `#ffffff` |
| `--sk-color-on-surface` | Text on the card. Pair of surface. | `#1c1c1c` |
| `--sk-color-surface-muted` | Secondary text on the card. | `#5a5a5a` |
| `--sk-color-accent` | Accent fill and accent icons. Pair: on-accent. | `#1f4fd1` |
| `--sk-color-on-accent` | Label on an accent fill. Pair of accent. | `#ffffff` |
| `--sk-color-good` | Right-answer text and icon, on page and card. Always with words or an icon shape. | `#1b6e3a` |
| `--sk-color-bad` | Wrong-answer text and icon, on page and card. Always with words or an icon shape. | `#a8321b` |
| `--sk-color-track` | Decorative: progress line, hairlines. No ratio required. | `#e4e1da` |
| `--sk-color-gauge` | Empty part of a gauge. UI, 3:1 on bg. | `#8a8a82` |
| `--sk-color-wash` | Flat tint behind an illustration. Decorative. | `#f1eee8` |
| `--sk-color-focus` | Focus ring. UI, 3:1 on bg and surface. | `#1d4ed8` |
| `--sk-art-bg` | Scene background of an illustration. | `var(--sk-color-wash)` |
| `--sk-art-1` | Illustration shape colour 1. | `#4a6fa5` |
| `--sk-art-2` | Illustration shape colour 2. | `#8fb0d9` |
| `--sk-art-3` | Illustration shape colour 3 (the bright detail). | `#e0a458` |
| `--sk-font` | The one font stack of the app. | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` |
| `--sk-leading` | Body line height. | `1.45` |
| `--sk-weight-title` | Weight of titles, prompt and button labels. | `700` |
| `--sk-caps` | Letter-spacing of small-caps labels. | `0.12em` |
| `--sk-label-size` | Size of stat labels. | `var(--sk-text-xs)` |
| `--sk-label-track` | Letter-spacing of stat labels. | `0.04em` |
| `--sk-text-xs` | Type scale step. | `0.75rem` |
| `--sk-text-sm` | Type scale step. | `0.875rem` |
| `--sk-text-base` | Type scale step. | `1rem` |
| `--sk-text-lg` | Type scale step. | `1.25rem` |
| `--sk-text-xl` | Type scale step. | `1.75rem` |
| `--sk-text-2xl` | Type scale step. | `2.5rem` |
| `--sk-text-3xl` | Type scale step. | `4rem` |
| `--sk-space-unit` | Base spacing unit. | `4px` |
| `--sk-space-1` | Spacing scale step. | `calc(var(--sk-space-unit) * 1)` |
| `--sk-space-2` | Spacing scale step. | `calc(var(--sk-space-unit) * 2)` |
| `--sk-space-3` | Spacing scale step. | `calc(var(--sk-space-unit) * 3)` |
| `--sk-space-4` | Spacing scale step. | `calc(var(--sk-space-unit) * 4)` |
| `--sk-space-6` | Spacing scale step. | `calc(var(--sk-space-unit) * 6)` |
| `--sk-space-8` | Spacing scale step. | `calc(var(--sk-space-unit) * 8)` |
| `--sk-radius-card` | Card corner radius. | `16px` |
| `--sk-radius-control` | Popovers and small panels. | `12px` |
| `--sk-radius-key` | Key caps. | `4px` |
| `--sk-radius-pill` | Pills and buttons. | `999px` |
| `--sk-shadow-card` | The one shadow, under the card. | `0 18px 28px -18px rgb(0 0 0 / 0.35)` |
| `--sk-hairline` | Line width. | `1px` |
| `--sk-focus-width` | Focus ring width. | `2px` |
| `--sk-focus-offset` | Gap between control and focus ring. | `3px` |
| `--sk-opacity-dim` | Opacity of de-emphasised items. | `0.45` |
| `--sk-viewport-min` | Smallest phone the layout must fit (320px). | `320px` |
| `--sk-viewport-ref` | Reference phone (390px). | `390px` |
| `--sk-breakpoint-narrow` | Compact layout below this width. Mirror in @media (max-width: 359px). | `360px` |
| `--sk-breakpoint-wide` | Roomy layout from this width. Mirror in @media (min-width: 720px). | `720px` |
| `--sk-app-width` | Max width of the app column. | `520px` |
| `--sk-app-pad-x` | Horizontal page padding. | `16px` |
| `--sk-card-ratio` | Card height divided by width. | `1.25` |
| `--sk-card-max` | Card width cap. | `340px` |
| `--sk-stats-gap` | Gap between stats in the stat row. | `20px` |
| `--sk-touch-target` | Minimum width and height of anything pressable. | `44px` |
| `--sk-motion-fly` | Card leaves after a swipe. | `360ms` |
| `--sk-motion-ease-fly` | Easing of the fly-off. | `ease-in` |
| `--sk-motion-return` | Card springs back. | `280ms` |
| `--sk-motion-ease-return` | Easing of the spring-back. | `ease-out` |
| `--sk-motion-flip` | Next card flips in. | `420ms` |
| `--sk-motion-pulse` | Stat icon pulse. | `420ms` |
| `--sk-motion-feedback` | Gauge fill and feedback rise. | `240ms` |
| `--sk-motion-fade` | Quick fades. | `160ms` |
| `--sk-motion-fast` | Hover and preview opacity. | `140ms` |
| `--sk-motion-delta-hold` | How long a change value like "+12" stays. Not zeroed by reduced motion. | `1700ms` |
| `--sk-tilt-max` | Card tilt at full drag. | `10deg` |
| `--sk-z-base` | Page content. | `0` |
| `--sk-z-card` | Card. | `1` |
| `--sk-z-card-leaving` | Card flying away. | `2` |
| `--sk-z-label` | Choice label on the card. | `2` |
| `--sk-z-popover` | Explanation popover. | `5` |
| `--sk-z-overlay` | Full-screen overlay. | `10` |
| `--sk-motif-back-mark-display` | Display of the app mark on the card back. | `block` |
| `--sk-motif-back-ghost-display` | Display of the variant motif on the card back. | `none` |
| `--sk-motif-state-icon-display` | Display of the state-screen icon. | `block` |
| `--sk-motif-state-ghost-display` | Display of the variant motif on state screens. | `none` |

## Check

```
node packages/ui/src/tokens/check-tokens.mjs            # summary
node packages/ui/src/tokens/check-tokens.mjs --verbose  # every pair
```

It fails (exit 1) when:

- an app theme or `haunted.css` sets a property not declared in `base.css` (scene palettes excepted), sets anything but a `--sk-` custom property, or uses a component selector;
- an app theme or `haunted.css` leaves a `--sk-color-*` token unset;
- any pair in `required-pairs.json` is under AA in the base defaults, in each `*-app/theme.css`, or in each app theme with the Haunted layer applied.

Colours must be opaque hex values so ratios can be computed.
