# Which Bin?

This folder is the SwiperKit app "Which Bin?", generated from `briefs/recycle/BRIEF.md` with the `swiperkit-app-generator` skill. It is a sorting game built on the shared SwiperKit packages; this folder holds only configuration, data, theme and wording.

## Who it is for

Kids about 8 and up and the families who sort the household waste with them, in English. No prior knowledge of recycling rules is needed.

## What it does

One swipe decides which bin an everyday object goes in: Recycling, Garbage or Compost. After each answer the player reads the City's own rule for that item. The game is in `classification` mode; the answers come from the City's published bin for each item.

## Run

```sh
pnpm install
pnpm --filter recycle-app dev
```

Run the checks with `pnpm --filter recycle-app test` and the repository check with `pnpm check`.

## Rebuild the deck

`deck.json` and `deck.report.json` are built from `data/records.json` and committed. After changing `deck.config.ts`, `swiper.config.ts` or the data:

```sh
pnpm --filter recycle-app data:prepare
pnpm --filter recycle-app deck:build
pnpm --filter recycle-app deck:check
```

Read `deck.report.json` for filtered records and warnings.

## Deploy

The app is a static export (`next build` writes `out/`). Create one Vercel project with Root Directory `recycle-app/`. A build never fetches data.

## Data

City of Toronto, Waste Wizard, under the Open Government Licence – Toronto. The raw sample is `data/raw/sample.json`. Full credit is in `ATTRIBUTION.md`.
