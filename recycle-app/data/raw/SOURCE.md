# Source of the raw data

`sample.json` is the unmodified file `briefs/recycle/sample.json`: 54 records taken from the City of Toronto Waste Wizard data file (2206 records).

## URL

City of Toronto, Waste Wizard (dataset id `waste-wizard-lookup-table`), catalogue page <https://open.toronto.ca/dataset/waste-wizard/>.

Data file (JSON): <https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/76ea33f1-31f0-42ea-a295-385fb4d94ea9/resource/274fde37-233c-485d-bc68-8177f0793412/download/2023-11-27-waste-wizard-data-from-towaste-app.json>

## Request

A plain HTTP GET of the data file URL above (`node data/fetch.mjs` repeats it and writes the whole file, 2206 records, to `data/raw/waste-wizard.json`). The 54 records in `sample.json` were chosen by the Curator from that file and are not modified.

## Licence

Open Government Licence – Toronto, version 1.0, <https://open.toronto.ca/open-data-licence/>. It allows copying, modifying, publishing, adapting and distributing the data for any lawful purpose, including commercial use, and requires attribution: `Contains information licensed under the Open Government Licence – Toronto.`

## Retrieved

2026-11-02
