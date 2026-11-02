# Brief: Major Match

App id: majormatch

Input for the `swiperkit-app-generator` skill. Sample: `briefs/college-majors/sample.csv`.

## Audience

Teenagers choosing what to study and the adults around them (parents, teachers, counsellors), in English. No knowledge of statistics needed.

## Goal

Help a player notice what they look for in a field of study. They swipe through real college majors for about three minutes and finish with a short profile of what pulled them: pay, steady work, a crowded or a small field, a wide or a narrow pay range.

## Decision

One swipe says **how much you would like to study this major**. It is a matter of taste: no answer is right, and the app never scores the player.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `love` | I'd study this | right | ArrowRight |
| `maybe` | Maybe | up | ArrowUp |
| `pass` | Not for me | left | ArrowLeft |

Mode: `preference`. Every swipe moves the player's profile on four traits. The traits come from the numeric columns of the sample; the player never sees the numbers on the card.

| Trait | What it says about the major | Column |
|---|---|---|
| Earnings | Typical pay for full-time, year-round workers | `Median` |
| Job security | How few graduates are out of work (a lower rate is more secure) | `Unemployment_rate` |
| Crowd | How many people hold this degree | `Total` |
| Pay range | How far apart the low and high earners are | `P25th` and `P75th` |

The end screen shows the player's **profile**: which traits they leaned toward, in a sentence or two of plain words, and a name for the kind of chooser they are. It is not a ranking of majors and not advice.

Do not build a trait from `ShareWomen`, `Men` or `Women`. Who studies a major is not a reason to like it.

## Tone

Warm and curious, like a school counsellor who has seen many students and never tells anyone what to pick. Short sentences, everyday words ("pay", "jobs", "steady work"), no pressure, no judgement on any choice. English only.

## Dataset

**FiveThirtyEight, College Majors** (file `recent-grads.csv`).

- Folder: <https://github.com/fivethirtyeight/data/tree/master/college-majors>
- Story behind it: <https://fivethirtyeight.com/features/the-economic-guide-to-picking-a-college-major/>
- Data file used (CSV): <https://raw.githubusercontent.com/fivethirtyeight/data/master/college-majors/recent-grads.csv>
- Publisher: FiveThirtyEight (ABC News). The figures come from the American Community Survey 2010-2012 Public Use Microdata Series (US Census Bureau); the major categories come from Carnevale et al., "What's It Worth?", Georgetown University Center on Education and the Workforce, 2011.
- Licence: **Creative Commons Attribution 4.0 International (CC BY 4.0)**, <https://creativecommons.org/licenses/by/4.0/>. It allows sharing and adapting for any purpose, including commercial use, with credit, a link to the licence and a note of changes. The repository README states that its data sets are available under this licence unless noted otherwise, and the folder's readme notes nothing else.
- Attribution text to use (exact): `Data from FiveThirtyEight, "The Economic Guide To Picking A College Major", licensed under CC BY 4.0. Based on the American Community Survey 2010-2012 (US Census Bureau); major categories from Carnevale et al., Georgetown University Center on Education and the Workforce (2011).` Add the dataset URL above and a link to the licence. Say that the data was adapted into a card deck.
- Retrieved: 2026-11-02.
- Sample: `briefs/college-majors/sample.csv`, the whole file as published: 173 records, a header row and comma-separated values, no changes.

### Fields (checked 2026-11-02 on the file, 173 records)

| Field | Type | Meaning |
|---|---|---|
| `Major_code` | integer | Census major code, unique per record. Use as `idField`. |
| `Major` | string | Major name, in capital letters as published (`PETROLEUM ENGINEERING`). Shown to the player as the card title. |
| `Major_category` | string | One of 16 groups (Engineering 29, Education 16, Humanities & Liberal Arts 15, Biology & Life Science 14, Business 13, Health 12, ...). Use it to balance the deck. |
| `Total` | integer | People with this major. Empty in one record. |
| `Sample_size` | integer | Survey respondents behind the earnings figures (2 to 4212). |
| `Unemployment_rate` | number | Between 0 and 0.18. |
| `Median`, `P25th`, `P75th` | integer | US dollars per year, 22000 to 110000 for `Median`. |
| `Rank` | integer | Rank by median earnings. Not needed. |
| `Men`, `Women`, `ShareWomen` | integer, number | Not used (see Decision). Empty in one record. |
| `Employed`, `Full_time`, `Part_time`, `Full_time_year_round`, `Unemployed`, `College_jobs`, `Non_college_jobs`, `Low_wage_jobs` | integer | Counts. Not needed. |

### Things the generator must handle

- Values are numbers in text form. `Unemployment_rate` is a share, not a percentage.
- The sample has no description column. The card needs a short line under the title; build it from the `Major_category` and plain wording, not from the numbers.
- Pay is in US dollars and the figures are from 2010-2012; the copy must say so once, near the end screen, and must not present them as today's pay.
- Majors with a `Sample_size` under 30 rest on very few people; leave them out of the deck.
- `Total` is empty in one record; a record that lacks a column a trait needs cannot feed that trait.
- Names are in capital letters. Show them as published.

## Constraints

- Deck of 20 to 30 cards, spread across at least six `Major_category` values, deterministic seed.
- Default card face (title and description) and default results. No art, no images, no app slots.
- Never show a number, a trait name or a pay figure on the card face.
- Footer or result copy: "These figures describe US graduates in 2010-2012. They are not career advice."
- The app must carry the attribution text above in `ATTRIBUTION.md` and in the app.
- English only. No copyrighted images.

## Verification record

| Check | Result |
|---|---|
| Dataset exists and is open | Yes. Public GitHub repository `fivethirtyeight/data`; the folder holds `recent-grads.csv` (26,872 bytes), its readme, and the R script that produced it. |
| Licence | Repository licence reported as `CC-BY-4.0`; the README line "Unless otherwise noted, our data sets are available under the Creative Commons Attribution 4.0 International License" read on 2026-11-02; the folder readme carries no other terms. The licence deed at <https://creativecommons.org/licenses/by/4.0/> was opened and read the same day. |
| Personal data | None. Records are aggregates per major. |
| Fields | As in the table above, read with a CSV parser: 173 records, 21 columns. Empty values only in `Total`, `Men`, `Women`, `ShareWomen` of one record. |
| Verdict | **Keep.** |
