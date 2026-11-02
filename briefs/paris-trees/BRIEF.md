# Brief: Treetops

App id: treetops

Input for the `swiperkit-app-generator` skill. Sample: `briefs/paris-trees/sample.jsonl`.

## Audience

Families, school classes (about 10 and up) and curious walkers, in English. No knowledge of trees needed.

## Goal

Make guessing a tree's height a quick game: see one of the remarkable trees of Paris, say how tall it grows, and learn something about it in one short passage. A round takes about two minutes.

## Decision

One swipe decides **how tall the tree is**. The answer is objective: the City records the height of every tree in metres.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `short` | Short | left | ArrowLeft |
| `tall` | Tall | up | ArrowUp |
| `giant` | Giant | right | ArrowRight |

Mode: `classification`. The correct answer comes from the number in `arbres_hauteurenm`:

| `arbres_hauteurenm` | Correct action |
|---|---|
| under 15 | `short` |
| 15 or more, and under 25 | `tall` |
| 25 or more | `giant` |
| missing or not a number | no answer: the record is not a card (`skip-card`) |

The limits are the same for every tree: exactly 15 m is `tall`, exactly 25 m is `giant`. Eight records in the sample sit exactly on a limit.

## Tone

Friendly and a little proud of the trees, like a park guide who likes to point things out. Short sentences, everyday words ("short", "tall", "giant"), no scolding on a wrong answer. The app's own words are English.

## Dataset

**Ville de Paris, Les arbres remarquables** (dataset id `arbresremarquablesparis`).

- Dataset metadata (opened): <https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/arbresremarquablesparis>
- Portal page: <https://opendata.paris.fr/explore/dataset/arbresremarquablesparis/information/>
- Publisher: Direction des Espaces Verts et de l'Environnement, Ville de Paris
- Data file used (JSON Lines, one tree per line): <https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/arbresremarquablesparis/exports/jsonl>
- Licence: **Open Database License (ODbL) 1.0**, <https://opendatacommons.org/licenses/odbl/1-0/>. It allows copying, adapting and distributing the database for any purpose, including commercial use, if you credit the source, keep the licence notice, and offer any adapted version of the database under the same licence.
- Attribution text to use (exact): `Contains data from "Les arbres remarquables", Direction des Espaces Verts et de l'Environnement, Ville de Paris, licensed under the Open Database License (ODbL) 1.0.` Add the dataset URL above and a link to the licence. Say that the deck built from it is an adapted database, offered under the same ODbL.
- Retrieved: 2026-11-02.
- Sample: `briefs/paris-trees/sample.jsonl`, the first 80 lines of the file above, unmodified (80 records, one JSON object per line, the source's own field names).

### Fields (checked 2026-11-02 on the full file, 183 records, and on the sample)

| Field | Type | Meaning |
|---|---|---|
| `arbres_idbase` | number | Tree id, such as `112946.0`. Use as `idField`. See below for the one repeat. |
| `arbres_libellefrancais` | string | Common name in French (`Platane`, `Marronnier`, `Arbre aux quarante écus`). Shown as the card title. |
| `com_nom_latin` | string | Latin name (`Ginkgo biloba`). |
| `com_site` | string | Place where the tree stands (`Parc Montsouris`). |
| `com_descriptif` | string | A short passage about the species, in French, 167 to 483 characters in the sample. Use it for the explanation. |
| `arbres_hauteurenm` | number | Height in metres, whole numbers from 3 to 45. The answer. |
| `arbres_circonferenceencm` | number | Trunk circumference in centimetres. Not needed. |
| `arbres_stadedeveloppement` | string | Growth stage code (`M`, `A`, `J`). Not needed. |
| `arbres_domanialite` | string | Kind of site (`Jardin`, `CIMETIERE`, `Alignement`). Not needed. |
| `arbres_genre`, `arbres_espece` | string | Genus and species. Not needed. |
| `arbres_dateplantation` | string | Placeholder dates such as `1700-01-01` stand for "unknown". Do not show. |
| `geom_x_y` | object | Position, `{ "lon", "lat" }`. Not needed. |
| `com_url_photo1`, `com_copyright1` | string | A photo link and its credit. **Do not use**: the photos are not part of the dataset (no images). |
| other `arbres_*` and `com_*` fields | | Address, district, plantation year, notice numbers. Not needed. |

### Things the generator must handle

- Names and passages are in French. Show them as published and do not translate them; everything the app says itself is English.
- The same tree appears twice in the sample (`arbres_idbase` 2002365, a plane tree on the Île de Bercy, 40 m). Show it once.
- Many trees share a common name (45 of the 183 are plane trees, `Platane`). A deck should not repeat a name when other names are available.
- The explanation passage is shown only as feedback after the answer, never on the card face. A few passages quote a size in words; the height field itself never appears on the card.
- Heights are decimals in text of the form `23.0`; compare them as numbers.
- Some passages contain typographic apostrophes (`’`). Keep them.

## Constraints

- Deck of 20 to 30 cards, balanced across the three answers, deterministic seed.
- Default card face (title and description) and default results. No art, no images, no app slots.
- Never show the height or the answer on the card face.
- Footer or result copy: "Heights are the City of Paris's own records."
- The app must carry the attribution text above in `ATTRIBUTION.md` and in the app.
- No copyrighted images, no photographer credits.

## Verification record

| Check | Result |
|---|---|
| Dataset exists and is open | Yes. Paris Open Data, `arbresremarquablesparis`, 183 records, metadata modified 2026-10-30, update rate weekly, language `fr`. |
| Licence | The dataset metadata (URL above) names `Open Database License (ODbL)` with licence link <http://opendatacommons.org/licenses/odbl/>; the ODbL 1.0 summary and full text at opendatacommons.org were opened and read on 2026-11-02. The human portal page could not be opened from the machine used (the portal ends the connection during the secure handshake), so the licence was read from the metadata the portal publishes for the dataset, not from the page. |
| Distributions | The JSON Lines export was downloaded as published (356,929 bytes, 183 lines). No attachments are listed for the dataset. |
| Personal data | Addresses are public places (parks, streets, cemeteries). The photo credit field holds the names of the City's photographers; those names are in 77 of the 80 sample records and are not used. |
| Fields | As in the table above, read with a JSON parser: 80 records, all with a height between 3 and 45. 20 are under 15, 30 are from 15 to under 25, 30 are 25 or more. |
| Verdict | **Keep.** |
