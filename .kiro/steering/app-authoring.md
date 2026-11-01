---
inclusion: fileMatch
fileMatchPattern: ["*-app/**"]
---

# Building an app on SwiperKit

This is the contract for FoodSense, TravelTaste and any generated app. If you can't build an app this way, the core is missing a **generic** capability: add that to the core, never an app branch.

## Folder layout

```text
<name>-app/
  app.swiper.yaml      App definition: metadata, mode, actions, feedback, scoring, result strategy, theme ref
  decks/*.json         Card content, validated by @swiperkit/schema
  theme.ts             Theme tokens (colors, type, spacing, motion, card style)
  results/             Optional presentation component for the result screen
  ATTRIBUTION.md       Data sources, licenses, changes made
  README.md            Who it's for, what it does, how to run and deploy it
  package.json         Depends only on @swiperkit/* plus Vite/React
  src/main.tsx         Thin bootstrap: load definition, pass to @swiperkit/ui
```

## Rules

- Behaviour lives in `app.swiper.yaml` and the decks. `src/` stays a thin bootstrap. If app TypeScript grows past bootstrap and presentation code, move the behaviour into configuration or a generic core extension point.
- Import only public exports from `@swiperkit/*`, never `@swiperkit/core/src/...`.
- Every action declares a user-facing label, a direction, and a keyboard key if it isn't the default.
- Classification cards declare their expected action and an explanation. Preference cards declare trait weights inside the app's declared trait range.
- Keep decks between 20 and 30 cards. Quality over quantity.
- Any fact taken from a dataset keeps its source id in card metadata.

## Generating a new app (third app / SwiperKit Studio)

Given a short brief ("help children identify recyclable household objects"):
1. Choose the mode: classification if answers are objective, preference if subjective.
2. Write `app.swiper.yaml`, a 20–30 card deck, a theme and an `ATTRIBUTION.md`.
3. Validate with the schema and fix the content until it passes.
4. Add the Playwright smoke test from `testing.md`.
5. Confirm `git diff --stat packages/` is empty. A generated app must not change the core.
