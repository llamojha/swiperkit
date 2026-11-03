# ADR 0002: From any dataset to a playable deck

**Status:** accepted (2026-11-02; proposed 2026-11-01). The `swiper-schema`, `swiper-core` and `app-generator` specs implement it.

## The problem

A skeleton is only real if a **completely new dataset** can become an app without code changes to `packages/`. That needs answers to three questions without app code:
1. How does a raw record become a card?
2. Which cards does a player see, and in what order?
3. What does each swipe do to the game, and what result comes out?

## Decision: a five-stage pipeline, each stage declared in the app definition

```text
raw dataset ──► 1 map ──► 2 select ──► deck.json (build time, Node script)
                                          │
player swipe ──► 3 order ──► 4 effects ──► session state ──► 5 result   (run time, browser)
```

Stages 1–2 run **at build time** (`pnpm deck:build` in the app). Stages 3–5 run **in the browser** inside `@swiperkit/core`. Every stage is data in `swiper.config.ts`, validated by `@swiperkit/schema`. Each stage also has one escape hatch: a named function the app registers. The core never imports app code; it looks functions up by name in a registry the app passes in.

### Stage 1: map (record → card)

The app declares how dataset fields fill the canonical card:

```ts
map: {
  id: "code",
  title: "product_name",
  description: { template: "{brands} · {quantity}" },
  image: "image_small_url",          // optional
  tags: "categories_tags",
  category: "pnns_groups_1",         // optional; used by tally, balanced order, category breakdown
  meta: { nutriscore: "nutriscore_grade" },  // any extra value a rule needs, read as meta.<key>
  traits: { sugar: { field: "nutriments.sugars_100g", scale: [0, 50] } },
  source: { dataset: "open-food-facts", idField: "code" },
}
```

- Field paths are dotted strings. `scale: [from, to]` maps `from` to 0 and `to` to 1, linearly, and clamps to 0..1. `from > to` is allowed: the weight falls as the field rises.
- A trait weight reads one field, or combines several numeric fields before scaling: `{ fields: [a, b], combine: "difference", scale }` (a − b) or `{ fields: [a, b, ...], combine: "mean", scale }` (2 to 8 fields). If any field is missing or not a finite number, that card simply has no weight for the trait. There is no expression language. (Added 2026-11-03: two generator test briefs stopped with `core-gap` because a trait could read only one field and only rise with it; see `docs/demo/generator-tests.md`.)
- A record missing a required field is **dropped and counted** in the build report, never guessed.
- Each card keeps its source id for attribution.

### Stage 2: select (which cards make the deck)

```ts
select: {
  filter: { all: [{ field: "lang", eq: "en" }, { field: "image_small_url", exists: true }] },
  balanceBy: "expected",            // equal cards per expected answer / category
  size: 24,
  seed: 2026,
  dedupeBy: "title",
}
```

- `filter` reads the **raw record**; `balanceBy` and `dedupeBy` read the **mapped card**.
- Filters use a small JSON rule language: `eq`, `in`, `lt`, `gt`, `between`, `exists`, `contains`, combined with `all` / `any` / `not`. There is no `eval` and no code strings, so rules are safe to generate with Kiro and easy to property-test.
- `balanceBy` prevents a deck that is 90% one answer.
- A seeded sample makes the same config and the same data produce the same deck every time.
- The output `deck.json` is committed. Reviewers and judges see exactly what plays, and attribution can be checked.

### Stage 3: order (what comes next, at run time)

A named **selector strategy**:

| Strategy | Behaviour | Fits |
|---|---|---|
| `sequential` | deck order | curated decks, demos |
| `shuffle` | seeded shuffle per session | quizzes |
| `balanced` | interleaves categories so no long runs | classification |
| `adaptive` | next card = the one that teaches most: weakest category (classification) or least-known trait (preference) | longer decks; a demo highlight |

### Stage 4: effects (what a swipe does)

Each action names a **semantic id**, a label and a direction. Directions are UI only; the game logic uses ids. Effects are a list of small primitives:

```ts
actions: [
  { id: "occasional", label: "Sometimes food", direction: "left", key: "ArrowLeft" },
  { id: "everyday",  label: "Everyday food",  direction: "right", key: "ArrowRight" },
],
expected: { rules: [
  { when: { field: "traits.sugar", gt: 0.45 }, action: "occasional" },
  { when: { field: "meta.nutriscore", in: ["a", "b"] }, action: "everyday" },
], otherwise: "skip-card" },
effects: {
  onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
  onWrong:   [{ streak: "reset" }, { review: true }],
}
```

- **Classification** (quiz is classification with `feedback.timing: "pause"`, not a separate mode): the expected action comes from per-card data, or from **rules over the mapped fields**. Rules are what let a brand-new dataset work without hand-labelling every card. A card that no rule decides is dropped at build time (`otherwise: "skip-card"`), never shown with a guessed answer.
- **Preference:** there is no expected action. Effects move a trait vector:

  ```ts
  effects: { love: [{ traits: +1 }], pass: [{ traits: -0.5 }] }
  ```

  Effect keys are action ids; every key must name a declared action. The trait update is `profile[t] += c × weight[t]` for each trait the card carries, where `c` is the action's summed `traits` coefficient. Each coefficient, and their sum per effect list, must lie in `[-1, 1]`; card weights lie in `[0, 1]`. That bound is what makes `|profile[t]| ≤ exposure[t]` hold.
- Primitives: `score`, `streak`, `tally`, `review`, `traits`, `flag`. Anything else is a named custom effect the app registers.

### Stage 5: result (what the player gets at the end)

A named **result strategy** over the session state:

| Strategy | Output |
|---|---|
| `score-summary` | points, accuracy, best streak |
| `category-breakdown` | strong vs to-review categories, from `tally` + `review` |
| `trait-profile` | normalised trait scores + an archetype from thresholds |
| `recommend` | the top-N items from `deck.catalog` (built from `deckConfig.catalog`), ranked by match |

**Normalisation rule.** The design PoC showed three traits at 100% after 8 cards, which isn't believable. The fix:
- **Trait score:** `score[t] = clamp01(0.5 + 0.5 × profile[t] / (exposure[t] + prior))`.
  - `exposure[t]` is Σ weight[t] over **answered** cards carrying `t`.
  - `prior` is a neutral pseudo-exposure, configurable per app (`traits.prior`, a number ≥ 0, default `1`). It stops one card from deciding a trait: the first full-weight Love moves a trait from 50% to 75%, not to 100%. Five loved full-weight cards in a row give about 92%. Setting `prior: 0` gives the raw formula.
  - Neutral is 50%. A trait with `exposure[t] = 0` is shown as "not seen yet", not as 50%.
  - Because `|profile[t]| ≤ exposure[t]`, the score stays inside 0..1 without relying on the clamp (invariant 5).
- **Archetype:** taken from the top trait and the gap to the second. A near-tie gives a blended name.
- **Recommendation match:** the weighted mean of the player's trait scores using the item's trait weights, `match = Σ w[t]·score[t] / Σ w[t]`, reported as a percentage with one sentence in the UI explaining it. Chosen over cosine (2026-11-02) because it can be explained in one sentence and matches the design PoC. Cosine may be added later as an option without breaking the contract.

## How a third app is made (the skeleton proof)

1. Drop a raw dataset into `<name>-app/data/raw/`. Raw files are git-ignored if they are large; a fetch script records the source URL and licence.
2. Write `swiper.config.ts`: map, select, mode, actions, expected rules or trait effects, order, result, theme.
3. Run `pnpm deck:build`. It validates the config, maps and selects, writes `deck.json` plus a build report: kept and dropped counts, balance per answer, unresolved records.
4. Run `next dev`. Done, with **zero** changes under `packages/`.

Kiro (the `app-generator` spec and SwiperKit Studio) automates steps 2–3: it reads a sample of the dataset, proposes the map and rules, runs the build, and iterates on the build report.

## Modularity for templating

| Package | Owns | Depends on |
|---|---|---|
| `@swiperkit/schema` | the config and card types, Zod validators, the rule language types | zod |
| `@swiperkit/core` | rule evaluator, effects, order strategies, results, session state, storage interface | schema |
| `@swiperkit/data` *(new, Node only)* | stage 1–2 build: readers (JSON, CSV), mapper, selector, build report, the `deck:build` CLI | schema, core (rule evaluator) |
| `@swiperkit/ui` | React components: `<SwipeSession>`, `<CardStack>`, `<ActionBar>`, `<Progress>`, `<Feedback>`, `<Results>`, with slot props so an app can replace a card face or result view; theme tokens as CSS variables | core, react |
| `templates/next-app/` | the app skeleton a new app is copied from: Next.js shell, `swiper.config.ts` stub, theme stub, `deck:build` script | all packages |

An app folder contains only:
- `deck.config.ts`: stages 1–2, map and select (owned by the Curator);
- `swiper.config.ts`: mode, actions, expected rules or effects, order and result. It imports the deck config (owned by the App Builder);
- `data/` and the generated `deck.json`;
- `theme.css` (owned by the Designer);
- optional slot components;
- `ATTRIBUTION.md`;
- the thin Next.js shell from the template.

## Consequences

- New datasets need no engine work. The cost moves to writing rules, which the build report and Kiro make fast.
- The rule language must be small and fully property-tested: evaluation is total (never throws), deterministic, and handles missing fields as "no match".
- `deck.json` in git makes builds reproducible and keeps Vercel builds offline.
- Adaptive ordering and recommendations are pure functions of session state, so they are deterministic under a seed and testable.

## Open questions

- [ ] Do we need a third action direction (up = "not sure") in the MVP? Proposed: no, the schema allows 2–4 actions, and the apps use 2.
- [ ] Images: hotlink dataset image URLs or self-host? Proposed: self-host a resized copy in `public/cards/`, only where the licence allows. Otherwise emoji or illustration fallbacks, as the PoC does.
