# Attribution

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
| `deck.json` | The 24 selected cards and the 16-item catalog, built by `pnpm deck:build` |
| `deck.report.json` | Build counts: 30 candidates read, 24 selected, 16 catalog items, no drops, no warnings |

## Changes made

- **Fields kept:** English label, English description, instance-of ids and labels, current country, coordinates and the English Wikivoyage sitelink title. Nothing else is stored. No image is downloaded.
- **Class table (editorial):** `data/traits-by-class.json` maps each of the 111 Wikidata classes found in the subset to default trait weights from 0 to 3 for the six traits. A class that says nothing about travel taste, such as "sovereign state", has no weights. An item's default weight for a trait is the highest value among its classes.
- **Overrides (editorial):** 14 card items and all 16 destinations have weights set in `data/overlay.json`, each with a one-line reason. The usual reasons are that a class names what a place is, not why people go (for example, a street class says nothing about its nightlife), or that a generic city class gives every city the same mix.
- **Country display:** the card kicker shows Wikidata's current country. Two cards override it for display (`Q24777` shows the three countries the route crosses, `Q3124270` shows Hong Kong) because Wikidata lists a single country.
- **Original text:** every card's experience title, short name, kind, one-line description and illustration key, and every destination's "why" line, are written by this project. No hotel, airline, tour-operator or brand name is used in them.
- **Scaling:** `deck.config.ts` divides each editorial weight (0 to 3) by 3, so a card or destination carries trait weights of 0.3333, 0.6667 or 1. A weight of 0 leaves the trait out.
- **Selection:** 24 of the 30 candidate cards, 4 for each of the six lead traits, chosen at build time with seed 1031 (`select.balanceBy: meta.lead`, no duplicate titles). Six candidates are not in the deck: Mount Kilimanjaro (`Q7296`), Hagia Sophia (`Q12506`), La Boqueria (`Q1334899`), Lofoten (`Q186822`), Khaosan Road (`Q1203550`) and the Dead Sea (`Q23883`).
- **Catalog:** all 16 destinations are kept, unchanged apart from the weight scaling, so the results screen can recommend from them.
- **Card kicker:** built from the country and the kind, for example "Turkey · A slow day".
- **Images:** no Wikimedia Commons or other image is downloaded or shown. All illustrations are original.

## Items and sources

Every card links to its Wikidata item and every destination to its Wikivoyage article through `source.url` in `deck.json`. Item facts (name, country, classes) are CC0 Wikidata data. The card titles, one-line descriptions and trait weights are the project's own. Wikivoyage supplies only the article link of each destination.

### Cards in the deck (24)

| Lead trait | Place | Wikidata item |
|---|---|---|
| adventure | Matterhorn | [Q1374](https://www.wikidata.org/wiki/Q1374) |
| adventure | Tour du Mont-Blanc | [Q24777](https://www.wikidata.org/wiki/Q24777) |
| adventure | Annapurna Circuit | [Q381683](https://www.wikidata.org/wiki/Q381683) |
| adventure | Inca Trail to Machu Picchu | [Q6014019](https://www.wikidata.org/wiki/Q6014019) |
| culture | Acropolis of Athens | [Q131013](https://www.wikidata.org/wiki/Q131013) |
| culture | Louvre Museum | [Q19675](https://www.wikidata.org/wiki/Q19675) |
| culture | Alhambra | [Q47476](https://www.wikidata.org/wiki/Q47476) |
| culture | Uffizi Gallery | [Q51252](https://www.wikidata.org/wiki/Q51252) |
| food | Pike Place Market | [Q1373418](https://www.wikidata.org/wiki/Q1373418) |
| food | Jemaa el-Fnaa | [Q258348](https://www.wikidata.org/wiki/Q258348) |
| food | Naschmarkt | [Q417645](https://www.wikidata.org/wiki/Q417645) |
| food | Borough Market | [Q894072](https://www.wikidata.org/wiki/Q894072) |
| nature | Plitvice Lakes National Park | [Q189849](https://www.wikidata.org/wiki/Q189849) |
| nature | Ha Long Bay | [Q190128](https://www.wikidata.org/wiki/Q190128) |
| nature | Banff National Park | [Q41858](https://www.wikidata.org/wiki/Q41858) |
| nature | Torres del Paine National Park | [Q901646](https://www.wikidata.org/wiki/Q901646) |
| nightlife | Lan Kwai Fong | [Q3124270](https://www.wikidata.org/wiki/Q3124270) |
| nightlife | Reeperbahn | [Q3976](https://www.wikidata.org/wiki/Q3976) |
| nightlife | Frenchmen Street | [Q5502736](https://www.wikidata.org/wiki/Q5502736) |
| nightlife | Beale Street | [Q812917](https://www.wikidata.org/wiki/Q812917) |
| relaxation | Pamukkale | [Q105893254](https://www.wikidata.org/wiki/Q105893254) |
| relaxation | Lake Como | [Q15523](https://www.wikidata.org/wiki/Q15523) |
| relaxation | Széchenyi thermal bath | [Q194783](https://www.wikidata.org/wiki/Q194783) |
| relaxation | Hakone | [Q671040](https://www.wikidata.org/wiki/Q671040) |

### Destinations in the catalog (16)

| Destination | Wikidata item | Wikivoyage article (CC BY-SA 4.0) |
|---|---|---|
| Marrakech | [Q101625](https://www.wikidata.org/wiki/Q101625) | [Marrakech](https://en.wikivoyage.org/wiki/Marrakech) |
| Oaxaca de Juárez | [Q131429](https://www.wikidata.org/wiki/Q131429) | [Oaxaca_(city)](https://en.wikivoyage.org/wiki/Oaxaca_(city)) |
| Bangkok | [Q1861](https://www.wikidata.org/wiki/Q1861) | [Bangkok](https://en.wikivoyage.org/wiki/Bangkok) |
| Iceland | [Q189](https://www.wikidata.org/wiki/Q189) | [Iceland](https://en.wikivoyage.org/wiki/Iceland) |
| Bologna | [Q1891](https://www.wikidata.org/wiki/Q1891) | [Bologna](https://en.wikivoyage.org/wiki/Bologna) |
| Florence | [Q2044](https://www.wikidata.org/wiki/Q2044) | [Florence](https://en.wikivoyage.org/wiki/Florence) |
| Ubud | [Q210654](https://www.wikidata.org/wiki/Q210654) | [Ubud](https://en.wikivoyage.org/wiki/Ubud) |
| Madeira | [Q26253](https://www.wikidata.org/wiki/Q26253) | [Madeira](https://en.wikivoyage.org/wiki/Madeira) |
| Kyoto | [Q34600](https://www.wikidata.org/wiki/Q34600) | [Kyoto](https://en.wikivoyage.org/wiki/Kyoto) |
| Istanbul | [Q406](https://www.wikidata.org/wiki/Q406) | [Istanbul](https://en.wikivoyage.org/wiki/Istanbul) |
| Chiang Mai | [Q52028](https://www.wikidata.org/wiki/Q52028) | [Chiang_Mai](https://en.wikivoyage.org/wiki/Chiang_Mai) |
| Cusco | [Q5582862](https://www.wikidata.org/wiki/Q5582862) | [Cuzco](https://en.wikivoyage.org/wiki/Cuzco) |
| Lisbon | [Q597](https://www.wikidata.org/wiki/Q597) | [Lisbon](https://en.wikivoyage.org/wiki/Lisbon) |
| Queenstown | [Q613602](https://www.wikidata.org/wiki/Q613602) | [Queenstown_(New_Zealand)](https://en.wikivoyage.org/wiki/Queenstown_(New_Zealand)) |
| Berlin | [Q64](https://www.wikidata.org/wiki/Q64) | [Berlin](https://en.wikivoyage.org/wiki/Berlin) |
| Tbilisi | [Q994](https://www.wikidata.org/wiki/Q994) | [Tbilisi](https://en.wikivoyage.org/wiki/Tbilisi) |

## Editorial trait weights

The trait weights are the project's own editorial judgement, not data from Wikidata. Wikidata has no "adventure" or "nightlife" values. The weights decide which travel traits a place moves and how strongly, and so which destinations are recommended. The results screen says so.

## Licence of this project's own work

The Wikidata-derived files (`data/raw/wikidata.json`, `data/records.json`, `data/destinations.json`, `deck.json`) contain CC0 data plus the project's own text and weights, and are made available under CC0 1.0 where they reproduce Wikidata, and under the repository licence (MIT, see `LICENSE`) for the project's additions. The overlay text, the illustrations and the code are the project's own work under the repository licence (MIT, see `LICENSE`).
