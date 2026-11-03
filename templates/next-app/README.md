# Starter app

This folder is the SwiperKit app template. Copy it with `node templates/next-app/create-app.mjs <name>`; the copy is `<name>-app/`. Do not deploy the template itself.

An app's README must have every placeholder line below replaced before it ships.

## Who it is for

TODO: the audience, in one sentence.

## What it does

TODO: what one swipe decides and what the player learns, in two sentences.

## Run

```sh
pnpm install
pnpm --filter <name>-app dev
```

Run the checks with `pnpm --filter <name>-app test` and the repository check with `pnpm check`.

## Rebuild the deck

`deck.json` and `deck.report.json` are built from `data/records.json` and committed. After changing `deck.config.ts`, `swiper.config.ts` or the data:

```sh
pnpm --filter <name>-app data:prepare
pnpm --filter <name>-app deck:build
pnpm --filter <name>-app deck:check
```

Read `deck.report.json` for dropped records and warnings.

## Deploy

The app is a static export (`next build` writes `out/`). Create one Vercel project with Root Directory `<name>-app/`. A build never fetches data.

## Data

TODO: the dataset, its licence and where the raw file lives. Full credit is in `ATTRIBUTION.md`.
