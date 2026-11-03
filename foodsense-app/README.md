# FoodSense

Application 1 built on SwiperKit. All behaviour comes from `swiper.config.ts` and `deck.config.ts`; this folder holds no swipe, scoring or ordering logic.

## Who it is for

Children and their families who want to learn, in a few minutes and without reading labels, which foods are for every day and which are for sometimes.

## What it does

The player swipes each food card to Everyday food or Sometimes food and sees at once whether that was right, with a one-line reason. The game ends with a score, a streak and a list of foods to review.

Mode: classification. The right answer for each card is derived at build time from rules over the product's nutrition fields, never typed in by hand.

The deck is 20 real foods from Open Food Facts: 10 `sometimes` and 10 `everyday`, across 10 topics. Titles, one-line facts and explanations are written in `data/overlay.json`; the right answer comes from the rules in `swiper.config.ts`.

## Run

From a clean clone, at the repository root (Node 26 or newer, pnpm 11):

```sh
pnpm install
pnpm --filter foodsense-app dev
```

Open the address that `next dev` prints. Run this app's tests with `pnpm --filter foodsense-app test` and the whole repository check with `pnpm check`.

## Rebuild the deck

`deck.json` and `deck.report.json` are built from the deck input named in `deck.config.ts` and are committed. After changing `deck.config.ts`, `swiper.config.ts` or the data:

```sh
pnpm --filter foodsense-app data:prepare
pnpm --filter foodsense-app deck:build
pnpm --filter foodsense-app deck:check
```

`deck:build` rewrites the two files and `deck:check` rebuilds in memory and fails if the committed files differ, so run `deck:check` before you commit. Read `deck.report.json` for dropped records and warnings; the committed report has none.

## Deploy

Live at [swiperkit-llamojhas-projects.vercel.app/foodsense/](https://swiperkit-llamojhas-projects.vercel.app/foodsense/). No login.

The app is a static export: `pnpm --filter foodsense-app build` writes `foodsense-app/out/`. It is served under `/foodsense/` on the shared site: from the repo root, `pnpm build:site` builds every app with its base path (`SWIPERKIT_BASE_PATH`) and writes `dist/site/`, which the single Vercel project `swiperkit` deploys. Pushing a phase branch gives a preview; merging into `main` deploys production. A build never fetches data.

## Data

Product data comes from [Open Food Facts](https://world.openfoodfacts.org) (ODbL 1.0, contents under the Database Contents Licence). The Curator's subset is in `data/`, and the full credit and the changes made are in `ATTRIBUTION.md`.
