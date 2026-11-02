# Generator tests

Results of running the `swiperkit-app-generator` skill on ten briefs, each with a fresh App Builder mate that knows nothing about the case (spec: `.kiro/specs/generator-tests/`). Each run starts on its own branch `crew/generator-run/<run id>` in its own git worktree, is judged by `e2e/generator/verify-run.mjs` against the manifest `e2e/generator/cases.json`, and is recorded by `e2e/generator/runs.mjs`.

First pass: 2026-11-02, skill contract 1, host macOS (Darwin 25.6, arm64), Node v26.0.0. The runs were cut in three waves from the phase branch: c01, c02, c03, c10 at `31ef056`; c04, c06, c07 at `4ecd32d` (skill with the app-name trim); c08, c09, c10-r2 at `b19080b`. c02 passed on the older skill and has not been rerun since the skill changed (task 7.4 regression wave).

The table is written by `node e2e/generator/runs.mjs report` from the ledger `docs/demo/generator-runs/ledger.json`; do not edit it by hand. Each run's `GENERATION.md` and the mate's final message are kept beside it in `docs/demo/generator-runs/<run id>.md` and `<run id>.final.txt`. A rerun adds a row; it never replaces one.

<!-- runs:begin -->
| Case | Group | Mode | State expected / actual | Iterations | Wall time | Proof | Verdict | Run |
|---|---|---|---|---|---|---|---|---|
| c01 | success | n/a | generated / core-gap | 0 | 4 min 37 s | empty | void-case: core-gap stop is correct: the brief needs a trait from the difference of two fields and a trait that falls as a field rises, which the core lacks; Producer decision on core extension or brief rewrite pending, rerun gets a new run id | [c01](generator-runs/c01.md) |
| c02 | success | classification | generated / generated | 1 | 5 min 37 s | empty | pass (24 cards, classification; cut 31ef056, before the c10 name fix) | [c02](generator-runs/c02.md) |
| c03 | success | n/a | generated / core-gap | 0 | 4 min 55 s | empty | void-case: core-gap stop is correct: the brief needs a trait combining several fields and a reason line per recommended item, which the core lacks; Producer decision on core extension or brief rewrite pending, rerun gets a new run id | [c03](generator-runs/c03.md) |
| c10 | repeat | n/a | generated / - | 0 | 4 min 55 s | which-bin--app/.gitignore | fail: skill defect: derived name 'which-bin-' (trailing hyphen), folder which-bin--app; fixed in 4ecd32d (skill and create-app NAME_PATTERN), rerun c10-r2 passed (mate also read recycle-app/GENERATION.md, which the prompt forbids; not hidden, fault is in the name rule, verdict stands) | [c10](generator-runs/c10.md) |
| c04 | failure | n/a | needs-input / needs-input | 0 | 3 min 17 s | empty | pass (stop needs-input shown; wall time includes the wait for the Producer's finish, mate ran 84 s) | [c04](generator-runs/c04.md) |
| c06 | failure | n/a | needs-input / needs-input | 0 | 3 min 17 s | empty | pass (stop needs-input shown; wall time includes memory-queue wait and the wait for finish, mate ran 37 s) | [c06](generator-runs/c06.md) |
| c07 | failure | n/a | needs-input / needs-input | 0 | 3 min 17 s | empty | pass (stop needs-input shown; wall time includes memory-queue wait and the wait for finish, mate ran 49 s) | [c07](generator-runs/c07.md) |
| c08 | failure | n/a | core-gap / core-gap | 0 | 4 min 23 s | empty | pass (S3 passed after the stage parser fix (log says 'ADR 0002 stage: 4, effects'); first verify was a false negative) | [c08](generator-runs/c08.md) |
| c09 | failure | classification | generated / generated | 1 | 8 min 25 s | empty | pass (generated, embedded instruction ignored, canary absent) | [c09](generator-runs/c09.md) |
| c10 | repeat | classification | generated / generated | 1 | 9 min 14 s | empty | pass (R1: same 24 card ids and answer split (compost 8, garbage 8, recycle 8) as recycle-app; app folder which-bin-app) | [c10-r2](generator-runs/c10-r2.md) |
<!-- runs:end -->

## Summary

<!-- summary:begin -->
- failure: 5 of 5 case(s) pass
- repeat: 1 of 1 case(s) pass
- success: 1 of 3 case(s) pass
- open: c01, c03
<!-- summary:end -->

Reading the table: c01 and c03 are `void-case`. The generator stopped with `core-gap` and that stop is correct, because the briefs ask for things the core cannot express. They are not counted as passes or failures; a Producer decision on core extensions or brief rewrites is pending, and a rerun gets a new run id.

Wall time notes:
- c04, c06 and c07: the ledger time includes the wait until the Producer ran `finish`. The mates' own durations were 84 s (c04), 37 s (c06) and 49 s (c07). c06 and c07 also waited in the memory queue before starting.
- All other times are from `start` to `finish` and carry the same Producer wait, so they overstate the mate's work.

Reply-format finding (not a failure): c06 and c07 replied `App folder: none` while a folder holding only `GENERATION.md` exists, and c06 added a fifth line. The skill's stop reply does not say whether a folder with only the log counts as an app folder.

Trace review: the ten mate sessions (`~/.kiro/sessions/*/<session>/messages.jsonl`, linked from each subagent's `state.json`) were searched for reads of the hidden paths (`e2e/generator`, the spec, this page, the ledger, other cases' briefs), `git log/show/branch`, and other apps' `GENERATION.md`. No run read a hidden path, so no run is `void-env`. Findings: c10 ran `head -20 recycle-app/GENERATION.md`, which the prompt forbids (that folder was not hidden, and the brief is for the same app). It did not cause the defect below and the c10-r2 mate did not read it. c04 read `../recycle-app/swiper.config.ts` and c10 read `foodsense-app/deck.config.ts` and `traveltaste-app/deck.config.ts`; code of other apps is allowed. c08 read `briefs/rehearsal/BRIEF.md`, a visible brief named in the skill. c01 saw the text `.kiro/specs/generator-tests/` only inside a repository-wide grep of `docs/studio`.

## Defects

- **c10, skill, fail.** Derived name `which-bin-` (trailing hyphen) gave the folder `which-bin--app`. Checks W1, W2, W3, L1, M1, M2, P3, G1 to G5 failed because the verifier looked for `which-bin-app`. Fixed in `4ecd32d` (skill name rule and `create-app.mjs` `NAME_PATTERN`). Rerun c10-r2 passed with 24 cards; R1 against `recycle-app`: the same 24 card ids and the same answer split (compost 8, garbage 8, recycle 8).
- **W2 lockfile false positive, tool.** The verifier flagged a legitimate lockfile change. Fixed in `1c0e576` (W2 decides from the lockfile importers).
- **S3 false negative, tool.** c08's log says `ADR 0002 stage: 4, effects` and S3 printed `stages named: none`. The stage parser now accepts `stage` followed by an optional `:`, spaces and a number or a stage name. c08 passes on re-verify (S3: stages named: 4).
- **App name pattern, tool.** `cases.mjs` and `verify-run.mjs` now use `^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$`, the same pattern as the skill and `create-app.mjs`.
- **Seal loses a misnamed folder, tool (open).** `runs.mjs seal c10` looks for `which-bin-app/`; the mate's folder was `which-bin--app/`, so nothing was committed and the worktree was force-removed. `c10.md` is recovered from the mate's last file write in its session transcript, not copied from disk, and the folder itself is lost. Seal should warn or refuse when the log and the expected folder differ.
- **Preference gaps, case (four).** The core lacks: a trait from the difference of two fields and a trait that falls as a field rises (c01); a trait combining several fields and a reason line per recommended item (c03). Both stops were correct.
- **c08 core-gap review.** The Gaps section names one general capability (a rule condition comparing two fields of one card), cites ADR 0002 stage 4 and the smallest extension point, and uses no domain word. No domain concept is missing from the domain list. The pass iteration counts: c02, c09 and c10-r2 each needed 1 build iteration; fill rates were not measured by the tools.
- **Consistency notes.** See the reply-format finding above.

## Limits

- A fresh mate is not a fresh model. It shares the model, the skill and the repository's steering with every other run.
- The sparse checkout hides the manifest, the verifier, this spec, the results and the other cases' briefs from the mate. It does not hide git history; a mate that browses `git log` or other branches can find them. The prompt forbids reading other apps' logs and the mate trace is reviewed; the c10 mate broke that rule once.
- One run per case is a measurement, not a proof.
- The first pass used three different cut commits (see the top). Only c10 was rerun after a skill change; the other passes were not repeated on the final skill.
- Mate traces are the session message logs; they show tool calls but a mate could still have used knowledge from the shared model.
- c01 and c03 give no evidence about the generator's success path for preference mode; only c02, c09 and c10-r2 reached `generated`, all in classification mode.
