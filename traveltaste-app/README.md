# TravelTaste

Application 2 built on SwiperKit. All behaviour comes from `swiper.config.ts` and `deck.config.ts`; this folder holds no swipe, scoring or ordering logic.

## Who it is for

Anyone planning a trip who is not sure what kind of traveller they are, and wants a quick, playful way to find out.

## What it does

The player swipes trip moments left or right. Each swipe moves a weighted travel profile, and the game ends with that profile and destinations that fit it.

Mode: preference. There is no correct answer; each card carries trait weights set by the Curator, and the sign of the swipe decides the direction.

Until the Curator's deck is built (task group 3), the app runs on the template's placeholder cards from `data/raw/sample.json`.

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

Read `deck.report.json` for dropped records and warnings.

## Deploy

The app is a static export: `pnpm --filter traveltaste-app build` writes `traveltaste-app/out/`. Create one Vercel project with Root Directory `traveltaste-app/`. A build never fetches data.

## Data

Places and traits come from [Wikidata](https://www.wikidata.org) (CC0) and, for travel context, Wikivoyage (CC BY-SA). The Curator's subset is in `data/`, and the full credit and the changes made are in `ATTRIBUTION.md`.
