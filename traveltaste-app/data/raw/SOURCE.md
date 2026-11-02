# Source: Wikidata item subset

`wikidata.json` is a small, pinned subset of [Wikidata](https://www.wikidata.org). It is committed so `pnpm deck:build` and `next build` run with no network access.

| | |
|---|---|
| Entity endpoint | `GET https://www.wikidata.org/wiki/Special:EntityData/{QID}.json` |
| Label endpoint | `GET https://www.wikidata.org/w/api.php?action=wbgetentities&ids={QIDs}&props=labels&languages=en&format=json` (one batched call per 50 class and country ids) |
| Pinned list | `data/sources.json` (30 card items, 16 destinations) |
| Retrieved | 2026-11-02 |
| Licence | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (Wikidata structured data) |
| Fetched by | `node data/fetch.mjs` from `traveltaste-app/` (sequential, 1.5 s apart, descriptive `User-Agent` with a contact URL, no API key, no images) |

## Fields kept

English label, English description, instance-of (P31) ids with English labels, country (P17) id and label, coordinates (P625) and the English Wikivoyage sitelink title. For P17 the script skips deprecated claims and claims with an end time (P582), so a city is not reported in a country that no longer exists, and it takes the first current claim.

Nothing else is stored. No Wikivoyage or Wikipedia article text is fetched, and no image is downloaded. The Wikivoyage sitelink title is only used to build the article link (`https://en.wikivoyage.org/wiki/{title}`).

## Selection

Items were chosen by hand to give about five candidate cards for each of the six lead traits (adventure, culture, food, nature, nightlife, relaxation), so the deck build can keep 4 per lead trait. Destinations were chosen to spread the six traits and each has an English Wikivoyage article. QIDs were found with the Wikidata `wbsearchentities` search and then fetched through the entity endpoint; only the entity data was used. The deck is not meant to be a ranking of places.

`fetch.mjs` enforces the same rule for the pinned list: a card without an English label or instance-of value, or a destination without an English Wikivoyage sitelink, is left out and printed, never filled in. In this run all 46 pinned items were kept.

## Coverage (46 pinned, 46 kept)

| Field | Present | Used by |
|---|---|---|
| English label | 46 / 46 | `place` on cards, destination title |
| Instance-of (P31) | 46 / 46 (111 distinct classes) | default trait weights through `data/traits-by-class.json` |
| Country (P17, current) | 46 / 46 | card kicker (two cards override it for display) |
| English Wikivoyage sitelink | 16 / 16 destinations | destination article link |
| Coordinates (P625) | kept, not used by the game | context only |

## Not Wikidata data

Trait weights are not in Wikidata. They come from `data/traits-by-class.json` and `data/overlay.json` and are the project's editorial judgement. See `ATTRIBUTION.md`.
