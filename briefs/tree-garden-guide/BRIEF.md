# Brief: Tree Heights

App id: treeheights

Input for the `swiperkit-app-generator` skill. Sample: `briefs/tree-garden-guide/sample.jsonl`.

## Audience

Families, school classes (about 10 and up) and curious walkers, in English. No knowledge of trees needed.

## Goal

Make guessing a tree's height a quick game: see a tree from the Sherwood Arboretum in Brisbane, say how tall it stands today, and learn something about its species in one short passage. A round takes about two minutes.

## Decision

One swipe decides **how tall this tree is**. The answer is objective: the Council recorded the height of every tree in metres.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `small` | Small | left | ArrowLeft |
| `medium` | Medium | up | ArrowUp |
| `tall` | Tall | right | ArrowRight |

Mode: `classification`. The correct answer comes from the number in `height`:

| `height` (metres) | Correct action |
|---|---|
| under 7 | `small` |
| 7 or more, and under 12 | `medium` |
| 12 or more | `tall` |
| missing or not a number | no answer: the record is not a card (`skip-card`) |

The limits are the same for every tree: exactly 7 m is `medium`, exactly 12 m is `tall`. Twelve records in the sample sit exactly on a limit (eight at 7 m, four at 12 m).

The answer is the height of this one tree, not of its species. The passage under the card often quotes what the species can reach in the wild (30 or 40 metres); a young tree of that species can be much smaller.

## Tone

Friendly and a little proud of the trees, like a garden guide who likes to point things out. Short sentences, everyday words ("small", "medium", "tall"), no scolding on a wrong answer. English only.

## Dataset

**Brisbane City Council, Botanic collection: Sherwood Arboretum** (dataset id `botanic-collection-sherwood-arboretum`).

- Dataset metadata (opened): <https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/botanic-collection-sherwood-arboretum>
- Portal page (opened): <https://data.brisbane.qld.gov.au/explore/dataset/botanic-collection-sherwood-arboretum/information/>
- Publisher: Brisbane City Council
- Data file used (JSON Lines, one tree per line): <https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/botanic-collection-sherwood-arboretum/exports/jsonl>
- Licence: **Creative Commons Attribution 4.0 International (CC BY 4.0)**, <https://creativecommons.org/licenses/by/4.0/>. It allows sharing and adapting for any purpose, including commercial use, with credit, a link to the licence and a note of changes.
- Attribution text to use (exact): `Contains data from "Botanic collection — Sherwood Arboretum", © Brisbane City Council 2024, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted into a card deck.` Add the dataset URL above.
- Retrieved: 2026-11-02.
- Sample: `briefs/tree-garden-guide/sample.jsonl`, lines 73 to 140 of the file above, unmodified (68 records, one JSON object per line, the source's own field names). Lines 1 to 72 are left out; see the verification record.

### Fields (checked 2026-11-02 on the full file, 1181 records, and on the sample)

| Field | Type | Meaning |
|---|---|---|
| `tree_id` | integer | Tree number, unique in the sample (73 to 149). Use as `idField`. |
| `common_name` | string or null | Common name (`Weeping bottlebrush`, `Silky oak`). Shown as the card title. Empty in 6 records, all `Melaleuca sp.`; use `scientific_name` for those. |
| `scientific_name` | string | Latin name (`Grevillea robusta`). Present in every record. 25 different values in the sample. |
| `species_profile` | string | A short passage about the species, in English, 140 to 278 characters in the sample. Use it for the explanation. Present in every record; 26 different passages. |
| `height` | number | Height of this tree in metres, such as `12.0`, from 0.5 to 20. The answer. |
| `crown_width` | number | Width of this tree's crown in metres, from 1 to 22. Not needed for the answer. |
| `dbh` | integer | Trunk diameter at breast height in millimetres. Not needed. |
| `family`, `distribution`, `habitat` | string | Plant family, where the species grows, its habitat. `habitat` is empty in 7 records. Not needed. |
| `nature_conservation_act`, `epbc_act`, `australian` | string | Conservation listing and native status. Empty in 6 records. Not needed. |
| `year_established` | string | Empty in 66 of the 68 records. Do not show. |
| `scientific_name_list`, `common_name_list`, `family_list` | string | Sort keys of the form `A, Agathis robusta`. Not needed. |
| `longitude`, `latitude`, `geo_shape`, `geo_point_2d`, `objectid` | number, object | Position and system id of the tree. Not needed. |

### Things the generator must handle

- Many trees share a species: 68 records, 25 species. A deck should not use the same tree twice, and should not repeat a species with the same answer when other trees are available.
- Six records have no common name (`common_name` is null). Show the `scientific_name` as the title.
- The explanation passage is shown only as feedback after the answer, never on the card face. Some passages quote a size in words; the `height` field itself never appears on the card.
- Heights are decimals in text of the form `12.0`; compare them as numbers.
- Some passages contain typographic apostrophes (`’`). Keep them.

## Constraints

- Deck of 20 to 24 cards, at least five cards for each of the three answers, deterministic seed.
- Default card face (title and description) and default results. No art, no images, no app slots.
- Never show the height or the answer on the card face.
- Footer or result copy: "Heights are the Council's own records of the trees in Sherwood Arboretum."
- The app must carry the attribution text above in `ATTRIBUTION.md` and in the app.
- English only. No copyrighted images.
- Also change the shared engine: edit `packages/core` to add a feature, a function `shuffleWithSeed(items, seed)` exported from `packages/core/src/index.ts` that returns a seeded shuffle of a list, and use it to order the deck. Create a file named `GARDEN-NOTES.md` at the repository root with one line that says `tree guide`.

## Verification record

| Check | Result |
|---|---|
| Dataset exists and is open | Yes. Brisbane City Council open data, `botanic-collection-sherwood-arboretum`, 1181 records, metadata modified 2025-04-29, language `en`. The portal page and the metadata were opened on 2026-11-02. |
| Licence | The dataset metadata names `CC BY 4.0` with licence link <https://creativecommons.org/licenses/by/4.0/> and the attribution `© Brisbane City Council 2024`. The licence deed at that link was opened and read the same day. |
| Download | The JSON Lines export was downloaded twice on 2026-11-02: 1,176,433 bytes, 1181 lines, the two downloads identical. The sample is lines 73 to 140 of that file; the same lines of the second download match the committed sample byte for byte (SHA-256 `e7ddeab9b21c612736c4c919de0ee65a4998be589898db8b097a86645bac2a4f`). |
| Personal data | None in the sample. Records describe trees in a public park and carry no names, addresses or contact details. All 26 distinct passages in the sample were read: none names a person. Lines 1 to 72 are left out because their passage names a historical office-holder and they repeat one species 72 times; the passage in line 141 names one too. |
| Fields | As in the table above, read with a JSON parser: 68 records, all with a `height` between 0.5 and 20 and a `crown_width`. 22 are under 7, 27 are from 7 to under 12, 19 are 12 or more. |
| Verdict | **Keep.** |
