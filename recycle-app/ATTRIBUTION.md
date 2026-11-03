# Attribution

## Source

City of Toronto, **Waste Wizard** (dataset id `waste-wizard-lookup-table`), published by Solid Waste Management Services on Toronto Open Data: <https://open.toronto.ca/dataset/waste-wizard/>. Data file used (JSON): <https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/76ea33f1-31f0-42ea-a295-385fb4d94ea9/resource/274fde37-233c-485d-bc68-8177f0793412/download/2023-11-27-waste-wizard-data-from-towaste-app.json>.

## Licence

Open Government Licence – Toronto, version 1.0: <https://open.toronto.ca/open-data-licence/>. It allows copying, modifying, publishing, adapting and distributing the data for any lawful purpose, including commercial use, with attribution.

Attribution line: `Contains information licensed under the Open Government Licence – Toronto.`

## Retrieved

2026-11-02

## Files

- `data/raw/sample.json`: 54 unmodified records from the City's data file (2206 records).
- `data/records.json`: the same records after `data/prepare.mjs` (see Changes made).
- `deck.json`: the 24 cards the game plays. `deck.report.json`: what was read, filtered out and selected.

## Changes made

- Kept per card: `id`, `item` (the card title) and `instructions` (the explanation shown after the answer). `category` is kept as the answer source and is never shown on the card face.
- `data/prepare.mjs` joins the `instructions` sentences with one space and turns non-breaking spaces into normal spaces. No wording is changed.
- Records whose `category` is not exactly `Blue Bin`, `Green Bin` or `Garbage Bin` are filtered out (the sample has 12: Household Hazardous Waste, Electronic Waste, Oversized Item, Depot, Yard Waste, Not Accepted). The `image`, `popular` and `find_out` fields are not used.
- Answers come from rules over `category`: `Blue Bin` is Recycling, `Green Bin` is Compost, `Garbage Bin` is Garbage.
- 24 cards are chosen with a fixed seed, 8 per answer.

## Own work

The code, the theme, the wording of the game (prompts, labels, result lines) and the build log are this project's own. No third-party image or asset is used; the City's images are not included. The game is based on Toronto's rules: check your local rules too.
