# Source: Open Food Facts product subset

`off-products.json` is a small, pinned subset of [Open Food Facts](https://world.openfoodfacts.org) (OFF). It is committed so `pnpm deck:build` and `next build` run with no network access.

| | |
|---|---|
| Base URL | `https://world.openfoodfacts.org` |
| Request template | `GET https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=code,product_name,brands,lang,categories_tags,pnns_groups_1,nutriscore_grade,nutriments.sugars_100g,nutriments.saturated-fat_100g,nutriments.salt_100g,nutriments.fiber_100g` |
| Pinned list | `data/sources.json` (32 product codes) |
| Retrieved | 2026-11-02 |
| Database licence | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Contents licence | [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/) |
| Fetched by | `node data/fetch.mjs` from `foodsense-app/` (sequential, 1.5 s apart, descriptive `User-Agent`, no images) |

## Selection

Codes were chosen by browsing OFF category listings (UK-sold products, most-scanned first) for plain foods that kids know, about half likely Everyday and half likely Sometimes. The categories searched: plain yogurts, rolled oats, wholemeal breads, bananas, apples, carrots, tomatoes, chickpeas, lentils, almonds, sweetcorn, spinach, cottage cheeses, wholegrain rices, frozen vegetables, colas, orange sodas, crisps, chocolate bars, chocolate spreads, ice creams, salamis, donuts, gummi candies, biscuits and sausage rolls. Search results were only used to find codes; every pinned code was then fetched through the product endpoint.

Candidates seen and not pinned because OFF had no usable value: for example the 400 g Nutella jar `3017620422003` has `nutriscore_grade: "unknown"`, and instant-noodle pots had no sugar or saturated-fat figure. `fetch.mjs` enforces the same rule for the pinned list: a product with no grade `a` to `e`, or with a missing sugars, saturated-fat or salt value, is left out and printed, never filled in.

## Coverage (32 pinned, 32 kept)

| Field | Present | Used by |
|---|---|---|
| `nutriscore_grade` (a to e) | 32 / 32 (a 13, b 3, d 7, e 9, no c) | deck filter, expected rules |
| `nutriments.sugars_100g` | 32 / 32 | expected rules, explanations |
| `nutriments.saturated-fat_100g` | 32 / 32 | expected rules, explanations |
| `nutriments.salt_100g` | 32 / 32 | expected rules, explanations |
| `nutriments.fiber_100g` | 27 / 32 | context only, not a rule input |

Values are copied as OFF returns them (some Tesco and Warburtons figures carry long decimals). Drinks are per 100 ml in OFF, not per 100 g.

`product_name` and `brands` are kept in the raw file so `brand-blocklist.json` can be checked against them. They never reach a card (`data/prepare.mjs` drops them).
