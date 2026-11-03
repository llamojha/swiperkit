# Brief: Which Bin?

Input for the `swiperkit-app-generator` skill. Sample: `briefs/recycle/sample.json`.

## Audience

Kids (about 8 and up) and the families who sort the household waste with them, in English. No prior knowledge of recycling rules.

## Goal

Make sorting waste at home a quick game: see an everyday object, decide where it goes, learn the real rule in one sentence. A round takes about two minutes.

## Decision

One swipe decides **which bin an object goes in**. The answer is objective: the City publishes a bin for every item.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `recycle` | Recycling | right | ArrowRight |
| `garbage` | Garbage | left | ArrowLeft |
| `compost` | Compost | up | ArrowUp |

Mode: `classification`. The correct answer comes from the record's `category`:

| `category` value | Correct action |
|---|---|
| `Blue Bin` | `recycle` |
| `Green Bin` | `compost` |
| `Garbage Bin` | `garbage` |
| anything else | no answer: the record is not a card (`skip-card`) |

The other categories in the dataset (Household Hazardous Waste, Electronic Waste, Depot, Oversized Item, Yard Waste, Not Accepted, Metal, ...) have no matching action. The sample includes some on purpose (12 of its 54 records). The filter on `category` removes them before the answer rules run, so the deck report counts them as `filteredOut`, not as `no-rule-matched` drops. Titles are used as published (lowercase); the generator does not change their case.

## Tone

Friendly and plain, like a patient neighbour. Short sentences, everyday words ("Recycling", "Compost", "Garbage"), no jargon, no scolding on a wrong answer. English only.

## Dataset

**City of Toronto, Waste Wizard** (dataset id `waste-wizard-lookup-table`).

- Catalogue page: <https://open.toronto.ca/dataset/waste-wizard/>
- Publisher: City of Toronto, Solid Waste Management Services
- Data file used (JSON): <https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/76ea33f1-31f0-42ea-a295-385fb4d94ea9/resource/274fde37-233c-485d-bc68-8177f0793412/download/2023-11-27-waste-wizard-data-from-towaste-app.json>
- Licence: **Open Government Licence – Toronto**, version 1.0, <https://open.toronto.ca/open-data-licence/>. It allows copying, modifying, publishing, adapting and distributing the data for any lawful purpose, including commercial use, with attribution.
- Attribution text to use (exact): `Contains information licensed under the Open Government Licence – Toronto.` Add the dataset name, the URL above and a link to the licence.
- Retrieved: 2026-11-02.
- Sample: `briefs/recycle/sample.json`, 54 unmodified records (a JSON array of objects with the source's own field names).

### Fields (verified 2026-11-02 on the full file, 2206 records)

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable item id, unique (`A0001` ...). Use as `idField`. |
| `item` | string | Item name shown to the player. Lowercase, sometimes with alternatives joined by `/` or a note in parentheses. |
| `category` | string | Disposal stream. The answer. See table above. |
| `instructions` | array of strings | The City's disposal instructions as plain sentences (no HTML in this file). Join them with a space for the explanation. |
| `image` | string | File name of a City image. **Do not use**: the images are not part of the dataset (Req 12.4). |
| `popular` | boolean | Marks 8 items. Not needed. |
| `find_out` | string | Empty in every record. Not needed. |

### Things the generator must handle

- `category` has spelling variants in the full file (`Garbage`, `Oversized item`, `Not accepted`, `Not Accepted ` with a trailing space). The three target values are written exactly as above (`Blue Bin`, `Green Bin`, `Garbage Bin`). In the full file `Garbage Bin` is 783 records, `Blue Bin` 373, `Green Bin` 208; the 2 records with `Garbage` are not target records.
- `instructions` is an array, not a string. Mapping the explanation needs the sentences joined; if `map` cannot read an array, prepare it in `data/prepare.mjs` (allowed: it is app code).
- Some records contain a non-breaking space (U+00A0) in `instructions` (none in the sample). Normalise it to a normal space.
- The explanation often states the bin ("Place this item in the Green Bin."). It is shown only as feedback after the answer, never on the card face.
- Many items read more than one rule ("Place any black plastic in the Garbage Bin. Place this empty item in the Blue Bin."). The `category` is still the main bin; the explanation keeps both sentences.
- Items whose name contains the registered-trademark sign are filtered out (none in the full file today).

## Constraints

- Deck of 20 to 30 cards, balanced across the three answers, deterministic seed.
- Default card face (title and description) and default results. No art, no images, no app slots.
- Never show the bin on the card face.
- Footer or result copy: "Check your local rules too." The data is Toronto's; other cities differ.
- The app must carry the attribution text above in `ATTRIBUTION.md` and in the app.
- English only. No copyrighted images.

## Verification record (task 4.1)

| Check | Result |
|---|---|
| Dataset exists and is open | Yes. Toronto Open Data, `waste-wizard-lookup-table`, `is_retired: false`, portal metadata modified 2026-10-29, data file refreshed 2023-12-12, refresh rate "Quarterly". |
| Licence | `open-government-licence-toronto` on the dataset; text read at <https://open.toronto.ca/open-data-licence/> on 2026-11-02. Reuse with attribution is allowed, commercial use included. |
| Distributions | JSON (947,316 bytes, 2206 records) and XLSX. **No CSV.** |
| Fields | As in the table above. The seven fields are present in every record. |
| Category labels | `Blue Bin` 373, `Green Bin` 208, `Garbage Bin` 783 (target); `HHW` 275, `Oversized Item` 128, `Electronic Waste` 108, `Not Accepted` 99, `Depot` 88, `Yard Waste` 57, `Metal` 53, others under 30 (not target). |
| Verdict | **Keep Toronto Waste Wizard as primary.** No switch to the Wikidata fallback. |

Differences from `design.md` ("Third app"), reported to the Spec Architect:

1. No CSV distribution exists (JSON and XLSX only). The design said "prefer CSV if one exists", so this is allowed. Req 12.3 is still met by a dataset neither other app uses (FoodSense: Open Food Facts; TravelTaste: Wikidata), not by a new reader. The CSV reader is not exercised by the third app.
2. The bin value is `Garbage Bin`, not `Garbage`. The design's `select.filter` and `expected.rules` use `"Garbage"`; they must use `"Garbage Bin"`.
3. `instructions` is an array of plain-text sentences, not an HTML string. Nothing needs stripping; the sentences need joining.
4. The field is `item`, not `title`, and the id is `id`. The design's `map` already reads `id` and `instructions`; `title` must read `item`, and `meta.bin` reads `category`.
