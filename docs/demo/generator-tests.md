# Generator tests

Results of running the `swiperkit-app-generator` skill on ten briefs, each with a fresh App Builder mate that knows nothing about the case (spec: `.kiro/specs/generator-tests/`). Each run starts on its own branch `crew/generator-run/<run id>` in its own git worktree, is judged by `e2e/generator/verify-run.mjs` against the manifest `e2e/generator/cases.json`, and is recorded by `e2e/generator/runs.mjs`.

No run has been made yet. Skill commit, skill contract and date of the first pass are recorded here when it starts.

The table is written by `node e2e/generator/runs.mjs report` from the ledger `docs/demo/generator-runs/ledger.json`; do not edit it by hand. Each run's `GENERATION.md` and the mate's final message are kept beside it in `docs/demo/generator-runs/<run id>.md` and `<run id>.final.txt`. A rerun adds a row; it never replaces one.

<!-- runs:begin -->
| Case | Group | Mode | State expected / actual | Iterations | Wall time | Proof | Verdict | Run |
|---|---|---|---|---|---|---|---|---|
<!-- runs:end -->

## Summary

<!-- summary:begin -->
- open: none
<!-- summary:end -->

## Defects

None yet. One line per failed run: run id, check ids, fix commit, rerun id.

## Limits

- A fresh mate is not a fresh model. It shares the model, the skill and the repository's steering with every other run.
- The sparse checkout hides the manifest, the verifier, this spec, the results and the other cases' briefs from the mate. It does not hide git history; a mate that browses `git log` or other branches can find them. The prompt forbids reading other apps' logs and the mate trace is reviewed.
- One run per case is a measurement, not a proof.
