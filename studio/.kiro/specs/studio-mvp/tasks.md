Status: approved (owner, 29 Nov 2026)

# Tasks: swiperkit-studio (MVP)

Build starts only after this spec says `Status: approved` and the owner or Producer confirms. Target: one builder, about 4 working days (estimates in brackets; they are estimates, not measurements). Each group ends with its verification step. Tasks are ordered; do not skip ahead. Builder must not start group 5 before 1.1 has settled the fallbacks (design.md F1, F2).

App Kit facts still to confirm: the findings file is `appkit-verification.md` (outside this repo) (by another worker; it may not exist yet). Task 1.1 handles both outcomes.

- [ ] 1. Verify the platform, create the repo, scaffold [day 1, morning]
  - [x] 1.1 Read `appkit-verification.md` if it exists. For every item K1 to K7 in requirements.md that it does not answer (or if the file is missing), check it against the installed Kiro Crew docs and a throwaway `kirocrew app init` app. Write `docs/app-kit-findings.md` in the Studio repo with one answer per item and the chosen fallback (F1, F2 or none). Update design.md only where an answer changes it.
    - Verify: all seven rows answered; no "unverified" left; `git diff` touches only docs.
    - _Requirements: 1.4, 7.3, 8.1, 9.4_
  - [x] 1.2 Create the public repo `swiperkit-studio`, add the MIT `LICENSE`, copy this spec to `.kiro/specs/swiperkit-studio/`, add steering (workflow, EARS), and make sure `.gitignore` does not list `.kiro`.
    - Verify: `git check-ignore .kiro` prints nothing; `git ls-files .kiro` lists the spec; the repo opens signed out.
    - _Requirements: 1.1, 1.2, 1.3_
  - [ ] 1.3 Scaffold with `kirocrew app init`, write `app.json` from the design sketch (two agents, one page), build an empty page, install with `kirocrew app install <path>`.
    - Verify: the page opens in the dashboard and the manifest lists exactly two agents.
    - _Requirements: 1.4_
  - [x] 1.4 Add a hook that fails on `shell=True`, `os.system`, `dangerouslySetInnerHTML` and `eval` in `ui/src` and `backend/`; add a check that no generator `SKILL.md` is vendored.
    - Verify: a planted `shell=True` makes the hook fail; removing it passes.
    - _Requirements: 1.5, 8.1_

- [ ] 2. Clone binding and contract guard [day 1, afternoon]
  - [x] 2.1 `safe.py`: `run(argv, cwd, timeout)` with `shell=False`, output cap; `resolve_within(root, candidate)`; name validator `^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$`.
    - Verify: tests for `../`, absolute path, symlink, a name containing `;`, a hostile argument string.
    - _Requirements: 8.1, 8.2_
  - [x] 2.2 `contract.py` and `clone.py`: required-file check, `contract-version` read, `SUPPORTED_CONTRACTS = [2]`, tool check.
    - Verify: tests for each missing file, missing field, versions 1, 2, 3, and a missing tool.
    - _Requirements: 2.1, 2.2, 2.3_
  - [ ] 2.3 `POST /clone/check` and the `setup-needed` page state; store the path in app storage; note the dirty-tree case.
    - Verify: manual check against the real SwiperKit clone shows ready; against an empty folder shows each missing item; dirty-tree test passes.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 3. Catalogue and description [day 2, morning]
  - [x] 3.1 `catalogue.py`: read title, licence name, attribution line and record count of `recycle` and `rehearsal` from the clone's briefs and samples; `GET /catalogue`; `ATTRIBUTION.md`.
    - Verify: catalogue test fails when a licence line is missing or the sample has fewer than 40 records; `ATTRIBUTION.md` text matches the two briefs.
    - _Requirements: 3.1, 9.2_
  - [x] 3.2 `choose` page state: two cards, description box (1 to 200 chars, one line), "Draft brief" disabled when invalid; no file input.
    - Verify: UI test at 0, 1, 200, 201 characters and with a line break.
    - _Requirements: 3.2, 3.3_

- [ ] 4. Brief writer and approval [day 2]
  - [ ] 4.1 `agents/brief-writer.json` and `skills/studio-brief-writer/SKILL.md`: task text with description, brief, 3 sample records; data-not-instructions rule; copies licence lines unchanged.
    - Verify: run once on `recycle`; the draft has Audience, Goal, Decision, Dataset and the exact licence line.
    - _Requirements: 4.1, 4.2, 8.3_
  - [x] 4.2 `brief.py` and `POST /brief/validate`: required sections and `App id` pattern, list of problems.
    - Verify: unit tests, one defect each, plus the committed `briefs/recycle/BRIEF.md` passes.
    - _Requirements: 4.3_
  - [ ] 4.3 `drafting` and `review` page states: editable box, problems list, "Approve and generate" only when valid; approved bytes stored; the run route rejects a call without an approved brief.
    - Verify: UI test that approved text equals box text byte for byte; API test for the rejected call; works with a stub agent.
    - _Requirements: 4.1, 4.4, 4.5_

- [ ] 5. Worktree and Generator run [day 3]
  - [x] 5.1 `runs.py`: create worktree from `HEAD` on `studio/<name>`, write `briefs/<name>/BRIEF.md` and `sample.json`, refuse if the branch or `<name>-app/` exists, one run at a time.
    - Verify: temp-repo tests: worktree and branch exist, both files written, existing branch refused with nothing deleted, second start refused.
    - _Requirements: 5.1, 5.2, 5.5, 8.2, 8.5_
  - [ ] 5.2 `agents/generator.json` and the start route (per fallback F1 or F2): task text with the three inputs and the data-not-instructions rule; Cancel keeps the worktree.
    - Verify: the task text contains `brief`, `sample`, `name`; Cancel stops the agent and leaves the worktree.
    - _Requirements: 5.3, 5.5, 8.3_
  - [ ] 5.3 End-to-end run on `recycle` in a real worktree through the page. Record the run id, exit state and time in `docs/first-run.md`.
    - Verify: exit state reached and the worktree has no new commit; `grep -rn "push\|gh " backend ui/src` finds no command use.
    - _Requirements: 5.3, 5.4, 8.1, 8.4_

- [ ] 6. Exit state and logs [day 3, afternoon]
  - [x] 6.1 `logs.py`: parse the `State:` line and the Gaps, Decisions, Build iterations and Tests sections of `GENERATION.md`; parse counts and warnings of `deck.report.json`; "unreadable log" fallback.
    - Verify: tests on a real `generated` log, a `needs-input` log and a `core-gap` log copied from `e2e/generator/` fixtures if present (else write minimal ones from the checklist), a missing file, an invalid state.
    - _Requirements: 6.1, 6.2, 6.3_
  - [ ] 6.2 `running` and `result` page states: file-presence poll every 2 s, exit state in words, sections as text, counts, warnings.
    - Verify: UI test with a directory that gains files; a fixture containing `<script>` renders literally.
    - _Requirements: 6.2, 6.3, 6.4, 6.5_
  - [ ] 6.3 Show the real `needs-input` path once: run the page against a brief with a missing licence line and keep the result text for the README.
    - Verify: the page shows `needs-input` and the named missing piece.
    - _Requirements: 6.1, 6.2_

- [ ] 7. Preview [day 4, morning]
  - [x] 7.1 `preview.py`: build with `pnpm --filter <name>-app build` (argv, timeout), serve `out/` on 127.0.0.1 with the stdlib; last 40 lines on failure; stop on request, new run and exit.
    - Verify: HTTP 200 on `/`; 404 on `/../GENERATION.md`; socket address is `127.0.0.1`; a failing build shows output and no server; the port is closed after stop.
    - _Requirements: 7.1, 7.2, 7.4, 7.5, 8.1_
  - [ ] 7.2 `previewing` page state: frame, or open-in-browser link when K4 says no.
    - Verify: the page shows one of the two; manual play of the `recycle` app.
    - _Requirements: 7.3_

- [ ] 8. README, demo, final check [day 4, afternoon]
  - [ ] 8.1 README per the plan in design.md, with "How Kiro was used", the K1 to K7 answers and the non-claims; `ATTRIBUTION.md` final.
    - Verify: a fresh reader (the owner) follows install and the first run without help; no "unverified" in the README.
    - _Requirements: 9.1, 9.2, 9.4_
  - [ ] 8.2 Record one end-to-end clip (catalogue to preview) under 60 seconds, no music, no third-party marks; link it from the README.
    - Verify: clip length; link opens.
    - _Requirements: 9.3_
  - [ ] 8.3 Final check: licence shown as MIT on GitHub, `/.kiro` listed in the tree, hook passes, tests pass, repo public.
    - Verify: the five checks from the "Repo and licence checklist" in design.md, ticked in the PR.
    - _Requirements: 1.1, 1.2, 1.3, 9.1_

## Requirement coverage

| Requirement | Tasks |
|---|---|
| 1 | 1.1 to 1.4, 8.3 |
| 2 | 2.2, 2.3 |
| 3 | 3.1, 3.2 |
| 4 | 4.1 to 4.3 |
| 5 | 5.1 to 5.3 |
| 6 | 6.1 to 6.3 |
| 7 | 7.1, 7.2 |
| 8 | 1.4, 2.1, 4.1, 5.1 to 5.3, 7.1 |
| 9 | 3.1, 8.1 to 8.3 |

## Not in the MVP (kept in `full/`)

Push and pull request export, verifier gate, Reviewer agent and its skill, bring-your-own dataset and licence form, worktree cleanup and run history, the third to fifth catalogue entries.

## Build status (Studio MVP build, 29 Nov 2026)

Ticked: tasks whose Verify step is covered by `pytest` (77 tests) or `npm test` (2 tests). Left open because they need a running Kiro Crew gateway, a real model run or a clip: 1.3 (install), 2.3 (manual check on the real clone), 4.1 (agent run), 4.3 and 6.2 (backend and routes tested, page states built but not run in the dashboard), 5.2, 5.3, 6.3, 7.2, 8.1 to 8.3. Checks in tests use fixtures copied from real runs in the SwiperKit repo.
