# Attribution

## Source

Launch Week requests, original work written for SwiperKit: <https://github.com/llamojha/swiperkit/blob/main/briefs/launch-week/sample.csv>. Author: the SwiperKit project.

## Licence

CC0 1.0 (public domain dedication), <https://creativecommons.org/publicdomain/zero/1.0/>. Attribution line: Original work for SwiperKit, CC0 1.0.

## Retrieved

2026-11-15 (the date the file was written).

## Files

`data/raw/sample.csv` holds the 45 requests. `deck.json` and `deck.report.json` are built from it.

## Changes made

The file is read as is. Fields kept: `id`, `request` (card title), the six amount columns (`accept_` and `deny_` for budget, trust and time), `lesson_accept`, `lesson_deny` and `note` (fallback lesson). No record was dropped by a rule or filter. The deck takes 24 of the 45 requests, picked by a seeded shuffle. No amount or text was changed.

## Own work

The app code, the theme (`theme.css`), the wording in `swiper.config.ts` (prompt, hints, headings and the Haunted variant) and this documentation were made for this project. No third-party image or asset is used.
