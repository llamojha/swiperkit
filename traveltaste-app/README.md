# TravelTaste

Application 2 built on SwiperKit. All behaviour comes from `swiper.config.ts` and `deck.config.ts`; this folder holds no swipe, scoring or ordering logic.

## Who it is for

Anyone planning a trip who is not sure what kind of traveller they are, and wants a quick, playful way to find out.

## What it does

The player swipes trip moments left or right. Each swipe moves a weighted travel profile, and the game ends with that profile and destinations that fit it.

Mode: preference. There is no correct answer; each card carries trait weights set by the Curator, and the sign of the swipe decides the direction.

The deck is 24 real places and experiences from Wikidata, 4 for each lead trait, plus a 16-item destination catalog from Wikivoyage that the result page recommends from. Card text and trait weights are written in `data/records.json` and `data/destinations.json`.

## Run

From a clean clone, at the repository root (Node 26 or newer, pnpm 11):

```sh
pnpm install
pnpm --filter traveltaste-app dev
```

Open the address that `next dev` prints. Run this app's tests with `pnpm --filter traveltaste-app test` and the whole repository check with `pnpm check`.

## Rebuild the deck

`deck.json` and `deck.report.json` are built from the deck input named in `deck.config.ts` and are committed. After changing `deck.config.ts`, `swiper.config.ts` or the data:

```sh
pnpm --filter traveltaste-app data:prepare
pnpm --filter traveltaste-app deck:build
pnpm --filter traveltaste-app deck:check
```

`deck:build` rewrites the two files and `deck:check` rebuilds in memory and fails if the committed files differ, so run `deck:check` before you commit. Read `deck.report.json` for dropped records and warnings; the committed report has none.

## Deploy

Live at [swiperkit-llamojhas-projects.vercel.app/traveltaste/](https://swiperkit-llamojhas-projects.vercel.app/traveltaste/). No login.

The app is a static export: `pnpm --filter traveltaste-app build` writes `traveltaste-app/out/`. It is served under `/traveltaste/` on the shared site: from the repo root, `pnpm build:site` builds every app with its base path (`SWIPERKIT_BASE_PATH`) and writes `dist/site/`, which the single Vercel project `swiperkit` deploys. Pushing a phase branch gives a preview; merging into `main` deploys production. A build never fetches data.

## Data

Places and traits come from [Wikidata](https://www.wikidata.org) (CC0) and, for travel context, Wikivoyage (CC BY-SA). The Curator's subset is in `data/`, and the full credit and the changes made are in `ATTRIBUTION.md`.
