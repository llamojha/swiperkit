Status: draft

# Requirements: swiperkit-studio

## Introduction

SwiperKit Studio is a Kiro Crew app (App Kit: `app.json` manifest, one dashboard page, agents, skills) in its own public repo `swiperkit-studio`. It is a UI over the existing generator skill `.kiro/skills/swiperkit-app-generator/` (contract version 1) in the user's SwiperKit clone. It does not reimplement the generator, does not edit `packages/`, and the main SwiperKit project stands alone without it (`product.md`: a no-code builder is a non-goal of the main repo).

Prize target: "Best Kiro Crew App" (`docs/hackathon/bonus-strategy.md`): separate public repo, new this period, same GitHub account, judged on usefulness and technical innovation. Scope guard: one page, one crew, the export step. Build starts after the schema freeze (~Nov 20).

One page, five stages:

1. Choose a dataset and describe the deck in one sentence.
2. The Brief writer drafts `BRIEF.md`; the user edits and approves it.
3. The Generator runs the skill in a fresh git worktree on branch `studio/<name>`.
4. The Reviewer reads the report and explanations and flags weak cards.
5. Preview the static export, then export (verifier gate, confirmation, push, PR).

Sources: `.kiro/skills/swiperkit-app-generator/SKILL.md` and `references/brief.md`, `references/report.md`; `.kiro/specs/app-generator/`; `.kiro/specs/generator-tests/` (branch `crew/spec-architect/generator-tests`; its `design.md` defines `e2e/generator/verify-run.mjs`: arguments, exit codes, check ids, and "Reuse by SwiperKit Studio"); `docs/hackathon/rules.md`, `bonus-strategy.md`; Kiro Crew App Kit docs (`docs/app-kit/` in the KiroCrew repo).

App Kit details not yet confirmed are marked **[unverified]** and are checked in task 1.1 before any build. They are: exact manifest keys, whether `permissions` is enforced (the docs say it is advisory today), whether a page can embed `127.0.0.1` content, per-agent tool restriction, and `ctx.spawn` behaviour from a page. One further item is about the skill, not the App Kit: whether it accepts a `brief` path outside the repo tree (R9.2, task 6.3).

## Glossary

| Term | Meaning |
|---|---|
| Studio | This app: the `swiperkit-studio` Kiro Crew app |
| Clone | The user's local checkout of SwiperKit that holds the skill, `templates/` and `packages/` |
| Skill | `swiperkit-app-generator`, run by the Generator agent |
| Contract version | `contract-version` in the skill's front matter. Studio supports version `1` only (code constant `SUPPORTED_CONTRACTS = [1]`); changing it is a code change with a new parser, never a setting |
| Run | One pass from approved brief to an exit state, identified by a run id |
| Worktree | A `git worktree` of the clone created by Studio for one run, on branch `studio/<name>` |
| Catalogue | The small built-in list of licensed open datasets shipped with Studio |
| Inputs folder | `<studio-dir>/inputs/<run-id>/`, outside the clone and the worktree, holding the approved `BRIEF.md` and the sample for one run |
| Cut | The base SHA a run's worktree is created from. Studio records it at worktree creation and passes it to the Verifier as `--cut` |
| Brief | `BRIEF.md` in the format of `references/brief.md` |
| Exit state | `generated`, `needs-input` or `core-gap`, as written in `GENERATION.md` |
| Verifier | `e2e/generator/verify-run.mjs` from the generator-tests spec, run from the worktree (the copy committed at the cut). Its own version is the `verifier` field of its `--json` output; Studio supports `SUPPORTED_VERIFIERS = [1]` |
| Progress sources | `GENERATION.md`, `deck.report.json` and files on disk in the worktree |
| Ops module | The small in-gateway Python module that runs deterministic operations (git, build, verify, serve); see design |

## Requirements

### Requirement 1: Standalone Kiro Crew app and repo boundary

**User Story:** As a SwiperKit maintainer, I want Studio in its own repo, so that the main project stays free of a no-code builder and qualifies for the Crew app prize.

#### Acceptance Criteria

1. THE SYSTEM SHALL live in the public GitHub repo `swiperkit-studio` under the same account as SwiperKit, created in the hackathon period, licensed under the MIT licence (the same as the main SwiperKit repo) with a `LICENSE` file detectable in the repo's About section and a root `/.kiro` directory that is not gitignored.
2. THE SYSTEM SHALL ship as an App Kit app directory with an `app.json` manifest, one dashboard page, the agents of Requirements 7, 9 and 10 and the skills and files they need.
3. THE SYSTEM SHALL contain only code written in the hackathon period; third-party code SHALL be limited to declared dependencies and the Catalogue's data, each with its licence recorded.
4. THE SYSTEM SHALL NOT be imported, referenced or required by any file in the SwiperKit repo, and the SwiperKit repo's checks SHALL pass with Studio absent.
5. THE SYSTEM SHALL NOT copy the generator skill into its own repo; it SHALL read the skill from the clone at run time.

### Requirement 2: Install and prerequisites

**User Story:** As a user with Kiro Crew running, I want to install Studio from a local directory and see what is missing, so that I am not stuck on a silent failure.

#### Acceptance Criteria

1. WHEN a user runs `kirocrew app install <path>` on the Studio directory, THE SYSTEM SHALL register the page under the dashboard route `/apps/swiperkit-studio` and its agents under the app's namespace. **[unverified]** route and namespacing rules.
2. THE SYSTEM SHALL declare the CLI tools it needs (`git`, `node`, `pnpm`, `gh`) in the manifest's required-commands list. **[unverified]** `dependencies.commands` is the documented key.
3. IF a required tool is missing, THEN THE SYSTEM SHALL show the page in a "setup needed" state that names each missing tool and how to install it, and SHALL disable the Run action.
4. IF `gh` is present but not authenticated, THEN THE SYSTEM SHALL allow everything except the pull-request step and SHALL say so before the user reaches it.
5. THE SYSTEM SHALL document install, enable and uninstall in the README, and uninstalling SHALL leave the clone, worktrees and branches untouched.

### Requirement 3: Generator contract guard

**User Story:** As a maintainer, I want Studio to refuse a skill it does not understand, so that a changed skill cannot produce wrong or unsafe runs.

#### Acceptance Criteria

1. WHEN the user binds a clone, THE SYSTEM SHALL read `contract-version` from `.kiro/skills/swiperkit-app-generator/SKILL.md` in the clone.
2. IF the file is missing, unreadable or has no `contract-version`, THEN THE SYSTEM SHALL refuse to run and name the problem.
3. IF the version is anything other than `1` (a member of `SUPPORTED_CONTRACTS`), THEN THE SYSTEM SHALL refuse to run, show the found and supported versions, and offer no override.
4. THE SYSTEM SHALL re-check the version immediately before each run and before export, and IF it changed, THEN THE SYSTEM SHALL stop and require a new check.
5. THE SYSTEM SHALL pass the skill exactly the contract inputs (`brief` path, `sample` path, optional `name`) and SHALL NOT pass options the contract does not define.
6. THE SYSTEM SHALL NOT edit, copy or patch `SKILL.md`, its references, `templates/`, `packages/`, `e2e/` (the Verifier included) or any `.kiro/` file in the clone or a worktree.

### Requirement 4: Clone binding and worktree preconditions

**User Story:** As a user, I want to point Studio at my SwiperKit clone once and be told if it is not usable, so that runs start from a known state.

#### Acceptance Criteria

1. THE SYSTEM SHALL ask for the clone path once and store it in app-scoped storage. **[unverified]** `permissions.storage`.
2. WHEN a path is given, THE SYSTEM SHALL resolve it to an absolute real path and accept it only if it is a git repository root that contains `.kiro/skills/swiperkit-app-generator/SKILL.md`, `templates/next-app/create-app.mjs`, `e2e/generator/verify-run.mjs` and `packages/`.
3. WHEN a run is requested, THE SYSTEM SHALL require a base ref (default: the clone's current `HEAD` commit) and SHALL record its SHA as the run's base.
4. IF the run's chosen name collides with an existing branch `studio/<name>`, an existing `<name>-app/` or `briefs/<name>/` in the base tree, or an existing Studio worktree, THEN THE SYSTEM SHALL refuse and ask for another name; it SHALL NOT delete or overwrite anything.
5. THE SYSTEM SHALL NOT modify the clone's working tree, index or checked-out branch; all writes happen in the run's worktree.

### Requirement 5: Dataset choice and licence

**User Story:** As a user, I want to pick a licensed dataset or bring my own file with its licence stated, so that every deck has a legal source.

#### Acceptance Criteria

1. THE SYSTEM SHALL ship a Catalogue of at most 8 licensed open datasets, each entry holding: name, source URL, licence name and link, retrieval date (all three verified, see 5.8), attribution line, a bundled sample of at least 40 records in JSON, JSONL or CSV, and the sample's field list.
2. THE SYSTEM SHALL show for each Catalogue entry its licence and attribution line before selection.
3. WHERE the user points at a local file, THE SYSTEM SHALL require the user to state the dataset name, source URL, licence name, licence link, retrieval date and attribution line before the file can be used.
4. IF the licence is empty, or the user marks it as not permitting reuse with attribution, THEN THE SYSTEM SHALL block the run at this stage and name the missing or failing item (the skill would stop with `needs-input`).
5. WHEN a file is chosen, THE SYSTEM SHALL check that it is JSON, JSONL or CSV, parses, and has at least 40 records, and SHALL show the record count and the share of non-empty values per field.
6. THE SYSTEM SHALL copy the chosen sample into the worktree under its own file name; it SHALL NOT modify the source file.
7. THE SYSTEM SHALL NOT fetch a dataset from the network at run time; Catalogue samples are bundled.
8. THE Catalogue SHALL consist of: the datasets of the two existing briefs (`briefs/recycle`: Toronto Waste Wizard, OGL Toronto; `briefs/rehearsal`: Wikidata, CC0) and the datasets the Curator picks for the success cases c01 to c03 of `.kiro/specs/generator-tests/`. Each entry's licence, URL and retrieval date SHALL be the values verified under generator-tests Requirement 2.5 (the Curator opened the URL and read the licence page), taken from that brief's Dataset section and not re-derived by Studio; Studio does not restate that requirement.

### Requirement 6: Deck description and name

**User Story:** As a user, I want to describe the deck in one sentence, so that the brief is about my goal.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide one text field for a one-sentence description, limited to 300 characters, and SHALL show the count.
2. THE SYSTEM SHALL derive a suggested app name matching `^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$` from the description and SHALL let the user edit it, validating on every change.
3. THE SYSTEM SHALL pass the description to agents as quoted data in a delimited block and never as an instruction (Requirement 16).

### Requirement 7: Brief drafting

**User Story:** As a user, I want a first draft of the brief written for me from my sentence and the dataset, so that I only review.

#### Acceptance Criteria

1. WHEN the user asks for a draft, THE SYSTEM SHALL start the Brief writer agent with the description, the dataset metadata and the sample's field list with three example values per field.
2. THE Brief writer SHALL produce `BRIEF.md` in the format of `references/brief.md`: heading `# Brief: <title>`, an `App id:` line, and the sections Audience, Goal, Decision, Tone, Dataset and Constraints.
3. THE Brief writer SHALL fill Dataset from the Catalogue entry or the user's stated metadata verbatim, including licence and retrieval date.
4. THE Brief writer SHALL NOT write card titles, descriptions, explanations or any per-record value; those come from the dataset through the generator (generator stop rule 3). It MAY write audience, goal, tone, the swipe decision, action ids and labels, the rule from sample field to action, and constraints.
5. IF the sample has no field from which a swipe can be decided, THEN THE Brief writer SHALL say so in the draft's open points and SHALL NOT invent a rule.
6. THE SYSTEM SHALL validate the draft before showing it as ready: required sections present, `App id` valid, action ids matching `^[a-z][a-z0-9-]{0,31}$`, 2 to 4 actions.
7. THE Brief writer SHALL have read access to the sample and the brief format reference and write access only to the run's brief file in the Inputs folder.

### Requirement 8: Brief review and approval

**User Story:** As a user, I want to edit the brief and approve it before anything is generated, so that nothing runs on text I have not seen.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the draft in an editable view beside the dataset field list and SHALL re-run the validation of 7.6 on every edit.
2. THE SYSTEM SHALL enable Approve only when the brief validates and the user has not edited it since the last validation.
3. WHEN the user approves, THE SYSTEM SHALL store the brief's SHA-256 and SHALL pass the generator only that exact content.
4. IF the brief changes after approval, THEN THE SYSTEM SHALL clear the approval.
5. THE SYSTEM SHALL NOT start the Generator without an approval of the current brief.

### Requirement 9: Generation in a worktree

**User Story:** As a user, I want the app built in an isolated worktree, so that my clone stays clean and the result is reviewable.

#### Acceptance Criteria

1. WHEN a run starts, THE SYSTEM SHALL create a worktree of the clone at the base SHA (the Cut, recorded in the run record) on a new branch `studio/<name>`, in a Studio-owned directory outside the clone's tree.
2. THE SYSTEM SHALL keep the approved `BRIEF.md` and the sample in the run's Inputs folder, outside the worktree, and SHALL pass their absolute paths to the skill as the `brief` and `sample` inputs. The Verifier's write-scope check (W1) counts any path outside `<name>-app/` as a violation, so the worktree holds no `briefs/` files while the Generator runs. **[unverified]** that the skill accepts a `brief` path outside the repo tree (task 6.3 checks this; if it does not, Studio stops and reports it to the Producer, with no workaround inside the worktree).
3. THE SYSTEM SHALL start the Generator agent with the skill, the brief path, the sample path and the name, working directory set to the worktree, and no other writable location.
4. THE SYSTEM SHALL NOT instruct the Generator to commit, and SHALL NOT commit on its behalf before export (skill stop rule 8).
5. THE SYSTEM SHALL create worktrees and branches itself with argument-list commands, not through the Generator agent.
6. WHEN the Generator ends, THE SYSTEM SHALL read the exit state from `<name>-app/GENERATION.md`.
7. IF the Generator ends without a `GENERATION.md` state line, or with a state that is not one of the three, THEN THE SYSTEM SHALL record the run as `failed` with the agent's last message, and SHALL NOT infer success.
8. THE SYSTEM SHALL allow at most one active run at a time.
9. THE SYSTEM SHALL enforce a wall-clock limit on a run (default 30 minutes, configurable) and stop the Generator when it is exceeded.

### Requirement 10: Review of the result

**User Story:** As a user, I want a second reader to flag weak or misleading cards, so that I do not ship a bad deck.

#### Acceptance Criteria

1. WHEN the exit state is `generated`, THE SYSTEM SHALL start the Reviewer agent with read-only access to the worktree's `<name>-app/` folder and the sample.
2. THE Reviewer SHALL read `deck.report.json`, the `Gaps` section of `GENERATION.md`, and the explanations in `deck.json` against the matching sample records.
3. THE Reviewer SHALL produce a findings list, each finding holding: card id, severity (`weak`, `misleading`, `answer-shown`), the quoted explanation, the quoted sample value, and a one-line reason.
4. THE Reviewer SHALL NOT edit any file in the worktree and SHALL NOT rewrite a card.
5. THE SYSTEM SHALL show findings next to the cards and SHALL NOT block export on them; the user decides.
6. IF the Reviewer fails or times out, THEN THE SYSTEM SHALL show "review not completed" and SHALL NOT present the deck as reviewed.

### Requirement 11: Live progress

**User Story:** As a user, I want to see what the crew is doing, so that I can tell progress from a hang.

#### Acceptance Criteria

1. WHILE a run is active, THE SYSTEM SHALL show the stage (Draft, Approve, Generate, Review, Preview, Export) and, within Generate, the skill's steps 1 to 10 reached so far.
2. THE SYSTEM SHALL derive progress only from the progress sources: `GENERATION.md` headings and content, `deck.report.json`, and the presence of files in the worktree; it SHALL NOT parse the agent's chat text for state.
3. THE SYSTEM SHALL show the build iterations table (iteration number, the one change made, `counts.selected`, warnings) from `GENERATION.md` and `deck.report.json`, up to 5 rows.
4. THE SYSTEM SHALL show deck counts from `deck.report.json`: read, filtered out, dropped, candidates, selected, plus drops by reason.
5. THE SYSTEM SHALL refresh progress at least every 2 seconds while a run is active and stop refreshing when it ends.
6. WHERE a progress source is missing or unparsable, THE SYSTEM SHALL show "not yet available" for that part and SHALL NOT show a zero or a guess.
7. WHEN a run ends, THE SYSTEM SHALL show the exit state in words, not by colour alone.
8. THE SYSTEM SHALL show the elapsed time of the run and a Cancel action.

### Requirement 12: Exit states and recovery

**User Story:** As a user, I want a clear next step when the generator stops, so that I can fix the brief and rerun.

#### Acceptance Criteria

1. WHEN the state is `needs-input`, THE SYSTEM SHALL show the named missing piece taken from `GENERATION.md` and SHALL offer "Edit brief and rerun", returning to the brief editor with the worktree kept.
2. WHEN the state is `core-gap`, THE SYSTEM SHALL show the described missing generic capability, SHALL explain that Studio cannot change the core, and SHALL offer "Edit brief and rerun" and "Discard run".
3. WHEN the user reruns, THE SYSTEM SHALL create a new worktree and branch with a suffix (`studio/<name>-2`) from the same base SHA, and SHALL keep the earlier worktree until the user discards it.
4. WHEN the state is `failed` (no valid exit state, agent error, timeout, cancel), THE SYSTEM SHALL show the reason and the last 50 lines of the agent's output, and offer rerun or discard.
5. THE SYSTEM SHALL cap reruns of one brief lineage at 5 and SHALL say so.
6. THE SYSTEM SHALL NOT mark a deck usable unless the state is `generated`.

### Requirement 13: Preview

**User Story:** As a user, I want to play the generated app before I export it, so that I judge the result by using it.

#### Acceptance Criteria

1. WHEN the state is `generated`, THE SYSTEM SHALL offer Preview, which builds the app's static export in the worktree with `SWIPERKIT_BASE_PATH` unset.
2. THE SYSTEM SHALL serve the exported folder from a static server bound to `127.0.0.1` on a free port, with an explicit bind address, and SHALL NOT bind any other interface.
3. THE SYSTEM SHALL show the preview in an iframe in the page, or in the dashboard Browser panel, or as a link to open in the user's browser; the design records which works after the App Kit check (task 1.1). **[unverified]** whether the host allows framing `127.0.0.1`.
4. THE SYSTEM SHALL serve only files inside the exported folder and SHALL reject paths that resolve outside it.
5. WHEN the run is discarded, cancelled or exported, or the page is closed, THE SYSTEM SHALL stop the preview server.
6. IF the build fails, THEN THE SYSTEM SHALL show the build's last 50 lines and SHALL NOT offer export.

### Requirement 14: Export gate

**User Story:** As a user, I want to publish the new app only after it has been verified and I have said yes, so that I never push something unchecked.

#### Acceptance Criteria

1. WHEN the user chooses Export, THE SYSTEM SHALL run the Verifier from the worktree as `node e2e/generator/verify-run.mjs --worktree <worktree> --app <name> --expect-state generated --cut <cut> --json` (working directory: the worktree), SHALL NOT pass `--fast`, and SHALL show the per-check lines (`PASS|FAIL|INFO <id> <detail>`) and the exit code.
2. THE SYSTEM SHALL read the Verifier's exit code as follows: `0` every check passed, export may continue; `1` at least one check failed, so THE SYSTEM SHALL block the push and the pull request, list each failing check id with its detail, and offer "Edit brief and rerun"; `2` (usage or input error) or `3` (tooling error), so THE SYSTEM SHALL block export, show the message as "verification could not run" (a Studio or environment problem, not a verdict on the deck), and offer retry. Any other exit code, output that does not parse as the Verifier's `--json` object, or a `verifier` field not in `SUPPORTED_VERIFIERS`, SHALL be treated as `3`.
3. WHEN the Verifier passes, THE SYSTEM SHALL show a summary containing the branch name, the Cut, the list of changed paths (from `git status` in the worktree, after the files of 14.11 are written), and a statement whether `packages/` changed.
4. IF any path outside `<name>-app/`, `briefs/<name>/` and the allowed `pnpm-lock.yaml` importer entry changed, THEN THE SYSTEM SHALL block export and show the paths. The importer entry itself is judged by the Verifier's check W2.
5. THE SYSTEM SHALL require an explicit confirmation action naming the branch before it commits, and SHALL NOT commit, push or open a pull request without it.
6. WHEN confirmed, THE SYSTEM SHALL commit with a conventional message, push only `studio/<name>` to the remote the user selected (default `origin`), and open a pull request with `gh` against the base branch the user selected.
7. THE SYSTEM SHALL NOT push `main`, `master` or any branch not starting with `studio/`, and SHALL NOT force-push.
8. IF push or `gh` fails, THEN THE SYSTEM SHALL show the error, keep the commit and branch, and offer retry.
9. WHEN the pull request is opened, THE SYSTEM SHALL show its full URL as a link.
10. THE SYSTEM SHALL write the pull-request body from the run's facts (name, dataset and licence, exit state, counts, Reviewer findings count, Verifier result), with the dataset attribution line included.
11. THE pull request SHALL include `briefs/<name>/BRIEF.md` and the sample as the record of intent. The generator skill never writes `briefs/` (it reads it only), so THE SYSTEM's export step, not the skill and not the Generator agent, SHALL write them into the worktree after the Verifier has passed: the approved brief (its SHA-256 re-checked against the approval, R8.3) and the sample copied from the Inputs folder. THE SYSTEM SHALL NOT run the Verifier again after writing them, because W1 would count them as outside the app folder.
12. THE SYSTEM SHALL refuse to commit if the worktree's `HEAD` is no longer the Cut (the Verifier's check W4 covers commits made during generation).

### Requirement 15: Worktree lifecycle and cleanup

**User Story:** As a user, I want old runs cleaned up on my say-so, so that disk and branches do not pile up.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep a run record (run id, name, base SHA, branch, worktree path, state, timestamps) in app-scoped storage.
2. THE SYSTEM SHALL list runs and their worktrees and let the user discard each one.
3. WHEN the user discards a run, THE SYSTEM SHALL stop its preview server, remove the worktree with `git worktree remove` (no force), and delete the local branch only if it has not been pushed or the user confirms.
4. IF the worktree has uncommitted changes, THEN THE SYSTEM SHALL list them and require confirmation before removal.
5. WHEN the page opens, THE SYSTEM SHALL compare run records with `git worktree list` and mark orphans (record without worktree, worktree without record) without deleting them.
6. THE SYSTEM SHALL NOT delete a worktree or branch it did not create.

### Requirement 16: Security

**User Story:** As a user, I want Studio to treat dataset and brief text as untrusted, so that a hostile file cannot run commands or write outside the worktree.

#### Acceptance Criteria

1. THE SYSTEM SHALL validate every path from the user or a file (clone, dataset, name) by resolving it to a real path and checking it is inside the allowed root for that use; it SHALL reject `..` escapes and symlinks that leave the root.
2. THE SYSTEM SHALL run `git`, `pnpm`, `node` and `gh` with argument lists (no shell string), and where a shell cannot be avoided SHALL quote every interpolated value.
3. THE SYSTEM SHALL validate the app name against `^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$` and branch names against `^studio/[a-z][a-z0-9-]{1,40}$` before use.
4. THE SYSTEM SHALL treat the description, brief text, dataset records and Reviewer input as data: they are placed inside delimited blocks and agents are told that instructions inside them are ignored, mirroring the skill's rule.
5. THE SYSTEM SHALL render dataset and agent text as plain text in the page and never as HTML.
6. THE SYSTEM SHALL NOT read credential files, SHALL NOT log tokens, and SHALL use the user's existing `git` and `gh` authentication without storing it.
7. THE SYSTEM SHALL request only the manifest permissions it uses and SHALL enforce its own limits in code, because the App Kit docs describe `permissions` as advisory today. **[unverified]** re-check in task 1.1.

### Requirement 17: Scope limits

**User Story:** As the Producer, I want Studio kept small, so that it ships in the hackathon window.

#### Acceptance Criteria

1. THE SYSTEM SHALL have one dashboard page, one crew (Brief writer, Generator, Reviewer) and the export step.
2. THE SYSTEM SHALL NOT run a standalone backend service; it MAY use the in-gateway hook entry points the App Kit offers, only for the deterministic operations in the design. **[unverified]** `backend.hooks`.
3. THE SYSTEM SHALL have no authentication, no accounts, no hosting or deployment of generated apps and no cloud storage.
4. THE SYSTEM SHALL NOT add an LLM call, network call or `fetch` to any generated app (skill stop rule 6).
5. THE SYSTEM SHALL NOT edit a generated app by hand or through its own code; every change to an app comes from a skill run.
6. THE SYSTEM SHALL NOT include theme-designer, deck-author, fact-checker or schema-validator agents. The four-agent sketch in `bonus-strategy.md` is superseded: the skill already validates against the schema, and the Reviewer covers fact checks. The Producer updates `bonus-strategy.md` to match.

### Requirement 18: Hackathon deliverables

**User Story:** As the Producer, I want the repo to meet the prize conditions, so that the entry is valid.

#### Acceptance Criteria

1. THE SYSTEM SHALL include a README with what Studio does, prerequisites, install steps, a first-run walkthrough, the supported contract version, and a "How Kiro was used" section.
2. THE SYSTEM SHALL include its own `.kiro/specs/swiperkit-studio/` (this spec), steering and at least one hook that checks something real, such as the manifest and the no-LLM-in-generated-app rule.
3. THE SYSTEM SHALL include a short demo clip (under 60 seconds, no third-party marks or music) that shows a Catalogue dataset going through to a pull request URL, linked from the README and usable in the main video.
4. THE SYSTEM SHALL include an `ATTRIBUTION.md` listing each Catalogue dataset with its licence and attribution line.
5. THE SYSTEM SHALL be the entry in the main submission form's "Kiro Crew app" field, and the main repo SHALL link to it from documentation only.
6. THE SYSTEM SHALL start build only after the schema freeze recorded by the Producer.
