# Brief: Instrument Families

Rehearsal brief for the `swiperkit-app-generator` skill. Run it in a scratch worktree; it must not overwrite `recycle-app/`. Sample: `briefs/rehearsal/sample.json`.

## Audience

Curious teenagers and adults, and school music classes, in English. No music theory needed.

## Goal

Learn which family a well-known musical instrument belongs to by playing a short quick-fire round.

## Decision

One swipe decides **how the instrument makes its sound**. The answer is objective and comes from the Hornbostel–Sachs code in `hs`, whose first digit is the top-level class.

| Action id | Label | Direction | Key | Correct when `hs` starts with |
|---|---|---|---|---|
| `strings` | Strings | left | ArrowLeft | `3` (chordophone) |
| `wind` | Wind | right | ArrowRight | `4` (aerophone) |
| `percussion` | Percussion | up | ArrowUp | `1` (idiophone) or `2` (membranophone) |

Mode: `classification`. Records whose `hs` starts with `5` (electrophones: synthesizer, theremin, electric guitar, Hammond organ) have no matching action and are not cards, so the deck report shows drops.

The filter language has no "starts with" test, so the rules cannot read the first digit directly. The generator should list the exact `hs` values from the sample under `in`, or use a custom function and justify it in the generation log. This is deliberate: the rehearsal shows how the generator copes with a rule the language cannot say directly.

## Tone

Light and encouraging, like a quiz show host who likes the topic. Short sentences. English only.

## Dataset

**Wikidata**, instruments with a Hornbostel–Sachs classification (property P1762), English labels.

- Query service: <https://query.wikidata.org/sparql>
- Query used (SPARQL):

  ```text
  SELECT ?item ?itemLabel ?itemDescription ?hs WHERE {
    ?item wdt:P1762 ?hs; wikibase:sitelinks ?sl. FILTER(?sl > 20)
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } ORDER BY DESC(?sl) LIMIT 150
  ```

- Licence: **CC0 1.0** (public domain dedication). Wikidata data is CC0: <https://www.wikidata.org/wiki/Wikidata:Licensing>, <https://creativecommons.org/publicdomain/zero/1.0/>. Attribution is not required; credit "Wikidata" anyway, with the retrieval date.
- Retrieved: 2026-11-02.
- Sample: `briefs/rehearsal/sample.json`, 46 records, a JSON array of objects. Field names are the SPARQL variable names. From the 150 rows returned, only items with one `hs` value, an English description and a real instrument label were considered (131 rows); the 46 in the sample are a hand-picked subset of those, unmodified.

### Fields

| Field | Meaning |
|---|---|
| `item` | Wikidata entity URI (`http://www.wikidata.org/entity/Q…`). Use as `idField`. |
| `itemLabel` | Instrument name. Use as the card title. |
| `itemDescription` | Short English description from Wikidata. Often names the family ("bowed string instrument"), so **do not show it on the card face**; it may be used in the explanation. |
| `hs` | Hornbostel–Sachs code, a string such as `321.322-71`. |

## Constraints

- Deck of 20 to 30 cards, balanced across the three answers, deterministic seed.
- Default card face and results. No images, no app slots.
- Never show the family on the card face.
- `ATTRIBUTION.md` names Wikidata, the CC0 licence link, the retrieval date and the query.
- English only.
