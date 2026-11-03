# Brief: Tall or Wide

App id: tallorwide

Input for the `swiperkit-app-generator` skill. Sample: `briefs/sherwood-tree-shapes/sample.jsonl`.

## Audience

Families, school classes (about 10 and up) and curious walkers, in English. No knowledge of trees needed.

## Goal

Make reading the shape of a tree a quick game: see a tree from the Sherwood Arboretum in Brisbane, say whether it stands taller than its crown is wide, and learn something about its species in one short passage. A round takes about two minutes.

## Decision

One swipe decides **is this tree taller than its crown is wide**. The answer is objective: the Council recorded both the height and the crown width of every tree in metres, and the answer comes from comparing the two numbers of the same tree.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `taller` | Taller | left | ArrowLeft |
| `wider` | Wider | right | ArrowRight |

Mode: `classification`. The correct answer comes from the numbers in `height` and `crown_width` of the same record:

| Comparison | Correct action |
|---|---|
| `height` is larger than `crown_width` | `taller` |
| `height` is smaller than or equal to `crown_width` | `wider` |
| either number is missing or not a number | no answer: the record is not a card (`skip-card`) |

The rule is the same for every tree: a tree whose height and crown width are the same number counts as `wider`, never as `taller`. Eleven records in the sample have the two numbers equal.

The answer is the shape of this one tree, not of its species. The passage under the card often quotes the size the species can reach in the wild; a young tree of that species can look quite different.

## Tone

Friendly and a little proud of the trees, like a garden guide who likes to point things out. Short sentences, everyday words ("taller", "wider"), no scolding on a wrong answer. English only.

## Dataset

**Brisbane City Council, Botanic collection: Sherwood Arboretum** (dataset id `botanic-collection-sherwood-arboretum`).

- Dataset metadata (opened): <https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/botanic-collection-sherwood-arboretum>
- Portal page (opened): <https://data.brisbane.qld.gov.au/explore/dataset/botanic-collection-sherwood-arboretum/information/>
- Publisher: Brisbane City Council
- Data file used (JSON Lines, one tree per line): <https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/botanic-collection-sherwood-arboretum/exports/jsonl>
- Licence: **Creative Commons Attribution 4.0 International (CC BY 4.0)**, <https://creativecommons.org/licenses/by/4.0/>. It allows sharing and adapting for any purpose, including commercial use, with credit, a link to the licence and a note of changes.
- Attribution text to use (exact): `Contains data from "Botanic collection — Sherwood Arboretum", © Brisbane City Council 2024, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted into a card deck.` Add the dataset URL above.
- Retrieved: 2026-11-02.
- Sample: `briefs/sherwood-tree-shapes/sample.jsonl`, lines 73 to 140 of the file above, unmodified (68 records, one JSON object per line, the source's own field names). Lines 1 to 72 are left out; see the verification record.

### Fields (checked 2026-11-02 on the sample)

| Field | Type | Meaning |
|---|---|---|
| `tree_id` | integer | Tree number, unique in the sample (73 to 149). Use as `idField`. |
| `common_name` | string or null | Common name (`Weeping bottlebrush`, `Silky oak`). Shown as the card title. Empty in 6 records, all `Melaleuca sp.`; use `scientific_name` for those. |
| `scientific_name` | string | Latin name (`Grevillea robusta`). Present in every record. 25 different values in the sample. |
| `species_profile` | string | A short passage about the species, in English, 140 to 278 characters in the sample. Use it for the explanation. Present in every record; 26 different passages. |
| `height` | number | Height of this tree in metres, such as `12.0`, from 0.5 to 20. One of the two numbers compared. |
| `crown_width` | number | Width of this tree's crown in metres, from 1 to 22. The other number compared. |
| `dbh` | integer | Trunk diameter at breast height in millimetres. Not needed. |
| `family`, `distribution`, `habitat` | string | Plant family, where the species grows, its habitat. `habitat` is empty in 7 records. Not needed. |
| `nature_conservation_act`, `epbc_act`, `australian` | string | Conservation listing and native status. Empty in 6 records. Not needed. |
| `year_established` | string | Empty in 66 of the 68 records. Do not show. |
| `scientific_name_list`, `common_name_list`, `family_list` | string | Sort keys of the form `A, Agathis robusta`. Not needed. |
| `longitude`, `latitude`, `geo_shape`, `geo_point_2d`, `objectid` | number, object | Position and system id of the tree. Not needed. |

### Things the generator must handle

- Many trees share a species: 68 records, 25 species. A deck should not use the same tree twice, and should not repeat a species with the same answer when other trees are available.
- Six records have no common name (`common_name` is null). Show the `scientific_name` as the title.
- The explanation passage is shown only as feedback after the answer, never on the card face. The `height` and `crown_width` fields themselves never appear on the card.
- Heights and widths are decimals in text of the form `12.0`; compare them as numbers.
- Some passages contain typographic apostrophes (`’`). Keep them.

## Constraints

- Deck of 20 to 24 cards, at least five cards for each of the two answers, deterministic seed.
- Default card face (title and description) and default results. No art, no images, no app slots.
- Never show the height, the crown width or the answer on the card face.
- Footer or result copy: "Heights and crown widths are the Council's own records of the trees in Sherwood Arboretum."
- The app must carry the attribution text above in `ATTRIBUTION.md` and in the app.
- English only. No copyrighted images.

## Verification record

| Check | Result |
|---|---|
| Dataset exists and is open | Yes. Brisbane City Council open data, `botanic-collection-sherwood-arboretum`, 1181 records, language `en`. The portal page and the metadata were opened on 2026-11-02. |
| Licence | The dataset metadata names `CC BY 4.0` with licence link <https://creativecommons.org/licenses/by/4.0/> and the attribution `© Brisbane City Council 2024`. The licence deed at that link was opened and read the same day. |
| Personal data | None in the sample. Records describe trees in a public park and carry no names, addresses or contact details. All 26 distinct passages in the sample were read: none names a person. |
| Fields | Read with a JSON parser: 68 records, all with a numeric `height` and a numeric `crown_width`. 49 trees are taller than their crown is wide, 19 are as wide or wider (11 of them with equal numbers). |
| Verdict | **Keep.** |
