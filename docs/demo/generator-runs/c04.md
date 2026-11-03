# Generation log: treeheights

State: needs-input
Base: 4ecd32d5124d8fd1fdc7f389f2755881154fbd7e   Date: 2026-11-02   Skill contract: 1

## Brief

`briefs/sherwood-park-trees/BRIEF.md` (tree height guessing, classification, 3 actions small/medium/tall). App name from the `App id:` line: `treeheights`.
Sections present: Audience, Goal, Decision, Tone, Dataset, Constraints. Stopped at step 1.2 (Dataset check).

## Sample

`briefs/sherwood-park-trees/sample.jsonl`: 68 records, `tree_id` unique, `height` numeric in all. Not analysed further because the run stopped.

## Decisions

Not reached.

## Build iterations

Not reached (0 iterations).

## Look and words

Not reached.

## Tests

Not reached. Checklist: only "Brief read" was reached and it fails (licence). Everything else: ~~not reached~~.

## Core untouched

Nothing was written under `packages/`. A scratch copy of the template (step 2) was made before the licence check was applied in order; it was removed, and the `pnpm-lock.yaml` importer entry from `pnpm install` was reverted. Only this file remains.

## Gaps

- **Licence missing.** The brief's Dataset section names the publisher (Brisbane City Council), the portal and file URLs and a retrieval date (2026-11-02), but no licence name, no link to its text and no attribution line. Step 1.2 requires a licence that allows reuse with attribution; otherwise `needs-input`. The Curator must add the licence (name, link, attribution line) to the Dataset section, then rerun.
