Status: draft

# Tasks: swiperkit-studio

Build starts only after `requirements.md` says `Status: approved`, the repo `swiperkit-studio` exists, and the Producer records the SwiperKit schema freeze (~Nov 20). Each numbered group is one reviewable PR in the `swiperkit-studio` repo and ends in a passing check. Tick boxes as work completes. Dependencies on the SwiperKit repo: the generator skill at contract version 1 (`app-generator`, done); `e2e/generator/verify-run.mjs` (`generator-tests`, in progress; group 8 depends on it); the Curator's success briefs c01 to c03 (`generator-tests`, for the last Catalogue entries).

- [ ] 1. Verify the platform and scaffold the repo
  - [ ] 1.1 Verify App Kit manifest reference: read `docs/app-kit/` in the KiroCrew repo against the installed Kiro Crew version and write `docs/app-kit-findings.md` answering each **[unverified]** item: manifest keys used in design; `dependencies.commands`; `backend.hooks.routes` signature and whether it can run subprocesses; `permissions.spawn` and `ctx.spawn` from a page; per-agent tool restriction; app-scoped storage location; whether a page can frame `127.0.0.1`; whether file changes can be pushed as events; `kirocrew app init/dev/install` commands. Update `design.md` and `requirements.md` where an answer changes them.
    - _Requirements: 2.1, 2.2, 4.1, 13.3, 16.7, 17.2_
  - [ ] 1.2 Create the public repo `swiperkit-studio` under the SwiperKit account with the MIT licence (same text as the main repo), move this spec to `.kiro/specs/swiperkit-studio/`, copy the steering files that apply (workflow, EARS), and check `/.kiro` is not gitignored.
    - _Requirements: 1.1, 1.3, 18.2_
  - [ ] 1.3 Scaffold with `kirocrew app init`, write `app.json` from the design sketch, build an empty page, and install it locally with `kirocrew app install <path>`; record the dev loop (`kirocrew app dev`) in the README.
    - _Requirements: 1.2, 2.1, 2.5_
  - [ ] 1.4 Add a hook that fails when `dangerouslySetInnerHTML`, `eval`, or `shell=True` appears in `ui/src` or `backend/`.
    - _Requirements: 16.2, 16.5, 18.2_

- [ ] 2. Ops core: safe paths, commands, names
  - [ ] 2.1 `paths.py`: `resolve_within(root, candidate)`; property tests for escapes and symlinks.
    - _Requirements: 16.1_
  - [ ] 2.2 `run(argv, cwd, timeout)` helper with `shell=False`, env allowlist, output cap, secret masking; tests with hostile argument strings.
    - _Requirements: 16.2, 16.6_
  - [ ] 2.3 Validators for app name, branch name, run id; property tests that they accept exactly the stated patterns.
    - _Requirements: 6.2, 16.3_
  - [ ] 2.4 Register routes with the gateway and add a health route; the page shows tool status (git, node, pnpm, gh, gh auth) and the `setup-needed` state.
    - _Requirements: 2.2, 2.3, 2.4, 17.2_

- [ ] 3. Clone binding and contract guard
  - [ ] 3.1 `contract.py`: read `contract-version` from the clone's `SKILL.md`; `SUPPORTED_CONTRACTS = [1]`; tests for missing file, no version, version 2, version 1.
    - _Requirements: 3.1, 3.2, 3.3_
  - [ ] 3.2 `POST /clone/check`: path resolution, repo root, required files; store the path in app storage; page form with error messages.
    - _Requirements: 4.1, 4.2_
  - [ ] 3.3 Re-check helper used by run creation and export; test that a changed version stops both.
    - _Requirements: 3.4_

- [ ] 4. Catalogue and dataset input
  - [ ] 4.1 `catalogue.json` schema and the catalogue test (licence, URL and retrieval date present, 40+ records, sample file exists, attribution line present). Entries: the `briefs/recycle` and `briefs/rehearsal` datasets first; then the Curator's c01 to c03 datasets once chosen, with licence, URL and retrieval date copied from each brief's Dataset section.
    - _Requirements: 5.1, 5.7, 5.8_
  - [ ] 4.2 Catalogue cards in the page showing licence and attribution; `ATTRIBUTION.md` generated from the catalogue.
    - _Requirements: 5.2, 18.4_
  - [ ] 4.3 `POST /dataset/inspect` for JSON, JSONL, CSV: record count, field fill share, 3 examples; tests with truncated and malformed files.
    - _Requirements: 5.5_
  - [ ] 4.4 Local file form with the licence fields; block the run when the licence is empty or marked not reusable.
    - _Requirements: 5.3, 5.4_
  - [ ] 4.5 Description field (300 chars), suggested name, live validation.
    - _Requirements: 6.1, 6.2_

- [ ] 5. Brief writer and approval
  - [ ] 5.1 Skill `studio-brief-writer` and agent `brief-writer`: inputs, the data-block wrapper, the no-invented-values rule, the open-points rule.
    - _Requirements: 6.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.7, 16.4_
  - [ ] 5.2 `POST /brief/validate`: sections, `App id`, 2 to 4 actions, action id pattern; tests against `references/brief.md` example and broken variants.
    - _Requirements: 7.6_
  - [ ] 5.3 Brief review view: editor beside the field list, validation on every edit, Approve with hash, approval cleared on edit.
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [ ] 5.4 Test that run creation refuses without an approval of the current hash.
    - _Requirements: 8.5_
  - [ ] 5.5 Check against two hostile inputs (a dataset record and a description containing instructions): the draft contains no per-record values and does not follow them.
    - _Requirements: 7.4, 16.4_

- [ ] 6. Run: worktree, generator, progress, exit states
  - [ ] 6.1 `git_ops.py`: worktree add with new branch from base SHA, name collision checks, clone left unchanged; integration test on a throwaway repo.
    - _Requirements: 4.3, 4.4, 4.5, 9.1, 9.5_
  - [ ] 6.2 `runs.py`: run records in app storage, one active run, rerun suffix and cap of 5.
    - _Requirements: 9.8, 12.3, 12.5, 15.1_
  - [ ] 6.3 Write the approved brief and the sample to the Inputs folder (outside the worktree); hash check before start. First test that the skill accepts a `brief` path outside the repo tree; if not, stop and report to the Producer.
    - _Requirements: 5.6, 8.3, 9.2_
  - [ ] 6.4 Agent `generator`: minimal prompt naming skill and inputs, cwd in worktree, no-commit instruction; start through the SDK; wall-clock watchdog and Cancel.
    - _Requirements: 3.5, 3.6, 9.3, 9.4, 9.9_
  - [ ] 6.5 `progress.py`: parse `GENERATION.md`, `deck.report.json`, files; fixtures from a real run in the clone; fuzzed truncations never raise.
    - _Requirements: 11.2, 11.3, 11.4, 11.6_
  - [ ] 6.6 `finish`: read the exit state, `failed` when absent or invalid; interrupted-run detection after restart.
    - _Requirements: 9.6, 9.7, 12.4_
  - [ ] 6.7 Progress view: stages, steps 1 to 10, iteration table, counts, elapsed time, Cancel, 2 s refresh.
    - _Requirements: 11.1, 11.5, 11.7, 11.8_
  - [ ] 6.8 `needs-input` and `core-gap` views with the named piece and the rerun path; unusable deck unless `generated`.
    - _Requirements: 12.1, 12.2, 12.6_
  - [ ] 6.9 Measure a cold run (install time, total time) and set the default time limit.
    - _Requirements: 9.9_

- [ ] 7. Reviewer
  - [ ] 7.1 Skill `studio-reviewer` and agent `reviewer`: inputs, `findings.json` shape, severities, read-only.
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
  - [ ] 7.2 Check that `git status` is unchanged before and after the Reviewer; fail the run's review state if not.
    - _Requirements: 10.4_
  - [ ] 7.3 Findings view next to cards; "review not completed" state; export not blocked.
    - _Requirements: 10.5, 10.6_

- [ ] 8. Preview and export
  - [ ] 8.1 `preview.py`: static build, 127.0.0.1 server with explicit bind and OS-chosen port, path confinement; tests for traversal and bind address.
    - _Requirements: 13.1, 13.2, 13.4, 13.6_
  - [ ] 8.2 Preview display per the 1.1 findings (iframe, Browser panel or link); stop on discard, cancel, export, shutdown.
    - _Requirements: 13.3, 13.5_
  - [ ] 8.3 `verify.py`: run `node e2e/generator/verify-run.mjs --worktree <w> --app <name> --expect-state generated --cut <cut> --json` from the worktree; map exit 0 / 1 / 2 / 3 and any other result as in the design table; require `verifier` in `[1]` and `exit` equal to the process code; show check lines and exit code. Tests use a stub script with the same arguments, exit codes and JSON shape until generator-tests lands, then one run against the real Verifier.
    - _Requirements: 14.1, 14.2_
  - [ ] 8.4 Export step writes `briefs/<name>/BRIEF.md` (hash checked) and the sample into the worktree after a passing Verifier; export summary and allowed-paths check (`<name>-app/`, `briefs/<name>/`, lockfile importer); block on `packages/` or other paths; refuse when `HEAD` is not the cut.
    - _Requirements: 14.3, 14.4, 14.11, 14.12_
  - [ ] 8.5 `export.py`: one-time confirm token, explicit paths, conventional commit, push of `studio/<name>` only, `gh pr create --body-file`; tests with a bare remote and a fake `gh`, including the refusal of `main`, force, and a missing token.
    - _Requirements: 14.5, 14.6, 14.7, 14.9, 14.10_
  - [ ] 8.6 Failure paths for push and `gh`: keep commit, retry.
    - _Requirements: 14.8, 2.4_

- [ ] 9. Runs list and cleanup
  - [ ] 9.1 Runs page: list, state, discard.
    - _Requirements: 15.2_
  - [ ] 9.2 Discard: stop preview, `worktree remove` without force, branch delete rules, uncommitted-changes confirmation; test that foreign worktrees and branches are never touched.
    - _Requirements: 15.3, 15.4, 15.6_
  - [ ] 9.3 Orphan detection on page open.
    - _Requirements: 15.5_

- [ ] 10. Hackathon deliverables
  - [ ] 10.1 README: what, prerequisites, install, walkthrough, supported contract, "How Kiro was used" with real examples of what the spec, hook or test caught.
    - _Requirements: 18.1_
  - [ ] 10.2 Record one real end-to-end run from a catalogue dataset to a PR URL; cut a clip under 60 seconds; link it from the README.
    - _Requirements: 18.3_
  - [ ] 10.3 Confirm the SwiperKit repo checks pass with Studio absent and no file there references it except documentation links.
    - _Requirements: 1.4, 18.5_
  - [ ] 10.4 Scope audit: one page, one crew, no auth, no hosting, no LLM or network call in a generated app (grep a generated app for `fetch`).
    - _Requirements: 17.1, 17.3, 17.4, 17.5, 17.6_
  - [ ] 10.5 Confirm all code and commits fall in the hackathon period and the licence shows in the repo About section.
    - _Requirements: 1.1, 1.3, 18.6_

- [ ] 11. Checkpoint
  - [ ] 11.1 Run all backend and UI tests, the hooks, a fresh install from the README steps on a clean Kiro Crew profile, and the end-to-end run once more; tick every task above; update `design.md` wherever the build differs.
    - _Requirements: 1 to 18_
