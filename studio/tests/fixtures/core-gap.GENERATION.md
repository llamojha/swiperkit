# Generation log: majormatch

State: core-gap
Base: 31ef056b38af52adcb579e560fe5b53f0feaa2e0   Date: 2026-11-02   Skill contract: 1

Name source: the brief's `App id: majormatch` line.

## Brief

`briefs/college-majors/BRIEF.md`. A preference game: the player swipes real US college majors (love / maybe / pass) and ends with a profile on four traits: Earnings, Job security, Crowd, Pay range. Audience, Decision and Dataset are present. The licence is CC BY 4.0, which allows reuse with attribution.

## Sample

`briefs/college-majors/sample.csv`: 173 records (at least 40), CSV, `Major_code` unique. The numeric columns the traits need (`Median`, `Unemployment_rate`, `Total`, `P25th`, `P75th`) exist. `Total` is empty in one record.

Run stopped after step 1 (Read) and the design check of steps 3 and 5. No app files were created. Nothing was run in steps 2, 4, 6 to 9.

## Decisions

Mode would be `preference` (brief sentence: "It is a matter of taste: no answer is right"; sample columns `Median`, `Unemployment_rate`, `Total`, `P25th`, `P75th`). The config cannot express two of the four traits (see Gaps), so no map, effects or copy were written.

## Build iterations

Not reached.

## Look and words

Not reached.

## Tests

Not reached. Checklist: every box after "Brief read" and "Sample has at least 40 records" is not reached.

## Core untouched

Not reached. No file under `packages/` was edited.

## Gaps

Stop reason: `core-gap` (stop rules 1 and 9: no work-around in a script, no edit under `packages/`).

1. **Trait from the difference of two fields** (ADR 0002 stage 1, map). The brief's "Pay range" trait is how far `P75th` is from `P25th`. A trait weight is `{ field, scale: [min, max] }` over ONE field path (`packages/schema/src/deck-config.ts`, `TraitSourceSchema`), or a constant. The map has no arithmetic across fields, and `data/prepare.mjs` may not add a computed field (stop rule 9). Smallest fix: an optional trait source such as `{ minus: [fieldA, fieldB], scale: [min, max] }`, or a `spread: [lowField, highField]` form.
2. **Trait that rises as a value falls** (ADR 0002 stage 1 trait weights, stage 4 effects). The brief's "Job security" trait is higher when `Unemployment_rate` is lower. `scale` requires `min < max` and clamps to 0..1, so a weight can only rise with the field. An action's `traits` coefficient is one number applied to every trait on the card, so the sign cannot be flipped for one trait. Reading the same weight as "unemployment" would make "I'd study this" raise the wrong trait. Smallest fix: allow a reversed range (`scale: [max, min]`) or an `invert: true` flag on a trait source.

Neither gap needs a domain word in the core. Both are generic: "derive a trait weight from two fields" and "weight that falls as a field rises".

Other notes for the Curator (not blockers): `Total` empty in one record (that record cannot feed Crowd; the map omits the trait there). Majors with `Sample_size` under 30 would be removed with `select.filter` (`Sample_size` `gt` 29). Titles are in capital letters as published. `Men`, `Women` and `ShareWomen` are not mapped, as the brief says.

## Checklist

- [x] Brief read: Audience, Decision and Dataset present; licence allows reuse with attribution
- [x] Sample has at least 40 records (173)
- [x] App name source logged (`App id:` line)
- [ ] ~~all remaining items~~ not reached (stopped with `core-gap`)
- [x] `git diff --stat <base> -- packages/` and `git status --porcelain -- packages/`: no edits were made there
- [x] Nothing was written outside `majormatch-app/`
- [x] Base commit and date recorded
- [x] Final state written: core-gap
