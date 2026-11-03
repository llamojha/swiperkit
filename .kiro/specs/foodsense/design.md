# Design: foodsense

FoodSense is a pure configuration of SwiperKit plus a small app folder: data, two config files, a theme, art and four slots. Every behaviour below maps to a stage of ADR 0002. Anything the app needs from a package is listed in "Requirements on other specs" and is not built here.

## Overview

```text
data/sources.json ──► data/fetch.mjs ──► data/raw/off-products.json  (network, manual, committed)
                                                   │
data/overlay.json ─────────► data/prepare.mjs ◄────┘
                                   │
                                   ▼
                            data/records.json
                                   │   pnpm deck:build  (swiperkit-deck, offline)
deck.config.ts + swiper.config.ts ─┤   stage 1 map, stage 2 select, expected rules
                                   ▼
                       deck.json + deck.report.json      (committed)
                                   │   next build (output: "export")
app/page.tsx ─► <Game> ("use client") ─► <SwipeSession config deck registry slots variant copy>
                                   │
                         out/ ─► scripts/build-site.mjs ─► dist/site/foodsense/ ─► Vercel project swiperkit
```

## Files

| Path | Owner | Contents |
|---|---|---|
| `package.json` | App Builder | name `foodsense-app`, private, scripts (Req 15.1), deps `@swiperkit/schema`, `@swiperkit/core`, `@swiperkit/ui`, `next`, `react`, `react-dom`; devDep `@swiperkit/data` |
| `next.config.ts` | App Builder | `output: "export"`, `transpilePackages: ["@swiperkit/schema", "@swiperkit/core", "@swiperkit/ui"]`, `images: { unoptimized: true }`, `basePath` from optional `SWIPERKIT_BASE_PATH` (the site build sets `/foodsense`; unset gives the root build the e2e suite uses; ADR 0001 "Hosting") |
| `tsconfig.json` | App Builder | extends `../tsconfig.base.json`, Next.js plugin, includes `app`, `slots`, `art`, `*.ts` |
| `deck.config.ts` | Curator | stage 1–2 (below) |
| `swiper.config.ts` | App Builder (expected block: Curator, see Q3) | mode, actions, expected, effects, order, result, theme, copy |
| `registry.ts` | App Builder | `export const registry = defineRegistry({})` (no custom functions) |
| `data/sources.json` | Curator | `{ "api": "...", "fields": [...], "codes": ["...", ...] }`, 30–40 codes |
| `data/fetch.mjs` | Curator | Req 2 |
| `data/raw/off-products.json` | Curator | `{ "source": {...}, "products": [...] }` |
| `data/raw/SOURCE.md` | Curator | URL, request template, licence, date |
| `data/overlay.json` | Curator | `{ "<code>": { name, facts, explanation, topic, art } }` |
| `data/brand-blocklist.json` | Curator | brand and trade names seen in the raw subset (`brands` field), lower-case |
| `data/prepare.mjs` | Curator | join raw + overlay → `data/records.json` |
| `data/records.json` | Curator | build input |
| `deck.json`, `deck.report.json` | Curator | generated, committed |
| `theme.css` | Designer | `--sk-*` custom properties only: tokens, illustration colour roles, Haunted block (enforced by `check:tokens` and `app.test.ts`) |
| `art/layout.css` | Designer | card and result layout classes (`.fs-*`); imported by `app/layout.tsx` after `theme.css` |
| `art/index.ts`, `art/*.tsx` | Designer | `FOOD_ART`, `STAT_ICONS`, `STATE_ICONS`, `Mark`, `Ghost` (shapes under "Shell and slots") |
| `slots/CardFace.tsx`, `slots/CardBack.tsx`, `slots/StatIcon.tsx`, `slots/StateIcon.tsx`, `slots/Results.tsx` | App Builder | slot components using `art/` |
| `app/layout.tsx`, `app/page.tsx`, `app/Game.tsx` | App Builder | thin shell |
| `foodsense.test.ts` | App Builder (data checks reviewed by Curator) | Req 17 |
| `ATTRIBUTION.md` | Curator | Req 14 |
| `README.md` | App Builder | Req 15.5 |
| `e2e/foodsense.spec.ts` (in `foodsense-app/e2e/`, `crew.md`) | QA | Req 16 |

## Data pipeline

### Fetch (manual, networked)

`data/fetch.mjs` (Node 26, no dependencies):

```text
GET https://world.openfoodfacts.org/api/v2/product/{code}.json
    ?fields=code,product_name,brands,lang,categories_tags,pnns_groups_1,nutriscore_grade,
            nutriments.sugars_100g,nutriments.saturated-fat_100g,nutriments.salt_100g,nutriments.fiber_100g
User-Agent: SwiperKit-FoodSense/0.1 (+https://github.com/llamojha/swiperkit)
```

- Sequential, ≥ 1 s apart. Status `0` or a missing `nutriscore_grade` keeps the product out and prints why.
- `product_name` and `brands` are fetched only to build `data/brand-blocklist.json` and to help the Curator write the overlay; they are never mapped to a card.
- Output `data/raw/off-products.json`, products sorted by `code`, keys sorted, 2-space JSON plus newline. The `source` header carries `{ url, licence: "ODbL-1.0", contents: "DbCL-1.0", retrieved: "YYYY-MM-DD", pinned: "data/sources.json" }`. The date lives only here, never in `deck.json`.

Candidate set (Curator picks real codes by searching OFF by category; around 18 likely Everyday and 18 likely Sometimes): fresh or plain vegetables, fruit, plain yogurt, milk, oats, wholegrain bread, eggs, canned lentils or chickpeas, frozen peas, unsalted nuts; versus cola, fizzy orange, chocolate spread, crisps, donuts, chocolate bars, gummy sweets, sugary cereal, cream biscuits, ice cream, instant noodles, salami.

### Prepare (offline)

`data/prepare.mjs` joins `products[]` with `overlay[code]` into flat records:

```json
{ "code": "…", "name": "Plain yogurt", "facts": "Calcium · No added sugar", "explanation": "…, so it is an everyday food.",
  "topic": "Dairy", "art": "yogurt", "nutriscore_grade": "a",
  "nutriments": { "sugars_100g": 4.1, "saturated-fat_100g": 2.1, "salt_100g": 0.12, "fiber_100g": 0 },
  "url": "https://world.openfoodfacts.org/product/…" }
```

It drops `product_name` and `brands`, fails on a code present on one side only, and writes `data/records.json` sorted by `code`. Why a script and not a package feature: the overlay is editorial curation, not behaviour, and a join in `@swiperkit/data` would be a new generic capability (see Q2).

### Build (offline)

`pnpm deck:build` runs `tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build` in `foodsense-app/` (swiper-data Requirement 18, decision D1): loads `swiper.config.ts` (which imports `deck.config.ts`), filters raw records, maps, resolves expected answers, dedupes, balances, samples with the seed, and writes `deck.json` and `deck.report.json`. The Curator iterates on the overlay and the rules until the report meets Req 4.6.

### Topics

`category` values (kid words, also used by balanced order and the category breakdown): Vegetables, Fruit, Dairy, Grains, Beans and nuts, Drinks, Snacks, Sweets, Spreads, Ready meals. At least 6 distinct topics in the selected 20, so balanced order has something to interleave.

## deck.config.ts

```ts
import { defineDeckConfig } from "@swiperkit/schema";

export default defineDeckConfig({
  id: "foodsense",
  input: { path: "data/records.json", format: "json" },
  map: {
    id: "code",
    title: "name",
    description: "facts",
    explanation: "explanation",
    category: "topic",
    meta: {
      art: "art",
      nutriscore: "nutriscore_grade",
      sugar: "nutriments.sugars_100g",
      satfat: "nutriments.saturated-fat_100g",
      salt: "nutriments.salt_100g",
    },
    source: { dataset: "open-food-facts", idField: "code", url: "url" },
  },
  select: {
    filter: { all: [
      { field: "nutriscore_grade", in: ["a", "b", "c", "d", "e"] },
      { field: "explanation", exists: true },
      { field: "art", exists: true },
    ] },
    balanceBy: "expected",
    size: 20,
    seed: 2026,
    dedupeBy: "title",
  },
});
```

## swiper.config.ts

```ts
import { defineAppConfig, SCHEMA_VERSION } from "@swiperkit/schema";
import deck from "./deck.config";

export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: { id: "foodsense", name: "FoodSense", instruction: "Sort each food. Get it right to grow your streak.",
         description: "A quick sorting game for kids and families about everyday and sometimes foods." },
  deck,
  mode: "classification",
  actions: [
    { id: "sometimes", label: "Sometimes food", direction: "left",  key: "ArrowLeft" },
    { id: "everyday",  label: "Everyday food",  direction: "right", key: "ArrowRight" },
  ],
  expected: { rules: EXPECTED_RULES, otherwise: "skip-card" },   // below
  effects: {
    onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
    onWrong:   [{ streak: "reset" }, { review: true }, { tally: "category" }],
  },
  feedback: { timing: "inline" },
  order: { strategy: "balanced", by: "category" },
  result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "category" }],
  theme: { id: "foodsense", variants: [{ id: "haunted", label: "Haunted" }] },
  copy: COPY,                                                    // below
});
```

`SCHEMA_VERSION` is used so the config always targets the installed schema; if the schema exports it under another name the App Builder follows the schema.

### Expected rules

Thresholds: UK front-of-pack "high" per 100 g (sugars > 22.5 g, saturated fat > 5 g, salt > 1.5 g) and "medium" sugars > 5 g, from the UK Department of Health and Social Care front-of-pack nutrition labelling guidance (2016). Nutri-Score grades come from OFF.

```ts
const EXPECTED_RULES = [
  { when: { any: [
      { field: "meta.nutriscore", in: ["d", "e"] },
      { field: "meta.sugar", gt: 22.5 },
      { field: "meta.satfat", gt: 5 },
      { field: "meta.salt", gt: 1.5 },
    ] }, action: "sometimes" },
  { when: { all: [
      { field: "meta.nutriscore", in: ["a", "b"] },
      { not: { field: "meta.sugar", gt: 12.5 } },
    ] }, action: "everyday" },
] as const;
```

- Grade `c` with no "high" flag, and `a`/`b` with sugar above 12.5 g, are undecided and dropped (`otherwise: "skip-card"`). This is the demo's honest-data moment: the report shows how many products the rules refused to guess.
- `not` over a missing sugar value is true (rule semantics), so an `a`/`b` product with no sugar figure is Everyday. The filter already requires a grade.
- Drinks are measured per 100 ml in OFF; the sugar threshold for drinks is lower, but sugary drinks in the candidate set are all grade `d`/`e`, so rule 1 catches them by grade. The Curator checks this in the report sample list.

### Copy

Keys follow swiper-ui design "Copy keys"; the names below are the ones in the sibling swiper-ui draft and are confirmed when that spec is approved (Q5).

| Key | Default (FoodSense) | `variants.haunted.<key>` |
|---|---|---|
| `prompt` | Everyday food or Sometimes food? | A spooky snack. Everyday food or Sometimes food? |
| `hint.first` | Sort each food. Get it right to grow your streak. | Sort each snack. Get it right to grow your streak. |
| `action.sometimes.sub` | not every day | a crypt treat |
| `action.everyday.sub` | most days | monster fuel |
| stat labels | Score, Streak, Left | (unchanged) |
| stat sentences | "Score: {n} foods sorted right", "Streak: {n} right in a row", "Cards left: {n}" | (unchanged) |
| `result.high` / `result.mid` / `result.low` | Food whiz! / Nice sorting! / Good start. Let us look at the tricky ones. | Spooky snacks, sorted! / Spooky snacks, nearly there! / The spooky snacks tricked you. Let us look at the sneaky ones. |
| `review.title` | Review these | Haunted by these |
| `state.loading.*` | Setting the table… / Your foods are on their way. | (unchanged) |
| `state.empty.*` | No foods here yet / This deck has no cards. Pick another game to play. | (unchanged) |
| `state.error.*` | Oops, the cards got scrambled / We could not load the foods. Check your internet and try again. | (unchanged) |
| `state.resume.*` | Welcome back / You sorted {answered} of {total} foods. Keep going or start a fresh round? | (unchanged) |
| `results.announce` | Results. You sorted {correct} of {total} foods right. | (unchanged) |

## Shell and slots

```tsx
// app/page.tsx (server component, static)
import Game from "./Game";
export default function Page() { return <main><Game /></main>; }

// app/Game.tsx (from the template; the variant hook lives here, swiper-ui U7)
"use client";
import { SwipeSession, ThemeVariantToggle } from "@swiperkit/ui";
import config from "../swiper.config";
import deck from "../deck.json";
import { registry } from "../registry";
import { CardFace, CardBack, StatIcon, StateIcon, Results } from "../slots";

// useThemeVariant(id, storageKey): after mount reads ?theme=<id>, else the remembered choice in
// localStorage; returns [variant | undefined, set]. About 15 lines, carried by the template (Q6).
export default function Game() {
  const haunted = config.theme.variants?.find((v) => v.id === "haunted");
  const [variant, setVariant] = useThemeVariant("haunted", "foodsense-app.variant");
  return (<>
    <SwipeSession config={config} deck={deck} registry={registry} variant={variant}
      slots={{ cardFace: CardFace, cardBack: CardBack, statIcon: StatIcon, stateIcon: StateIcon, results: Results }}
      footer={/* data credit (Req 14.4) and, when haunted exists, <ThemeVariantToggle label={`${haunted.label} theme`}
                 pressed={variant === "haunted"} onPressedChange={(on) => setVariant(on ? "haunted" : undefined)} />;
                 exact type per swiper-ui "Public API" */}
      exitHref={process.env.NEXT_PUBLIC_DEMOS_URL} />
  </>);
}
```

The toggle's accessible name is "Haunted theme" (`${haunted.label} theme`, Req 11.5; verified in `foodsense-app/app/Game.tsx`). The label is composed in the shell because swiper-ui's toggle uses `label` as its name as given.

The toggle and the data credit go through `SwipeSession`'s `footer` extension point (swiper-ui Req 22.6), not a footer row below the session, so the page stays one viewport tall (swiper-ui Req 22.2).

- `app/layout.tsx` imports `@swiperkit/ui/styles.css`, then `../theme.css`, then `../art/layout.css`, then `@swiperkit/ui/haunted.css`, and sets `<html lang="en">` and the title "FoodSense". The data credit (Req 14.4) is passed to `SwipeSession` through `footer` in `app/Game.tsx`.
- `art/index.ts` exports (verified against `foodsense-app/art/index.ts`): `FOOD_ART: Record<string, ComponentType>` with 18 keys, one per distinct `meta.art` (yogurt and ice-cream each appear on two of the 20 cards); `STAT_ICONS: Record<string, ComponentType>` keyed by the engine stat kinds `points`, `streak`, `remaining` (the spec's Score, Streak and Left are labels, not keys); `STATE_ICONS: Record<"loading" | "empty" | "error" | "resume", ComponentType>`; and `Mark`, `Ghost`.
- `slots/Results.tsx` reads only `ResultsSlotProps`: `score-summary` for `correct`, `total`, `accuracy`, `bestStreak`; `category-breakdown` for `reviewCards`; looks each review card up in `deck.cards` for title, expected and explanation, and renders each review line with the `results.review.item` copy `{card}: {answer}` (not "{title} is a {label}", which breaks on plural titles); the visible heading is the "Your score" eyebrow, while swiper-ui's `h2` "Results" stays in the DOM, visually hidden by `slots/slots.css` (`.sk-result-heading`), so the shared e2e helper (`e2e/support/play.ts`, heading role level 2 named "Results") and screen readers still find it; picks the headline band (Req 10.2). The band thresholds are presentation and stay in the slot.
- `slots/CardFace.tsx` renders `FOOD_ART[card.meta.art]` inside `.fs-art`, `card.title` as `h2.fs-name`, `card.description` as `p.fs-facts`.

## Theme

`theme.css` holds `--sk-*` custom properties only (enforced by `check:tokens` and `app.test.ts`). Card and result layout classes live in `art/layout.css` or in the slot components. `theme.css` copies the token values from `docs/design/README.md` (FoodSense and Haunted columns) and the illustration roles from `poc/theme-foodsense.css` and `poc/haunted.css`:

```css
[data-app="foodsense"] { --sk-color-bg: #F8EFDF; --sk-color-text: #2B2118; /* … full FoodSense list … */ --sk-tilt-max: 12deg; }
[data-app="foodsense"] { --sk-scene-broccoli-1: …; --sk-scene-broccoli-2: …; --sk-scene-broccoli-3: …; /* … per illustration … */ }
/* The Haunted palette comes from @swiperkit/ui/haunted.css, loaded after this file. Here only the illustration remap: */
[data-theme-variant="haunted"] [data-app="foodsense"],
[data-app="foodsense"][data-theme-variant="haunted"] { --sk-art-1: #ff8a3d; /* … purples plus the orange accent … */ }
```

The app shell sets `data-app` and `data-theme-variant` on the app root (Q7). The contrast test parses this file with a small regex reader and checks the pairs in design README "Contrast".

## Testing

| Test | Where | What |
|---|---|---|
| Config and deck | `foodsense.test.ts` (Vitest) | Req 17.1–17.4 |
| Contrast | `foodsense.test.ts` | Req 17.5: WCAG relative luminance per pair, both variants |
| Deck reproducible | `pnpm deck:check` in `pnpm check` (Q4) | Req 15.2 |
| Keyboard play-through, names, live region, Haunted, resume, no emoji | `foodsense-app/e2e/foodsense.spec.ts` (Playwright) against `out/` served by `e2e/support/serve.mjs` | Req 16 |

## Requirements on other specs

Each names the owning spec. As of 2026-11-02 every need is covered by an approved spec or done (Resolution column).

| # | Spec | Need | Used by | Resolution |
|---|---|---|---|---|
| D1 | swiper-data | `swiperkit-deck build` and `--check` loading `swiper.config.ts` (which imports `deck.config.ts`) under Node 26 with no build step | Req 4, 15.1–15.2 | swiper-data Req 18.1–18.3, 18.6 (`tsx`, decision D1) |
| D2 | swiper-data | Field paths with hyphens (`nutriments.saturated-fat_100g`) resolved on raw records | Req 4.2 | Field paths allow `-` in segments (swiper-schema Req 5.4); `resolvePath` (swiper-core) |
| D3 | swiper-data | Report: expected-rule hit counts, undecided count, per-action counts, warnings `shortfall`, `unbalanced-answers`, `deck-size-outside-recommended` | Req 4.6, 5.4 | swiper-data Req 12.4, 17.3, 17.4 |
| D4 | swiper-data | Mapped string value sources (`explanation`, `description`) copied verbatim, no trimming of the `·` separator | Req 6 | swiper-data Req 7.5 trims only leading and trailing whitespace; Req 11.4 forbids rewriting |
| U1 | swiper-ui | Slots `cardFace`, `cardBack`, `statIcon`, `stateIcon`, `results` with the props in its design | Req 8, 10, 13 | swiper-ui design "Public API" (`SwipeSlots`) |
| U2 | swiper-ui | Copy keys for prompt, first-run line, action sublabels (`action.<id>.sub`), stat labels and sentences, state screens, results announcement; variant copy under `variants.<id>.<key>` | Req 9, 11.3 | swiper-ui Req 21, design "Copy keys" |
| U3 | swiper-ui | `inline` feedback in classification: one line with check or cross, "Correct" / "Not quite", the expected label, and a Why? button with `aria-expanded` that opens the explanation without blocking | Req 7.2 | swiper-ui Req 14.2–14.3 |
| U4 | swiper-ui | `<ThemeVariantToggle>` plus a hook (proposed `useThemeVariant(config)`) that reads `?theme=<id>` and remembers the choice in `localStorage`, so the shell stays thin | Req 11.5 | Toggle: swiper-ui Req 20.6. Hook: declined by swiper-ui (U7); the template's `app/Game.tsx` carries it (Q6) |
| U5 | swiper-ui | Default classification stat row: points, streak, remaining | Req 9.2 | swiper-ui Req 11.2 |
| U6 | swiper-ui | Token root `[data-app]` and `data-theme-variant` set by the app shell; `data-sk-variant` on the session root is a state hook only; stylesheets `@swiperkit/ui/styles.css` and `@swiperkit/ui/haunted.css` | Req 11.2, 12.1 | swiper-ui Req 20.5, design "Theme tokens" |
| C1 | swiper-core | `category-breakdown.reviewCards` in review order and `score-summary.bestStreak` (already in the approved core spec) | Req 10 | swiper-core (approved) |
| P1 | Producer (root files) | `pnpm-workspace.yaml` keeps `foodsense-app`; root `vitest.config.ts` includes `*-app/**/*.test.ts`; root devDep `@playwright/test`; `pnpm check` runs each app's `deck:check` | Req 15–17 | Done by the Producer 2026-11-02 |

## Resolved decisions

All decided on 2026-11-02. Q3 and Q4 are Producer decisions; the rest are this spec's proposed answers, accepted.

| # | Question | Decision | Date |
|---|---|---|---|
| Q1 | Does FoodSense use OFF images or traits? | No. OFF images are photos of branded packaging (trademark risk). Original art via `meta.art`; nutrition values go through `meta`, so classification needs no `traits` block. | 2026-11-02 |
| Q2 | Should `@swiperkit/data` support a second input joined by id? | Not for the MVP. The overlay join stays an app script; a generic `input.join` would be additive. | 2026-11-02 |
| Q3 | Expected rules are curation work but live in `swiper.config.ts`. | The Curator writes the `expected` block in the deck PR (task 3.3) and the App Builder reviews; `crew.md` gives the Curator that block. | 2026-11-02 |
| Q4 | Should `pnpm check` run `deck:check` for every app? | Yes. Done by the Producer: `pnpm check` runs `pnpm -r --if-present deck:check`. | 2026-11-02 |
| Q5 | Copy key names. | swiper-ui is approved; task 5.2 maps the table in "Copy" onto swiper-ui design "Copy keys" and renames in `swiper.config.ts` only where they differ. | 2026-11-02 |
| Q6 | Who reads `?theme=haunted` and remembers the variant? | The app shell: swiper-ui declined (U7), so the template's `app/Game.tsx` carries a small `useThemeVariant` hook and FoodSense keeps it. | 2026-11-02 |
| Q7 | Which element carries the tokens? | `theme.css` sets base tokens on `[data-app="foodsense"]` and the Haunted illustration remap on `[data-theme-variant="haunted"] [data-app="foodsense"]`. The app shell sets both attributes on the app root, so the variant covers the footer toggle and data credit; `SwipeSession` keeps `data-sk-variant` on the session root as a state hook only (Producer decision; supersedes the earlier answer that used the session root, swiper-ui U13). | 2026-11-02 |
| Q8 | 20 cards at kid pace: too long? | Keep 20 (PRD "18 / 20", app-authoring range 20–30). Resume covers interruptions. | 2026-11-02 |
| Q9 | Inline feedback differs from the classification default (`pause`). | Use `inline`: the approved flow never blocks the next card (flows.md §1.3). | 2026-11-02 |
| Q10 | "Demos" back link target. | `NEXT_PUBLIC_DEMOS_URL`; the link is hidden when unset. Amended 2026-11-02: the apps share one site, so the site build can point it at the landing page `/` (App Builder confirms the mechanism). | 2026-11-02 |
| Q11 | Is the Department of Health threshold source acceptable for kids' messaging? | Yes for "high" flags; card text never names numbers, only plain words. | 2026-11-02 |

No open questions remain.
