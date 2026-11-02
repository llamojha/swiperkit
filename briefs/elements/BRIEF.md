# Brief: Element Match

App id: elementmatch

Input for the `swiperkit-app-generator` skill. Sample: `briefs/elements/sample.csv`.

## Audience

Curious teenagers and adults, and school science classes, in English. No chemistry needed beyond knowing that elements exist.

## Goal

Find the chemical element that suits you. The player swipes through elements for about two minutes, saying which ones they like, and ends with the three elements that fit their taste best, each with a one-line reason.

## Decision

One swipe says **whether you like this element**. It is a matter of taste: no answer is right, and the app never scores the player.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `like` | Like | right | ArrowRight |
| `pass` | Pass | left | ArrowLeft |

Mode: `preference`. Every swipe moves the player's taste on four traits, taken from the numeric columns of the sample. The player never sees the numbers on the card; the card shows the element's name and its short description.

| Trait | What it says about the element | Column |
|---|---|---|
| Heft | How dense it is | `density_g_cm3` |
| Heat | How much heat it takes to melt and to boil it | `melt` and `boil` |
| Grab | How strongly its atoms pull on electrons | `electronegativity_pauling` |
| Weight | How heavy one atom is | `atomic_mass` |

The end screen **recommends**: the elements of the same table that best match what the player liked, best match first, each with a match percentage and one sentence on why (for example, "dense, and hard to melt"). The recommendation draws on every element that has all four traits, not only the ones the player saw.

## Tone

Playful and a little nerdy, like a science teacher who enjoys a good pun but never talks down. Short sentences, everyday words ("heavy", "hot", "gas"), no lecture, no judgement on any choice. English only.

## Dataset

**Periodic-Table-JSON**, by Bowserinator and contributors (file `PeriodicTableCSV.csv`).

- Repository: <https://github.com/Bowserinator/Periodic-Table-JSON>
- Data file used (CSV): <https://raw.githubusercontent.com/Bowserinator/Periodic-Table-JSON/master/PeriodicTableCSV.csv>
- Licence: **Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0)**, <https://creativecommons.org/licenses/by-sa/3.0/>. It allows sharing and adapting for any purpose, including commercial use, with credit, a link to the licence and a note of changes; anything built on the material must be shared under the same licence. The repository's `LICENSE.md` states this licence; the descriptions in the file come from Wikipedia, which uses the same licence.
- Attribution text to use (exact): `Element data from Periodic-Table-JSON by Bowserinator and contributors (https://github.com/Bowserinator/Periodic-Table-JSON), licensed under CC BY-SA 3.0. Descriptions adapted from Wikipedia, licensed under CC BY-SA 3.0.` Add a link to the licence. Say that the data was adapted into a card deck, and that the deck is shared under the same licence.
- Retrieved: 2026-11-02.
- Sample: `briefs/elements/sample.csv`, the whole file as published: 119 records, a header row and comma-separated values, no changes.

### Fields (checked 2026-11-02 on the file, 119 records)

| Field | Type | Meaning |
|---|---|---|
| `number` | integer | Atomic number, 1 to 119, unique. Use as `idField`. |
| `name` | string | Element name (`Hydrogen`). Shown as the card title. |
| `symbol` | string | Chemical symbol (`H`). |
| `summary` | string | Description from Wikipedia, about three sentences. Use as the card description. |
| `category` | string | Family of the element, such as `transition metal`, `noble gas`, `lanthanide`. 15 values; some begin with `unknown,` for elements never studied in bulk. Use it to spread the deck. |
| `phase` | string | `Solid`, `Gas` or `Liquid`. |
| `density_g_cm3` | number | Density in grams per cubic centimetre. Empty for 4 records. |
| `melt`, `boil` | number | Melting and boiling points in kelvin. Empty for 9 and 14 records. |
| `electronegativity_pauling` | number | Pauling scale. Empty for 19 records. |
| `atomic_mass` | number | In atomic mass units. Present in every record. |
| `density`, `density_unit` | number, string | Density in the unit named by `density_unit` (`g/L` for gases, `g/cm3` otherwise). **Do not use**: the units differ between records. |
| `appearance`, `discovered_by`, `named_by`, `molar_heat`, `period`, `group`, `shells`, `electron_configuration`, `electron_affinity`, `ionization_energies`, `block`, `atomic_radii.*` and the position columns | | Not needed. |
| `bohr_model_image`, `bohr_model_3d`, `spectral_img`, `image.url`, `image.title`, `image.attribution` | string | Links to images. **Do not use**: the images are not part of the dataset (no images). |

### Things the generator must handle

- Missing values are empty cells, not zeros. 93 of the 119 elements have all four traits; only those can feed the deck and the recommendation.
- Among the 93 complete elements `density_g_cm3` runs from 0.00009 (a gas) to 22.6 (a dense metal). The spread is wide, so a plain linear scale will crush most elements into one corner; choose the scale ranges with that in mind.
- The `summary` of some elements names the family or a use. It is part of the card, since nothing here has a right answer.
- Names are used as published. The last record is a placeholder name for an element no one has made yet (`Ununennium`); it has no trait values, so it is not a card.
- Most records are metals (83 solids among the 93 complete ones), so the deck should be balanced by `category`, not left to chance.

## Constraints

- Deck of 20 to 30 cards, spread across at least six `category` values, deterministic seed.
- Default card face (title and description). A recommendation result that lists the top elements. No art, no images, no app slots.
- Never show a number, a trait name or a family name as a hint of what to pick on the card face.
- Footer or result copy: "This is a game about taste, not chemistry advice."
- The app must carry the attribution text above in `ATTRIBUTION.md` and in the app.
- English only. No copyrighted images.

## Verification record

| Check | Result |
|---|---|
| Dataset exists and is open | Yes. Public GitHub repository `Bowserinator/Periodic-Table-JSON`; the CSV is generated from the JSON by a script in the repository, as its README says. |
| Licence | `LICENSE.md` in the repository is the human-readable summary of CC BY-SA 3.0 Unported and cites the Wikipedia copy of the legal text; read on 2026-11-02. GitHub's licence detector reports `NOASSERTION` because the file is a summary, not the standard text; the README says "Feel free to use it in your projects" and states that the summaries come from Wikipedia. The deed at <https://creativecommons.org/licenses/by-sa/3.0/> was opened and read the same day. Treat the licence as CC BY-SA 3.0. |
| Personal data | None. The records describe chemical elements. The image links point to third-party hosts and are not used. |
| Fields | As in the table above, read with a CSV parser: 119 records, 43 columns. |
| Verdict | **Keep.** |
