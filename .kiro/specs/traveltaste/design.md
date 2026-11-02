# Design: traveltaste

TravelTaste is a preference configuration of SwiperKit: six traits, prior 1, Love it adds `+1 × w`, Not for me adds `−0.5 × w`, the trait-profile and recommend result strategies. Its own folder holds the data, the editorial weights, two config files, a theme, a scene kit and five slots. Package needs are listed in "Requirements on other specs".

## Overview

```text
data/sources.json ──► data/fetch.mjs ──► data/raw/wikidata.json          (network, manual, committed)
                                               │
data/traits-by-class.json ─┐                   │
data/overlay.json ─────────┴──► data/prepare.mjs
                                   │
                    data/records.json (cards)  data/destinations.json (catalog)
                                   │   pnpm deck:build (offline)
deck.config.ts + swiper.config.ts ─┤   map, select (balance by lead trait), catalog
                                   ▼
                        deck.json (cards + catalog) + deck.report.json
                                   │   next build (output: "export")
app/Game.tsx ("use client") ─► <SwipeSession …> ─► out/ ─► scripts/build-site.mjs ─► dist/site/traveltaste/ ─► Vercel (project swiperkit)
```

## Files

| Path | Owner | Contents |
|---|---|---|
| `package.json`, `next.config.ts`, `tsconfig.json` | App Builder | as FoodSense (including `basePath` from optional `SWIPERKIT_BASE_PATH`, `/traveltaste` in the site build), name `traveltaste-app` |
| `deck.config.ts` | Curator | map, select, catalog |
| `swiper.config.ts` | App Builder | preference config, archetypes, copy |
| `registry.ts` | App Builder | empty registry |
| `data/sources.json` | Curator | `{ "cards": ["Q…", …], "destinations": ["Q…", …] }` |
| `data/fetch.mjs`, `data/raw/wikidata.json`, `data/raw/SOURCE.md` | Curator | Req 2 |
| `data/traits-by-class.json` | Curator | `{ "<P31 QID>": { "label": "museum", "weights": { "culture": 3 } } }` |
| `data/overlay.json` | Curator | `{ "cards": { "<QID>": { title, short, kind, line, art, weights?, reason?, country? } }, "destinations": { "<QID>": { why, weights?, reason? } } }` |
| `data/prepare.mjs`, `data/records.json`, `data/destinations.json` | Curator | Req 3.4 |
| `deck.json`, `deck.report.json` | Curator | generated, committed |
| `theme.css` | Designer | `--sk-*` custom properties only: tokens, scene colour roles, Haunted block (enforced by `check:tokens` and `app.test.ts`) |
| `art/kit.tsx`, `art/scenes.ts`, `art/icons.tsx` | Designer | scene kit primitives, scenes, trait silhouettes, mark, ghost, state icons (exports under "Slots") |
| `slots/CardFace.tsx`, `CardBack.tsx`, `StatIcon.tsx`, `StateIcon.tsx`, `Results.tsx`, `SharePoster.tsx` | App Builder | slots |
| `app/layout.tsx`, `app/page.tsx`, `app/Game.tsx` | App Builder | thin shell |
| `traveltaste.test.ts` | App Builder | Req 17 |
| `ATTRIBUTION.md`, `README.md` | Curator / App Builder | Req 14, 15.5 |
| `traveltaste-app/e2e/traveltaste.spec.ts` | QA (`crew.md`) | Req 16 |

## Data pipeline

### Fetch (manual, networked)

```text
GET https://www.wikidata.org/wiki/Special:EntityData/{QID}.json
User-Agent: SwiperKit-TravelTaste/0.1 (+https://github.com/llamojha/swiperkit)
```

`data/fetch.mjs` keeps `labels.en`, `descriptions.en`, `claims.P31[*]` ids, `claims.P17[0]`, `claims.P625[0]`, `sitelinks.enwikivoyage.title`. P31 and P17 labels are resolved in one batched `wbgetentities` call (`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=…&props=labels&languages=en&format=json`, at most 50 ids per call). Output sorted by QID, canonical JSON, with `source: { endpoint, licence: "CC0-1.0", retrieved, pinned }`. Wikivoyage URLs are built as `https://en.wikivoyage.org/wiki/{title with spaces as _}`; no Wikivoyage text is fetched.

Candidate cards (30–36, about 5–6 per lead trait), each a real Wikidata item turned into an experience by the overlay: a hut-to-hut trail in the Alps, a night food market, a coastal village, an old-town museum, a northern ring road, a rooftop bar district, a thermal bath, a hill-village cooking region, a desert dune camp, a jazz quarter, a rainforest canopy walk, a tea-garden region, a cathedral city, a ski area, a lagoon, an island ferry route. Candidate destinations (12–18): the PoC set (Madeira, Lisbon, Kyoto, Iceland, Ubud, Berlin) plus others that spread the six traits.

### Prepare (offline)

For each item: `weights = max over P31 of traits-by-class[p31].weights`, then `overlay.weights` replaces per trait when given. `lead = argmax(weights)` with ties in trait order. Output records:

```json
{ "qid": "Q…", "title": "Hiking between mountain huts", "short": "Mountain huts", "kind": "3 days", "line": "…",
  "art": "huts", "country": "Italy", "place": "Alta Via 1", "lead": "adventure",
  "weights": { "adventure": 3, "nature": 2 }, "url": "https://www.wikidata.org/wiki/Q…" }
```

`country` comes from Wikidata's current country claim (P17, keeping only claims that are not deprecated and have no end time, so a city is not "Kingdom of Italy"). The overlay card may carry an optional `country` string that wins over Wikidata. It is for items with no single current P17 value: a multi-country trail (`"France, Italy, Switzerland"`) or a territory (`"Hong Kong"`). `prepare.mjs` fails the item when neither source gives a country, so the kicker never lacks one. `country` is only valid on `cards`, not `destinations`. Reason: the kicker `"{country} · {kind}"` (Req 4.2) needs a text for every card, and Wikidata cannot always supply one.

Destinations: `{ qid, title (Wikidata label), why, weights, url (Wikivoyage) }`. Missing traits are omitted from `weights`, so the map's scaled trait source leaves them out of the card (weight 0 = trait not carried).

### Build (offline)

`pnpm deck:build`; the Curator iterates until the report shows 24 cards, 4 per lead trait, and the catalog count.

## deck.config.ts

```ts
import { defineDeckConfig } from "@swiperkit/schema";
const TRAITS = ["adventure", "culture", "food", "nature", "nightlife", "relaxation"] as const;
const traits = Object.fromEntries(TRAITS.map(t => [t, { field: `weights.${t}`, scale: [0, 3] as [number, number] }]));

export default defineDeckConfig({
  id: "traveltaste",
  input: { path: "data/records.json", format: "json" },
  map: {
    id: "qid",
    title: "title",
    description: "line",
    traits,
    meta: { lead: "lead", short: "short", kicker: { template: "{country} · {kind}" }, place: "place", art: "art" },
    source: { dataset: "wikidata", idField: "qid", url: "url" },
  },
  select: { filter: { field: "art", exists: true }, balanceBy: "meta.lead", size: 24, seed: 1031, dedupeBy: "title" },
  catalog: {
    input: { path: "data/destinations.json", format: "json" },
    map: { id: "qid", title: "title", description: "why", traits,
           source: { dataset: "wikivoyage", idField: "qid", url: "url" } },
  },
});
```

`Object.fromEntries` produces a plain object at load time; if `defineDeckConfig`'s literal typing needs the six entries spelled out, write them out (Q8).

## swiper.config.ts

```ts
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: { id: "traveltaste", name: "TravelTaste", instruction: "Each trait starts at 50%. Love a place to raise its traits.",
         description: "Swipe places and experiences to find your travel style." },
  deck,
  mode: "preference",
  traits: { prior: 1, items: [
    { id: "adventure",  label: "Adventure",  description: "You like challenge, effort and the outdoors." },
    { id: "culture",    label: "Culture",    description: "You like history, museums and local stories." },
    { id: "food",       label: "Food",       description: "You travel to eat, taste and cook." },
    { id: "nature",     label: "Nature",     description: "You look for quiet landscapes and fresh air." },
    { id: "nightlife",  label: "Nightlife",  description: "You enjoy bars, music and late evenings." },
    { id: "relaxation", label: "Relaxation", description: "You want slow days and real rest." },
  ] },
  actions: [
    { id: "pass", label: "Not for me", direction: "left",  key: "ArrowLeft" },
    { id: "love", label: "Love it",    direction: "right", key: "ArrowRight" },
  ],
  effects: { love: [{ traits: 1 }], pass: [{ traits: -0.5 }] },
  feedback: { timing: "inline" },
  order: { strategy: "adaptive" },
  result: [
    { strategy: "trait-profile", archetypes: ARCHETYPES, blends: BLENDS, blendGap: 0.1, fallback: "The Open Mind" },
    { strategy: "recommend", topN: 3 },
  ],
  theme: { id: "traveltaste", variants: [{ id: "haunted", label: "Haunted" }] },
  copy: COPY,
});
```

### Archetypes

Single (from the PoC): adventure The Trailblazer, culture The Storyteller, food The Taste Hunter, nature The Wanderer, nightlife The Night Owl, relaxation The Slow Traveller. Fallback: The Open Mind.

Blends, all 15 pairs (key `a+b` with `a` before `b` in trait order), proposed names for Storyteller review:

| Pair | Name | Pair | Name |
|---|---|---|---|
| adventure+culture | The Pathfinder | culture+relaxation | The Quiet Scholar |
| adventure+food | The Street Food Scout | food+nature | The Forager |
| adventure+nature | The Explorer | food+nightlife | The Night Market Regular |
| adventure+nightlife | The Thrill Seeker | food+relaxation | The Slow Foodie |
| adventure+relaxation | The Hike and Soak Traveller | nature+nightlife | The Stargazer |
| culture+food | The Connoisseur | nature+relaxation | The Retreat Seeker |
| culture+nature | The Pilgrim | nightlife+relaxation | The Late Riser |
| culture+nightlife | The City Hopper | | |

Covering every pair means a near-tie (gap < 0.1) always gets a blend name (swiper-core C5 falls back to the single archetype only when a blend is missing).

### Order

`adaptive` in preference picks the card with the highest weight on the least-exposed trait (swiper-core Requirement 8.4). With 4 cards per lead trait it touches all six traits in the first six cards, so no gauge reads "not seen yet" for long, and the deck order differs per session seed. Ties break as in the core design, so a session is reproducible from its seed.

### Copy

| Key | Default | `variants.haunted.<key>` |
|---|---|---|
| `prompt` | Would you go? | Would you haunt it? |
| `hint.first` | Each trait starts at 50%. Love a place to raise its traits. | (same) |
| `action.pass.sub` / `action.love.sub` | skip it / more like this | let it haunt someone else / sign me up |
| stat list name | Your travel traits. 50 percent is neutral. | (same) |
| `result.eyebrow` | Your travel style | Phantom traveller |
| `result.places` | Places you may enjoy | Haunts you may enjoy |
| `result.share` | My travel style | My phantom travel style |
| `result.traitsNote` | Each starts at 50%, which is neutral. Loved places raise it, passed places lower it. | (same) |
| `result.matchNote` | Match is the average of your scores for the traits a place is known for. | (same) |
| `result.weightsNote` | How much each place says about a trait is our own judgement. | (same) |
| `state.loading.*` | Packing your destinations… / One moment while we lay out the map. | (same) |
| `state.empty.*` | No destinations yet / This deck has no places to swipe. Choose another experience. | (same) |
| `state.error.*` | We lost the signal / The destinations could not be loaded. Check your connection and try again. | (same) |
| `state.resume.*` | Pick up where you left off / You have been through {answered} of {total} places. Continue your journey or start again? | (same) |
| `results.announce` | Results. Your travel style is {archetype}. | (same) |

Keys starting with `result.` are read by the app's own results slot; the others are swiper-ui keys (names per its approved design, Q5 in FoodSense).

## Slots

Art exports the slots use (verified against `traveltaste-app/art/`):

| Export | File | Shape |
|---|---|---|
| `SCENES` | `art/scenes.ts` | `Record<string, SceneSpec>`, one scene per `meta.art` key |
| `FALLBACK_SCENE` | `art/scenes.ts` | key `"open-horizon"`, used for The Open Mind and any unknown key |
| `POSTER_SCENE` | `art/scenes.ts` | `Record<TraitId, string>`, the card scene used for each lead trait |
| `sceneFor(key)` | `art/scenes.ts` | `SceneSpec`; unknown or missing key gives the fallback scene |
| `TraitIcon` | `art/icons.tsx` | `({ trait: TraitId; value?: number; className? })`, silhouette with a fill from `value` |
| `StateArt` | `art/icons.tsx` | `({ kind: "loading" \| "empty" \| "error" \| "resume" })` |
| `BackArt` | `art/icons.tsx` | `()`, the card back |

Also exported: `TraitId`, `TRAIT_IDS`, `TRAIT_PATHS`, `Mark`, `Ghost`, `StateKind`.

- `CardFace`: `SCENES[card.meta.art]` drawn by the kit in `.tt-art`; `card.meta.kicker` in `.tt-kicker`; title `h2.tt-title`; description `.tt-line`.
- `StatIcon`: the trait silhouette with an inner fill rect clipped to the icon, height `score × 100%`; empty for unseen traits. Decorative.
- `Results`: swiper-ui renders an `h2` "Results" above the slot and focuses it; `slots/slots.css` hides it visually (`.sk-result-heading`) and the eyebrow from copy (`result.eyebrow`) is the visible heading. The shared e2e helper (`e2e/support/play.ts`) finds results by that `h2`, so it must stay in the DOM. Reads `trait-profile` (`archetype`, `traits`) and `recommend` (`items`); sorts the six traits by `score` for display only; looks up `why` in `deck.catalog`; renders `SharePoster`.
- `SharePoster`: 4:5 box; scene = `POSTER_SCENE[archetype.traits[0]]` (one of the card scenes per lead trait, fallback scene for The Open Mind); `role="img"` with the Req 10.2 name and the inner content `aria-hidden`.

## Theme

`theme.css` holds `--sk-*` custom properties only (enforced by `check:tokens` and `app.test.ts`). Card, gauge, result and poster layout classes live in the group 5 slot components or an `art/layout.css` imported by `app/layout.tsx` after `theme.css`. `theme.css` takes the TravelTaste and Haunted token columns of `docs/design/README.md`, the scene colour roles (from `poc/theme-traveltaste.css`) and the Haunted remap from `poc/haunted.css`. Base tokens sit under `[data-app="traveltaste"]` and the Haunted scene remap under `[data-theme-variant="haunted"] [data-app="traveltaste"]`; the palette comes from `@swiperkit/ui/haunted.css`. The app shell sets `data-theme-variant` on the app root; `SwipeSession` keeps `data-sk-variant` on the session root as a state hook only.

## Testing

| Test | Where | What |
|---|---|---|
| Config, deck, catalog, weights, art, archetypes | `traveltaste.test.ts` | Req 17.1–17.3 |
| Contrast | `traveltaste.test.ts` | Req 17.4 |
| Worked example | `traveltaste.test.ts` | build an engine from the real config and deck, love card `Q6014019` (first card with seed 2; the first card depends on the session seed), expect 75/70/62% by weight (Req 6.6). The weight-1 score is 62, not 63, because `@swiperkit/data` stores scaled weights to 4 decimals (1/3 → 0.3333, `round4` in `packages/data/src/pipeline/values.ts`), giving 0.5 + 0.5·0.3333/1.3333 = 0.62499 |
| Deck reproducible | `pnpm deck:check` | Req 15.2 |
| Keyboard play-through and names | `traveltaste-app/e2e/traveltaste.spec.ts` | Req 16 |

## Requirements on other specs

| # | Spec | Need | Used by | Resolution |
|---|---|---|---|---|
| D1 | swiper-data | Same CLI and `--check` needs as FoodSense D1 | Req 5, 15 | swiper-data Req 18 (`tsx`, decision D1) |
| D2 | swiper-data | Catalog build from `deck.catalog` (own input, map, select defaults to all) and its counts in the report | Req 5.5–5.6 | swiper-data Req 15, 17.2 |
| D3 | swiper-data | `balanceBy` over a mapped `meta.*` path, and scaled trait sources that omit a trait when the field is missing | Req 5.2, 5.4 | swiper-data Req 8.2, 14.2 |
| D4 | swiper-data | Template value sources (`"{country} · {kind}"`) with a missing placeholder meaning "value missing" (schema design) | Req 4.2 | swiper-data Req 7.2 |
| C1 | swiper-core | `recommend` by weighted mean with unseen traits at 0.5 (approved contract on `crew/spec-architect/contract`, 337bde8) | Req 9.4 | swiper-core Req 11.5 (approved) |
| C2 | swiper-core | `adaptive` order in preference, deterministic under the session seed | Req 6.4 | swiper-core (approved), `adaptive` order |
| C3 | swiper-core | `trait-profile` with blends and fallback; `traitScores` with `seen` | Req 9 | swiper-core Req 10, 11 (approved) |
| U1 | swiper-ui | Directional preview (arrows by weight bucket 1/3, 2/3, 1; preview line), change deltas above gauges, preference feedback line using a short name | Req 7.2–7.3 | swiper-ui Req 12, 13, 14.2 |
| U2 | swiper-ui | The feedback line's subject: today it is the card title. TravelTaste wants `meta.short` ("Quiet villa"). Proposed: an optional copy template or a `cardShortName` source (`meta.short` when present) | Req 7.3 | swiper-ui Req 14.8: optional `cardSubject(card)` prop; `app/Game.tsx` passes `meta.short` (swiper-ui U2) |
| U3 | swiper-ui | Stat row of trait gauges with `statIcon` slot receiving the score; two rows of three below 360px | Req 7.1, 7.4, 12.3 | swiper-ui Req 11, 22.4 (stat row wraps below 360px) |
| U4 | swiper-ui | Same slots, copy, variant toggle and hook as FoodSense U1–U4 | Req 8, 11, 13 | As FoodSense U1–U4: slots and copy in swiper-ui; the variant hook lives in the template's `app/Game.tsx` (swiper-ui U7) |
| P1 | Producer | Same root-file needs as FoodSense P1, for `traveltaste-app` | Req 15–17 | Done by the Producer 2026-11-02 |

## Resolved decisions

All decided on 2026-11-02. Q3 (scene kit) and Q5 (README formula as a Designer task) are Producer decisions; the rest are this spec's proposed answers, accepted.

| # | Question | Decision | Date |
|---|---|---|---|
| Q1 | Wikidata has no "adventure" or "nightlife" values. Are editorial weights honest? | Yes, disclosed: defaults come from a published class table, overrides carry a reason, and the results and `ATTRIBUTION.md` say the weights are our judgement. | 2026-11-02 |
| Q2 | Should card text quote Wikivoyage? | No by default; original one-liners avoid share-alike on the deck text. Quoting stays possible with the CC BY-SA marking (Req 2.5, 14.4). | 2026-11-02 |
| Q3 | 24 original scenes is a lot of art. | A scene kit: sky, ground, water, landmark and figure primitives composed per card in `art/scenes.ts`; the 8 PoC scenes are the first 8 (task 4.3). | 2026-11-02 |
| Q4 | `adaptive` or `shuffle`? | `adaptive`; fall back to `shuffle` if core group 3 slips. | 2026-11-02 |
| Q5 | The design README formula omits the prior; flows.md includes it. | Follow the approved core contract (`prior: 1`). The Designer updates `docs/design/README.md` "TravelTaste trait gauges" (task 4.6). | 2026-11-02 |
| Q6 | Unseen traits in the match: 0.5 or skipped? | 0.5, as the core contract says. | 2026-11-02 |
| Q7 | Share poster export (PNG)? | Out of scope; preview only, no canvas or library. | 2026-11-02 |
| Q8 | Can `defineDeckConfig` accept a computed `traits` record? | Yes (`DeckConfigInput` uses a record type); if literal inference complains, spell the six entries out. | 2026-11-02 |
| Q9 | Should passing a card lower its traits (`−0.5`) or add nothing? | `−0.5`, matching the PoC, flows.md and the core worked example. | 2026-11-02 |
| Q10 | Destinations repeat card places? | Allowed; the Curator avoids a card and a destination with the same QID. | 2026-11-02 |
| Q11 | Cards whose Wikidata item has no single current country (multi-country trails, territories) | Optional `overlay.cards[qid].country` overrides P17; `prepare.mjs` fails when neither exists (written after the Curator's code) | 2026-11-02 |
| Q12 | Which attribute scopes the Haunted CSS? | `data-theme-variant` set by the app shell on the app root, so the footer toggle and data credit are covered (Producer decision; swiper-ui U13). `data-sk-variant` stays on the session root as a state hook. | 2026-11-02 |

No open questions remain.
