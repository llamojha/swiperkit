# Launch Week

Launch Week is a SwiperKit app in `meters` mode: the player runs one launch week as a project lead and keeps Budget, Trust and Time above zero.

## Who it is for

Adults who lead or join small teams, and students of project management, in English. No prior knowledge is needed.

## What it does

One swipe accepts or denies a request that lands on the project lead's desk, and each answer moves the three bars. In about three minutes the player sees that every decision moves something else, and reads the lessons behind the choices that shaped the outcome.

## Run

```sh
pnpm install
pnpm --filter launch-week-app dev
```

Run the checks with `pnpm --filter launch-week-app test` and the repository check with `pnpm check`.

## Rebuild the deck

`deck.json` and `deck.report.json` are built from `data/raw/sample.csv` and committed. After changing `deck.config.ts`, `swiper.config.ts` or the data:

```sh
pnpm --filter launch-week-app deck:build
pnpm --filter launch-week-app deck:check
```

Read `deck.report.json` for dropped records and warnings.

## Deploy

The app is a static export: `pnpm --filter launch-week-app build` writes `launch-week-app/out/`. It is served under its own path (`/launch-week/`) on the shared site: from the repo root, `pnpm build:site` builds every app with its base path (`SWIPERKIT_BASE_PATH`) and writes `dist/site/`, which the single Vercel project `swiperkit` deploys. A new app is added to the app list in `scripts/build-site.mjs`, with a card on the landing page in `site/index.html`. Pushing a phase branch gives a preview; merging into `main` deploys production. A build never fetches data.

## Data

Launch Week requests, original work for SwiperKit, CC0 1.0. The raw file is `data/raw/sample.csv`. Full credit is in `ATTRIBUTION.md`.
