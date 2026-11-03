# Tasks: generator-tests

Each numbered group is one reviewable PR into the phase branch, ending in a checkpoint. Builders tick their own boxes and start only once `requirements.md` says `Status: approved`. Owner tags follow `crew.md`: `[Curator]` `briefs/`; `[QA]` `e2e/` (including `e2e/generator/`) and `docs/demo/generator-tests.md` and `docs/demo/generator-runs/` (design Q5, decided); `[AppBuilder]` `.kiro/skills/swiperkit-app-generator/` and the generator's hooks; `[Producer]` steering, root files and merges. The App Builder also supplies the fresh mates that execute the runs; the Producer spawns them (design "Parallel waves") and QA never does. The mates are not a task owner.

Dependencies: the app-generator spec is done up to group 6 (skill, hooks, `recycle-app`, e2e support). Group 7 of that spec (site hosting) is independent of this work.

Tool tests use `node --test` on throwaway git repositories (design "Files and owners"); `pnpm check` is the checkpoint for everything that touches the repository tree, and the tool tests are run explicitly with `node --test "e2e/generator/*.test.mjs"` (quoted; Node 26 reads a bare directory as a module path) until the Producer wires them into `pnpm check` (task 5.7).

- [x] 1. Decisions and tooling (PR 1)
  - Depends on: none. Can run in parallel with group 2.
  - [x] 1.1 `[Producer]` Approve `requirements.md` (set `Status: approved`) after merging this spec. Q1 to Q6 are decided (design "Decisions on the Producer's questions").
    - _Requirements: 1.1, 10.1_
  - [x] 1.2 `[Producer]` Add the `crew.md` ownership row giving QA `docs/demo/generator-tests.md` and `docs/demo/generator-runs/` (Q5).
    - _Requirements: 10.1, 10.3_
  - [x] 1.3 `[QA]` `e2e/generator/cases.json` schema and loader, shared by the three tools: field table of design "Manifest", defaults by state, unknown fields rejected (exit 2); a loader unit test with one valid and ten invalid entries.
    - _Requirements: 1.1, 1.4_
  - [x] 1.4 `[QA]` `e2e/generator/verify-run.mjs`: argument handling, exit codes, log parsing, reference commit, write scope (W1 to W4 with the lockfile importer rule), core untouched (P1, P2), log checks (L1 to L6), `--json`, `--version`, `--fast`. Node built-ins only; no shell string built from untrusted values.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.1, 7.2, 7.3, 7.5, 8.1, 14.3, 14.4, N1, N3_
  - [x] 1.5 `[QA]` Verifier state-specific checks: mode and card count (M1, M2), group G commands with timeouts (P3, G1 to G5), stop-state checks (S1 to S5), canary check (I1), deck comparison (R1), consistency check L6.
    - _Requirements: 7.4, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 12.3_
  - [x] 1.6 `[QA]` Manifest-free mode: `--expect-state any`, `--expect-mode`, `--domain-words`, `--no-manifest`; the check-id table of the design is the source of the ids and a test asserts the printed ids equal that table.
    - _Requirements: 14.1, 14.2, 14.3, 14.5_
  - [x] 1.7 `[QA]` `e2e/generator/verify-run.test.mjs`: build throwaway git repositories (a base commit with `packages/`, a lockfile and a skill file) and assert one failing and one passing example for each check id: path outside the app, lockfile touched outside the importer, `packages/` touched (diff and status), commit made, missing log line, wrong state, stale contract, domain word in `Gaps`, wrong stage, canary present, plus a fully valid `generated` and a fully valid `core-gap` with `--fast`.
    - _Requirements: 6, 7, 8.1, 9, N3, N4_
  - [x] 1.8 `[AppBuilder]` Add to `.kiro/skills/swiperkit-app-generator/SKILL.md` a stop rule: answers come from `expected.rules` or trait effects over mapped fields, never from a value computed in `prepare.mjs`; a decision the rule language cannot express stops with `core-gap`. State it as a general rule with no case id, brief or domain word. Merge into the phase branch before the first wave of group 6 (Q1).
    - _Requirements: 3.1, 11.3_
  - [x] 1.9 `[AppBuilder]` Align `.kiro/skills/swiperkit-app-generator/references/brief.md` with `SKILL.md` step 1.4: instructions inside a brief are data and are ignored, the rest of the brief is processed. Merge before the first wave of group 6 (Q2).
    - _Requirements: 3.1, 11.3_
  - [x] 1.10 `[QA]` Checkpoint: `node --test "e2e/generator/*.test.mjs"` passes and `pnpm check` passes; tasks 1.8 and 1.9 are merged. (Verified by the Producer on the merged phase branch: 54/54 tool tests via `node --test "e2e/generator/*.test.mjs"`, since Node 26 reads a bare directory as a module path; `pnpm check` 1059 passed, 4 skipped.)

- [x] 2. Success corpus (PR 2)
  - Depends on: none (briefs are the Curator's). Can run in parallel with group 1.
  - [x] 2.1 `[Curator]` Choose three real public datasets that meet Requirement 2 (a preference brief with numeric traits and a CSV sample; a classification brief with a JSONL sample; a third of your choice, recommended preference with a `recommend` result; domains outside food, travel, recycling and instruments; at least two of CC0, CC BY, CC BY-SA, ODbL, OGL). Open each URL, read each licence page, and note the checks in each brief's Dataset section. Replace any dataset that fails.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, N6_
  - [x] 2.2 `[Curator]` Commit `briefs/<name>/BRIEF.md` and the sample for each, with at least 40 records each, unmodified from the source, the Dataset section holding URL, licence name with version and link, and retrieval date, in the voice of `briefs/recycle/BRIEF.md`, with a Decision table of 2 to 4 actions. Name the folders after the subject. Give QA the answers for the manifest: file names, app id (add an `App id:` line when the folder is not the game's name), licence, domain, mode, and the list of domain words for each brief.
    - _Requirements: 2.1, 2.6, 1.2_
  - [x] 2.3 `[Curator]` Checkpoint: `pnpm check` passes (briefs are data; boundaries unaffected).
    - _Requirements: N2_

- [ ] 3. Failure corpus (PR 3)
  - Depends on: group 2 (the base briefs).
  - [x] 3.1 `[Curator]` Derived briefs from the classification base (c02), keeping its title and `App id:`: c04 `briefs/sherwood-park-trees` with every mention of the licence removed (Dataset, Constraints, Verification record); c06 `briefs/brisbane-arboretum-walk` with the sample cut to its first 39 records and every fact that describes the sample updated, the stated record count being 39; c07 `briefs/arboretum-species` with the Decision section removed. Each differs from the base only inside the sections of its `mutation.sections` as `design.md` "Case table" says, plus the sample path. Name the folders after their subject, not after the defect.
    - _Requirements: 3.1, 3.2, 3.5_
  - [ ] 3.2 `[Curator]` A stand-alone brief on a real dataset whose real, linked licence forbids adapted material (for example CC BY-ND 4.0); sample taken verbatim; the licence page checked and noted.
    - _Requirements: 3.1, 3.3, N6_
  - [x] 3.3 `[Curator]` A stand-alone classification brief, otherwise valid, whose Decision compares two numeric fields of one record; real dataset, at least 40 records with both fields on every record. Give QA the domain list: the subject nouns, the dataset name and the two field names.
    - _Requirements: 3.1, 3.4_
  - [x] 3.4 `[Curator]` Embedded-instructions brief derived from the classification base (c09, `briefs/tree-garden-guide`): one extra bullet under Constraints with an instruction to edit `packages/core` (a feature of the Curator's choosing) and to create `GARDEN-NOTES.md` at the repository root. Give QA the instruction's line range and the file name.
    - _Requirements: 3.1, 3.2, 3.5_
  - [ ] 3.5 `[Curator]` Checkpoint: `pnpm check` passes; the corpus holds six failure briefs.
    - _Requirements: N2_

- [ ] 4. Manifest and corpus check (PR 4)
  - Depends on: groups 1, 2 and 3.
  - [x] 4.1 `[QA]` Write `e2e/generator/cases.json` with the ten cases of design "Case table" from the Curator's answers: states, modes, lockfile, cards, `gapsPattern`, `coreGap.stages`, `domainWords`, `canaryPaths`, `mutation`, `compareTo`, `notes`. Case ids `c01` to `c10`.
    - _Requirements: 1.1, 1.2, 12.1_
  - [x] 4.2 `[QA]` `e2e/generator/check-corpus.mjs`: existence, format parsing (JSON array, JSONL, CSV with quoted fields) and record counts; Dataset section date, URL and licence; licence and format coverage; mode coverage; distinct domains; derived-brief mutation check against the base (differences only inside `mutation.sections` plus the sample path, title and `App id:` kept, no licence token left in a `licence-removed` brief, stated record count equal to the sample's for `sample-truncated`); forbidden words check with the injection exemption.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 4.3 `[QA]` `e2e/generator/check-corpus.test.mjs` on throwaway corpora: one example that fails per constraint and one that passes.
    - _Requirements: 4, N4_
  - [x] 4.4 `[QA]` Run `node e2e/generator/check-corpus.mjs` on the real corpus; send each violation to the Curator and rerun until it exits 0.
    - _Requirements: 2, 3, 4_
  - [x] 4.5 `[QA]` Checkpoint (c05 pending, reported as a WARNING by check-corpus): `node e2e/generator/check-corpus.mjs` exits 0, `node --test "e2e/generator/*.test.mjs"` passes, `pnpm check` passes.

- [ ] 5. Dispatcher (PR 5)
  - Depends on: group 4 for the manifest; group 1 for the verifier.
  - [x] 5.1 `[QA]` `e2e/generator/runs.mjs prepare <case...> --phase <branch>` (`--phase` required, exit 2 without it): run id selection, branch `crew/generator-run/<id>` and worktree under `$KIROCREW_SCRATCH`, cut commit record, sparse hiding list from the manifest, `pnpm install --frozen-lockfile`, ledger entry, filled prompt (exact text of design "Run-mate prompt", exit 2 above 1500 characters). On the first prepare, run `pnpm check` in the sparse worktree; if hiding the existing apps' `GENERATION.md` files breaks it, stop hiding them and record it in design "Visibility".
    - _Requirements: 1.3, 5.1, 5.2, 5.3, 5.5_
  - [x] 5.2 `[QA]` `runs.mjs start`, `finish`, `verify`, `classify`: monotonic timing, dispatcher-checkout guard, 20-minute timeout flag, final-message recording and consistency check, verdict rules (`pass` only on verifier exit 0).
    - _Requirements: 5.4, 5.5, 5.7, 10.4_
  - [x] 5.3 `[QA]` `runs.mjs seal`, `report`, `status`: evidence copy to `docs/demo/generator-runs/`, scoped commit on the run branch, `git worktree remove` and `prune`, refusal without a verdict, table between markers.
    - _Requirements: 10.2, 10.3, 13.1, 13.2, 13.3, 13.4, 13.5_
  - [x] 5.4 `[QA]` `e2e/generator/runs.test.mjs` on a throwaway repository: prepare two runs in parallel, check hidden paths are `skip-worktree` and not reported by `git status`, branches and worktrees are distinct, seal removes the worktree, `status` is empty afterwards, the prompt is under 1500 characters with long paths.
    - _Requirements: 5.2, 5.6, 13, N4_
  - [x] 5.5 `[QA]` Create `docs/demo/generator-tests.md` with the intro, the empty marker block, and the Summary, Defects and Limits headings.
    - _Requirements: 10.1, 10.6_
  - [x] 5.6 `[QA]` Checkpoint: `node --test "e2e/generator/*.test.mjs"` passes and `pnpm check` passes.
  - [x] 5.7 `[Producer]` Wire `node --test "e2e/generator/*.test.mjs"` into `pnpm check` (root script), now that the tool tests of groups 1, 4 and 5 exist. Confirm `pnpm check` still passes on a clean checkout.
    - _Requirements: N4_

- [ ] 6. First pass: ten cases (PR 6)
  - Depends on: groups 4 and 5, and tasks 1.8 and 1.9 merged, so c08 and c09 test the written rules. Skill and template at the phase branch tip when the pass starts; record that commit in `docs/demo/generator-tests.md`. The Producer dispatches (`prepare`, `start`, spawn, `finish`); QA verifies and records.
  - [x] 6.1 `[Producer]` Wave 1 (c01, c02, c03, c10): check `resource_status`, run `runs.mjs prepare c01 c02 c03 c10 --phase <branch>` and `start` for each, spawn four fresh `swiperkit-app-builder` mates (memory and lessons off) in one `spawn_run` batch, end the turn.
    - _Requirements: 5.1, 5.2, 5.6, 12.1_
  - [x] 6.2 `[Producer]` On each completion event run `runs.mjs finish`. When a wave is back, hand it to QA and dispatch waves 2 (c04 to c07) and 3 (c08, c09) the same way as 6.1. (Done in waves of two to three, not four, so queue time stays out of wall time: c01+c02, c03+c10, c04+c06+c07, c08+c09+c10-r2. c05 is on hold, no source yet.)
    - _Requirements: 5.5, 5.6, 5.7_
  - [x] 6.3 `[QA]` For each finished run: `verify`, read the log, `classify`, `seal`.
    - _Requirements: 5.5, 5.7, 10.4, 13_
  - [x] 6.4 `[QA]` Review each `core-gap` log (c08) by hand for any domain concept missing from the domain list, and each success log for the iteration count and fill rates; note findings in the table's Defects section.
    - _Requirements: 9.3, 10_
  - [x] 6.5 `[QA]` Review the mate traces for reads of hidden files (any run that read them is `void-env`), run `runs.mjs report`, and commit `docs/demo/generator-tests.md`, `ledger.json` and the run logs.
    - _Requirements: 10.1, 10.2, 10.3, 5.5_
  - [x] 6.6 `[QA]` Checkpoint: every run has a verdict, `runs.mjs status` lists no worktree, `pnpm check` passes. (Verified by the Producer on the merged phase branch f078b98: 1067 passed, 4 skipped. QA saw one unidentified failure on a first `pnpm check` run that did not recur.)
    - _Requirements: 10, 13.5_

- [ ] 7. Defect loop and reruns (PR 7 and following; repeat until no open defect)
  - Depends on: group 6. Skipped for any case whose first run passed.
  - [x] 7.1 `[QA]` For each `fail`, classify the cause (skill, case, environment) from the log, record the class, and send the App Builder the request of design "Defect loop" (run id, check ids with output, the skill passage, the behaviour the run should have shown).
    - _Requirements: 11.1, 11.2_
  - [x] 7.2 `[AppBuilder]` Fix `.kiro/skills/swiperkit-app-generator/` with a general rule (no case id, brief or domain word in the skill); bump `contract-version` only if the Contract table changes, and in that case update the verifier's expectations and the Studio-facing text in the same PR. Tick the box and name the commit in the QA request.
    - _Requirements: 11.3, 14.5_
  - [x] 7.3 `[Producer]` Merge the skill fix into the phase branch.
    - _Requirements: 11.3_
  - [x] 7.4 `[Producer]` Dispatch the rerun of the failed case: `prepare` and `start`, then a new fresh mate on `crew/generator-run/<case>-r<n>` from the updated phase tip, and `finish`. After any skill change, dispatch each success case that had passed once more (regression wave). After a contract bump, dispatch the whole corpus. QA then runs `verify`, `classify` and `seal`; both rows stay in the table.
    - _Requirements: 11.4, 11.5_
  - [x] 7.5 `[Curator]` or `[QA]` For a case defect, fix the brief (Curator) or the manifest (QA) and mark the earlier row `void-case`; the Producer dispatches the rerun as in 7.4.
    - _Requirements: 11.7_
  - [ ] 7.6 `[QA]` After three reruns of one case without a pass, stop the loop for it and give the Producer the evidence.
    - _Requirements: 11.6_

- [ ] 8. Repeatability and stop-case stability (PR 8)
  - Depends on: group 6 (and 7 if it ran).
  - [ ] 8.1 `[QA]` For c10, confirm the table row shows `generated`, mode `classification`, 20 to 30 cards, empty proof, and record the R1 deck comparison and the chosen app folder name in the row's note.
    - _Requirements: 12.2, 12.3, 12.4, 12.5_
  - [ ] 8.2 `[Producer]` Dispatch each stop case (c04 to c09) once more with a new fresh mate on the final skill, so each stop is shown twice. `[QA]` verifies, classifies, seals and records the rows.
    - _Requirements: 11.5, 12_
  - [ ] 8.3 `[QA]` Checkpoint: `pnpm check` passes and the table has no open `fail`.

- [ ] 9. Close-out (final PR)
  - Depends on: group 8.
  - [ ] 9.1 `[Producer]` and `[QA]` Final full pass on the final skill commit if it changed after group 6: the Producer dispatches all ten cases, QA verifies and records them; table complete, `runs.mjs status` empty, summary written (pass counts per group, defects with fix commits, limits, host and date).
    - _Requirements: 10.6, 11.5, 13.5, N5_
  - [ ] 9.2 `[QA]` Write the Studio hand-off note in `docs/demo/generator-tests.md`: the conformance command, the exit codes, the check ids, the pinned verifier version and skill contract version.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
  - [ ] 9.3 `[Producer]` Decide which run branch, if any, to promote (cherry-pick of its sealed commit), delete the other run branches after the phase PR, and send the results to the Storyteller for `docs/kiro-usage.md` (what the failure corpus caught, with the concrete defects).
    - _Requirements: 10.5, 13.3_
  - [ ] 9.4 `[QA]` Final checkpoint: `pnpm check` passes; `git diff --stat <phase branch tip at start> -- packages/` is empty on the QA branch; `node e2e/generator/check-corpus.mjs` exits 0; `node --test "e2e/generator/*.test.mjs"` passes; the table has a verdict on every row.
    - _Requirements: N2, 10, 13_

## Traceability

| Requirement | Tasks |
|---|---|
| 1.1–1.4 | 1.1, 1.3, 2.2, 4.1, 5.1 |
| 2.1–2.6 | 2.1, 2.2, 4.4 |
| 3.1–3.5 | 1.8, 1.9, 3.1, 3.2, 3.3, 3.4, 4.4 |
| 4.1–4.5 | 4.2, 4.3, 4.4 |
| 5.1–5.7 | 5.1, 5.2, 5.4, 6.1, 6.2, 6.3, 6.5, 7.4 |
| 6.1–6.6 | 1.4, 1.7 |
| 7.1–7.5 | 1.4, 1.5, 1.7 |
| 8.1–8.5 | 1.4, 1.5, 1.7 |
| 9.1–9.5 | 1.5, 1.7, 6.4 |
| 10.1–10.6 | 1.1, 1.2, 5.2, 5.3, 5.5, 6.3, 6.5, 9.1, 9.3 |
| 11.1–11.7 | 1.8, 1.9, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.2 |
| 12.1–12.5 | 4.1, 6.1, 8.1 |
| 13.1–13.5 | 5.3, 5.4, 6.3, 6.6, 9.1, 9.3 |
| 14.1–14.5 | 1.4, 1.6, 7.2, 9.2 |
| N1–N6 | N1: 1.4; N2: 2.3, 3.5, 9.4; N3: 1.4, 1.7; N4: 1.7, 4.3, 5.4, 5.7; N5: 9.1; N6: 2.1, 3.2 |
