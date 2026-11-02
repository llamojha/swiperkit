# Attribution

> Draft from task 2.6. Task 3.6 completes "Changes made" once the deck is built (final selection, seed, report numbers).

## Data sources

TravelTaste uses place data from [Wikidata](https://www.wikidata.org) and links each recommended destination to its [Wikivoyage](https://en.wikivoyage.org) travel guide article.

| Source | What we use | Licence |
|---|---|---|
| [Wikidata](https://www.wikidata.org) | English label, description, instance-of classes, country, coordinates and the Wikivoyage sitelink of 46 pinned items | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Wikivoyage](https://en.wikivoyage.org) | Only the article title and link of each of the 16 destinations. No Wikivoyage text is copied into the app. | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

- Retrieved: 2026-11-02
- Request templates:
  - `GET https://www.wikidata.org/wiki/Special:EntityData/{QID}.json`
  - `GET https://www.wikidata.org/w/api.php?action=wbgetentities&ids={QIDs}&props=labels&languages=en&format=json`
- Pinned items: `data/sources.json` (30 card items, 16 destinations)
- Fetch script and notes: `data/fetch.mjs`, `data/raw/SOURCE.md`

Each card links to its Wikidata item (`https://www.wikidata.org/wiki/{QID}`) and each destination links to its Wikivoyage article, in its `source.url`. Destination links are `https://en.wikivoyage.org/wiki/{article}`; the article names are the English Wikivoyage sitelinks recorded by Wikidata.

Wikidata structured data is CC0, so no credit is required; we give it anyway. Wikivoyage articles are CC BY-SA 4.0. Because no article text is reproduced, that licence's share-alike condition does not apply to the app's text. If a Wikivoyage sentence is ever quoted, the item is marked here with the article name and link, "CC BY-SA 4.0" and a note that changes were made, and the quoted text stays under that licence.

## Files that contain source data

| File | What it holds |
|---|---|
| `data/raw/wikidata.json` | The fetched subset (selected fields only), CC0 |
| `data/records.json` | 30 candidate cards: Wikidata label as `place`, country, project-written text, editorial weights, Wikidata link |
| `data/destinations.json` | 16 catalog items: Wikidata label as title, project-written `why` line, editorial weights, Wikivoyage link |
| `deck.json` | The 24 selected cards with the catalog (added with task 3.4) |

## Changes made

- **Fields kept:** English label, English description, instance-of ids and labels, current country, coordinates and the English Wikivoyage sitelink title. Nothing else is stored. No image is downloaded.
- **Class table (editorial):** `data/traits-by-class.json` maps each of the 111 Wikidata classes found in the subset to default trait weights from 0 to 3 for the six traits. A class that says nothing about travel taste, such as "sovereign state", has no weights. An item's default weight for a trait is the highest value among its classes.
- **Overrides (editorial):** 14 card items and all 16 destinations have weights set in `data/overlay.json`, each with a one-line reason. The usual reasons are that a class names what a place is, not why people go (for example, a street class says nothing about its nightlife), or that a generic city class gives every city the same mix.
- **Country display:** the card kicker shows Wikidata's current country. Two cards override it for display (`Q24777` shows the three countries the route crosses, `Q3124270` shows Hong Kong) because Wikidata lists a single country.
- **Original text:** every card's experience title, short name, kind, one-line description and illustration key, and every destination's "why" line, are written by this project. No hotel, airline, tour-operator or brand name is used in them.
- **Selection:** 24 cards, 4 per lead trait, chosen at build time from the 30 candidates with a fixed seed. Seed and report numbers are filled in by task 3.6.
- **Images:** no Wikimedia Commons or other image is downloaded or shown. All illustrations are original.

## Editorial trait weights

The trait weights are the project's own editorial judgement, not data from Wikidata. Wikidata has no "adventure" or "nightlife" values. The weights decide which travel traits a place moves and how strongly, and so which destinations are recommended. The results screen says so.

## Licence of this project's own work

The Wikidata-derived files (`data/raw/wikidata.json`, `data/records.json`, `data/destinations.json`, `deck.json`) contain CC0 data plus the project's own text and weights, and are made available under CC0 1.0 where they reproduce Wikidata, and under the repository licence (MIT, see `LICENSE`) for the project's additions. The overlay text, the illustrations and the code are the project's own work under the repository licence (MIT, see `LICENSE`).
