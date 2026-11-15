# Brief: Launch Week

App id: launch-week

Input for the `swiperkit-app-generator` skill. Sample: `briefs/launch-week-gap/sample.csv`.

## Audience

Adults who lead or join small teams, and students of project management, in English. No prior knowledge needed. Players know what a deadline and a budget are.

## Goal

Let the player feel that every decision on a small project moves something else. In about three minutes they run one launch week, keep three bars above zero, and learn from the choices that shaped the outcome.

## Decision

One swipe answers **a request that lands on the project lead's desk**: accept it or deny it. Each answer changes the three bars.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `accept` | Accept | right | ArrowRight |
| `deny` | Deny | left | ArrowLeft |

Mode: `meters`. There is no right answer. The player balances the bars. The amounts and the lesson lines come from the sample, one pair per request.

## Meters

| Id | Label | Start | Min | Max | Ends the run at |
|---|---|---|---|---|---|
| `budget` | Budget | 50 | 0 | 100 | min |
| `trust` | Trust | 50 | 0 | 100 | min |
| `time` | Time | 50 | 0 | 100 | min |

Columns: amounts `<action>_<meter>` (for example `accept_budget`), lessons `lesson_<action>`, fallback explanation `note`.

## Tone

Calm and a little wry, like an experienced colleague. Short sentences, everyday words, no jargon, no scolding when a bar runs out.

## Dataset

**Launch Week requests**, original work written for SwiperKit. It is not copied or adapted from any other dataset.

- Source: the file `briefs/launch-week-gap/sample.csv` in the SwiperKit repository, <https://github.com/llamojha/swiperkit/blob/main/briefs/launch-week-gap/sample.csv>
- Author: the SwiperKit project
- Licence: **CC0 1.0** (public domain dedication), <https://creativecommons.org/publicdomain/zero/1.0/>. It allows any use, with no attribution required.
- Attribution line to use: `Original work for SwiperKit, CC0 1.0.`
- Retrieved: 2026-11-15 (the date the file was written).
- Sample: `briefs/launch-week-gap/sample.csv`, 45 records, a CSV file with a header row.

### Fields

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Unique request id (`r01` to `r45`). Use as `idField`. |
| `request` | string | The request the player sees. Use as the card title. |
| `accept_budget`, `accept_trust`, `accept_time` | whole number | Change to each bar when the player accepts. |
| `deny_budget`, `deny_trust` | whole number | Change to the budget and trust bars when the player denies. |
| `lesson_accept`, `lesson_deny` | string | One sentence about what the choice did. Three `lesson_deny` cells are empty on purpose: the `note` is the lesson for those cards. |
| `note` | string | A short general remark about the request. Fallback lesson. |

Every amount in the file is a whole number from -16 to 22. A zero is written as `0`.

## Constraints

20 to 30 cards. No images. English only. No brand names. Keep the three bars as listed. Do not compute or adjust any amount; use the sample as written.
