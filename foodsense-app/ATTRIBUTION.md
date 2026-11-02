# Attribution

## Data source

FoodSense uses product data from [Open Food Facts](https://world.openfoodfacts.org), a collaborative, open food database.

- Database licence: [Open Database Licence (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- Contents licence: [Database Contents Licence (DbCL) 1.0](https://opendatacommons.org/licenses/dbcl/1-0/)
- Retrieved: 2026-11-02
- Request template: `GET https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=code,product_name,brands,lang,categories_tags,pnns_groups_1,nutriscore_grade,nutriments.sugars_100g,nutriments.saturated-fat_100g,nutriments.salt_100g,nutriments.fiber_100g`
- Pinned product codes: `data/sources.json` (35 products, 3 of them deliberately included to be dropped, see Selection)
- Fetch script and notes: `data/fetch.mjs`, `data/raw/SOURCE.md`

Each card links to its Open Food Facts product page (`https://world.openfoodfacts.org/product/{code}`) in its `source.url`.

## Files that contain Open Food Facts data

| File | What it holds |
|---|---|
| `data/raw/off-products.json` | The fetched subset, as returned by the API (selected fields only) |
| `data/records.json` | Subset records joined with the overlay; grade and nutrition values only, no product names or brands |
| `deck.json` | The 20 selected cards with their mapped nutrition fields |

## Changes made

- **Fields kept:** product code, Nutri-Score grade, sugars, saturated fat, salt and fibre per 100 g (per 100 ml for drinks), and the category tags in the raw file only. Product names and brand names are fetched into the raw file for brand checking and are removed before any card is built.
- **Overlay added by the project:** a generic food name, a one-line fact, a one-sentence reason, a topic and an illustration key for each product (`data/overlay.json`). Card titles never use Open Food Facts product names or brands.
- **Expected answers (rules, first match wins):**
  1. Sometimes food: Nutri-Score grade `d` or `e`, or sugars above 22.5 g, saturated fat above 5 g, or salt above 1.5 g per 100 g.
  2. Everyday food: grade `a` or `b` and sugars not above 12.5 g per 100 g.
  3. Anything else is dropped from the deck and never shown with a guessed answer.
  - The "high" thresholds (22.5 g sugars, 5 g saturated fat, 1.5 g salt per 100 g) and the 5 g "medium" sugars band come from the UK Department of Health and Social Care front-of-pack nutrition labelling guidance (2016). The 12.5 g everyday ceiling is this project's own choice. Nutri-Score grades come from Open Food Facts as published.
- **Selection:** 20 cards, 10 per answer, chosen from the 32 decidable products at build time with seed `2026`. Products are de-duplicated by card title and the deck is balanced by expected answer (`deck.report.json` lists the counts and has no warnings). The 20 cards cover 10 topics. Three more products (grade `c` with moderate sugars, saturated fat and salt: baked beans, tomato soup and orange juice) are included on purpose because no rule decides them. The build drops them as `no-rule-matched` (see `deck.report.json`) rather than guess an answer. Retrieval date for all 35 products: 2026-11-02.
- **Images:** no Open Food Facts image is downloaded or shown. All illustrations are original.

## Licence of this project's own work

The derivative database files listed above (`data/raw/off-products.json`, `data/records.json`, `deck.json`) are made available under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The overlay text, the illustrations and the code are the project's own work under the repository licence (MIT, see `LICENSE`).

Open Food Facts is not affiliated with and does not endorse this project. Product and brand names that appear only in the raw file belong to their owners.
