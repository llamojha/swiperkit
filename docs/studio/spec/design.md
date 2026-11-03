Status: draft

# Design: swiperkit-studio

Studio is a thin shell around the existing generator skill. Language models do the creative work (brief, generation, review). Deterministic code does everything that touches git, the filesystem, ports or the network. The page shows what is on disk.

## Overview

```text
 Dashboard page  /apps/swiperkit-studio   (React, App Kit ESM bundle)
   │ useAppApi (HTTP)            │ spawn / status of agents
   ▼                              ▼
 Ops module (in-gateway Python,   Agents (Kiro Crew, app-namespaced)
 backend.hooks.routes)             brief-writer  generator  reviewer
   │ argv-only subprocess              │ shell + file tools, cwd = worktree
   ▼                                   ▼
 clone ──git worktree──► <studio-dir>/runs/<run-id>/   branch studio/<name>, cut = base SHA
                          ├─ <name>-app/  (GENERATION.md, deck.report.json, deck.json, out/)
                          └─ briefs/<name>/  written by export only, after verification
 <studio-dir>/inputs/<run-id>/   approved BRIEF.md + sample (outside the worktree)
```

Everything marked **[unverified]** is confirmed or replaced in task 1.1. The fallback when the Ops module is not available is in "Risks".

## App directory layout

```text
swiperkit-studio/
  app.json
  README.md  ATTRIBUTION.md  LICENSE
  agents/        brief-writer.json  generator.json  reviewer.json
  skills/        studio-brief-writer/SKILL.md   studio-reviewer/SKILL.md
  backend/       ops/__init__.py  routes.py  paths.py  runs.py  git_ops.py
                 progress.py  preview.py  verify.py  export.py  contract.py
  catalogue/     catalogue.json  <dataset-id>/sample.(json|jsonl|csv)
  ui/            package.json  vite.config.ts  src/App.tsx  src/stages/*.tsx
  tests/         backend/  ui/
  .kiro/         specs/swiperkit-studio/  steering/  hooks/
```

The generator skill is not in this tree. Studio reads it from the clone (R1.5).

## Manifest sketch

Keys follow `docs/app-kit/manifest-reference.md`; values are a plan, not a tested file.

```json
{
  "name": "swiperkit-studio",
  "version": "0.1.0",
  "displayName": "SwiperKit Studio",
  "description": "Turn a licensed dataset into a new SwiperKit app with a small crew of agents.",
  "license": "MIT",
  "agents": ["agents/brief-writer.json", "agents/generator.json", "agents/reviewer.json"],
  "skills": ["skills/studio-brief-writer", "skills/studio-reviewer"],
  "ui": { "entry": "dist/index.mjs",
          "pages": [{ "route": "/apps/swiperkit-studio", "label": "SwiperKit Studio", "icon": "Layers" }] },
  "backend": { "hooks": { "routes": "backend.ops.routes:register_routes" } },
  "permissions": { "api": ["/api/apps/swiperkit-studio"], "storage": true, "spawn": true, "network": false },
  "dependencies": { "commands": ["git", "node", "pnpm", "gh"] },
  "setup": { "onInstall": "cd ui && npm install && npm run build" }
}
```

Open points for 1.1: `permissions.spawn` semantics for a page, whether `network: false` blocks `git push` and `gh` run by the Ops module (the docs say permissions are advisory), and the exact `backend.hooks` route registration signature.

## Why an Ops module

A page cannot run `git` and a model should not be trusted with `git push`. The Ops module is a small Python package loaded in the gateway through `backend.hooks` (no standalone server, R17.2). It exposes narrow routes under `/apps/swiperkit-studio/api/` and runs commands with `subprocess.run([...], shell=False)`. Agents get shell access only for the commands the skill itself runs (`node`, `pnpm`, `git status` inside the worktree).

| Route | Does | Requirements |
|---|---|---|
| `POST /clone/check` | Resolve path, verify layout, read `contract-version`, check against `SUPPORTED_CONTRACTS` | 3, 4 |
| `GET /catalogue` | Return entries without samples' full content | 5 |
| `POST /dataset/inspect` | Parse a chosen file, count records, field fill share, 3 examples per field | 5 |
| `POST /brief/validate` | Check sections, `App id`, actions | 7.6, 8 |
| `POST /runs` | Re-check contract, create worktree and branch at the cut, write brief and sample to the Inputs folder | 4, 8, 9 |
| `GET /runs/<id>/progress` | Parse the progress sources | 11 |
| `POST /runs/<id>/finish` | Read exit state from `GENERATION.md`, set run state | 9.6, 9.7, 12 |
| `POST /runs/<id>/preview` | Build export, start 127.0.0.1 server | 13 |
| `POST /runs/<id>/verify` | Run the Verifier with the arguments in "Export", map its exit code | 14.1, 14.2 |
| `POST /runs/<id>/export` | Write `briefs/<name>/`, commit, push `studio/<name>`, `gh pr create` (needs `confirm` token) | 14 |
| `DELETE /runs/<id>` | Stop preview, remove worktree, maybe delete branch | 15 |

## Agent roster

Agent JSON uses the documented fields (`name`, `model`, `description`, `prompt`, `tools`). Per-agent tool restriction beyond `tools` is **[unverified]**; where the platform cannot enforce a limit, the Ops module enforces it by only handing the agent paths it validated, and the Reviewer's read-only rule is checked afterwards by comparing `git status` before and after (R10.4).

| Agent | Input | Output | Tools it needs | Must not |
|---|---|---|---|---|
| `brief-writer` | Description in a data block, dataset metadata, field list with 3 examples each, `references/brief.md` text | `BRIEF.md` in the run's Inputs folder | read sample and format reference; write one file | invent per-record values (R7.4); read outside the Inputs folder |
| `generator` | Skill path in the clone, `brief` path, `sample` path, `name` | `<name>-app/` and `GENERATION.md` in the worktree | file read/write and shell, cwd = worktree | commit, push, write outside `<name>-app/` and the lockfile importer entry (skill contract) |
| `reviewer` | `deck.report.json`, `GENERATION.md` Gaps, `deck.json`, sample | `findings.json` outside the worktree, in the run's Studio folder | read only | edit any file in the worktree |

The `generator` prompt is short on purpose: it names the skill and the four inputs and says nothing about how to generate. The skill is the procedure (R3.5). The `brief-writer` and `reviewer` prompts are skills of their own, so their rules are versioned and testable.

The page starts agents through the SDK `spawn(task, agent)` call and watches `subagent_done` events **[unverified]**. The page does not read agent chat for state (R11.2); it uses the exit state and files only.

## Page states

One page, one state machine. Each state names what the user can do and which requirement it serves.

| State | Shows | Actions |
|---|---|---|
| `setup-needed` | Missing tools, clone not bound, or contract refused | Bind clone, recheck (R2, R3, R4) |
| `choose` | Catalogue cards with licence; local file with licence form; description field; name | Continue when valid (R5, R6) |
| `drafting` | Brief writer progress | Cancel |
| `review-brief` | Editable brief, dataset field list, validation messages | Approve, Redraft (R8) |
| `generating` | Steps 1 to 10, iteration table, deck counts, elapsed time | Cancel (R11) |
| `needs-input` / `core-gap` | Named missing piece or gap, link to the `GENERATION.md` section | Edit brief and rerun, Discard (R12) |
| `reviewing` | Reviewer progress | Cancel |
| `result` | Counts, Reviewer findings next to cards, state in words | Preview, Export, Discard |
| `previewing` | Preview frame or link, build output on failure | Stop preview, Export |
| `verifying` | Verifier output | none |
| `confirm-export` | Branch, base SHA, changed paths, `packages/` status | Confirm and push, Back (R14) |
| `done` | PR URL | New deck |
| `failed` | Reason, last 50 lines | Rerun, Discard (R12.4) |
| `runs` | Run list with orphans | Discard (R15) |

Text from datasets and agents is rendered through text nodes only (R16.5). State is never conveyed by colour alone (R11.7).

## Worktree lifecycle

Studio folder: app-scoped storage directory (location **[unverified]**), never inside the clone.

1. `POST /runs` checks the contract again, validates the name, resolves the base SHA with `git rev-parse`, and runs `git -C <clone> worktree add -b studio/<name> <studio-dir>/runs/<run-id> <base-sha>`. The clone's checked-out branch and working tree stay as they were.
2. The Ops module records the base SHA as the run's cut and writes the approved `BRIEF.md` (hash checked) and the sample to `<studio-dir>/inputs/<run-id>/`, outside the worktree. The Generator gets those absolute paths as `brief` and `sample`. The worktree gets no `briefs/` files at this point: the Verifier's check W1 fails any path outside `<name>-app/` (the lockfile importer aside), and the skill never writes `briefs/`. Whether the skill accepts a `brief` path outside the repo tree is **[unverified]**; task 6.3 tests it, and if it does not, Studio stops and the Producer decides (no hidden copy into the worktree).
3. `pnpm install` is run by the skill (its step 2) inside the worktree. A cold install can be slow; the 30-minute limit includes it. Whether to pre-warm with a shared store is an open question.
4. Generator and Reviewer run with cwd in the worktree.
5. Export writes `briefs/<name>/` into the worktree, commits, pushes the branch, and opens the PR.
6. Discard: stop the preview, `git worktree remove <path>` without `--force`, then `git branch -d studio/<name>` (not `-D`) unless the user confirms deletion of an unmerged, unpushed branch.
7. Reruns create `studio/<name>-2` and so on from the same base SHA. Earlier worktrees stay until discarded. At most 5 per lineage, at most 1 active.
8. On page open, `git worktree list --porcelain` is compared with run records; differences are shown as orphans and never deleted automatically.

## How progress is read

`GET /runs/<id>/progress` reads files in the worktree and returns a typed object. Nothing in it comes from chat.

| Source | What is read | Result |
|---|---|---|
| `<name>-app/GENERATION.md` | `State:` line; headings Brief, Sample, Decisions, Build iterations, Look and words, Tests, Core untouched, Gaps; Build iterations content; Gaps text | Stage, steps reached, iteration rows, named missing piece |
| `<name>-app/deck.report.json` | `deck.counts`, `deck.drops`, `deck.balance`, `warnings` (shape in `references/report.md`) | Counts and warnings |
| Files on disk | existence of `deck.json`, `theme.css`, `e2e/<name>.spec.ts`, `out/` | Step markers when `GENERATION.md` is not yet written |
| `git status --porcelain` in worktree | changed paths, `packages/` untouched | Export summary |

Rules: the skill writes `GENERATION.md` fully at step 10, and starts it in step 1, so mid-run it can be partial. The parser tolerates missing headings and reports "not yet available" (R11.6). The `State:` line is trusted only when it is exactly one of `generated`, `needs-input`, `core-gap`. The parser version is pinned to contract version 1; a new contract needs a new parser and a `SUPPORTED_CONTRACTS` change. The page polls every 2 s; if App Kit events can push file changes, polling is replaced **[unverified]**.

Heading names in `GENERATION.md` come from the template and the skill (step 10). If they change, the contract-version should change; the parser test fixture is a real `GENERATION.md` from a committed run in the clone (for example `recycle-app`).

## Preview

1. Ops module runs `pnpm --filter <name>-app build` in the worktree with `SWIPERKIT_BASE_PATH` unset. Build output is `<name>-app/out/` (static export, app-generator R1.3).
2. It starts a Python `http.server` subclass limited to that folder, bound to `127.0.0.1`, port chosen by the OS, started and stopped by the Ops module and tracked in the run record.
3. The page shows the URL. Display options, decided in task 1.1: (a) `<iframe>` in the page if the host CSP allows `127.0.0.1` framing; (b) the dashboard Browser panel, which today only opens public URLs unless the user lists the origin in its settings; (c) a link opened in the user's browser. Option (c) always works and is the fallback. Studio does not ask users to change security settings.
4. The server is killed on discard, cancel, export, run replacement and gateway shutdown (`on_shutdown` hook).

## Export

The Verifier is `e2e/generator/verify-run.mjs` from the generator-tests spec, run from the copy committed at the cut, so it always matches that tree's skill contract. Studio does not vendor it (the generator-tests design suggests vendoring; running the committed copy removes the version drift that vendoring has to manage, and the Producer can overrule). Studio never edits it (R3.6).

1. `POST /runs/<id>/verify` runs, with cwd = worktree, argument list, no shell:

   ```text
   node e2e/generator/verify-run.mjs --worktree <worktree> --app <name> --expect-state generated --cut <cut> --json
   ```

   This is the manifest-free form of the generator-tests "Reuse by SwiperKit Studio" call. `--expect-state generated` (rather than `any`) because export is offered only for `generated` (R12.6); L4 then checks the log's state. `--cut` is the base SHA recorded at worktree creation, so L3 requires the log's `Base:` to equal it. No `--fast`, so the G group (`pnpm check`, `deck:check`, the app e2e) really runs. Timeouts inside the Verifier add up to about 23 minutes in the worst case (G1 600 s, G2 120 s, G3 600 s, P3 60 s); the route has its own 30-minute limit and the page shows the `verifying` state with elapsed time.
2. Exit codes, as defined by generator-tests:

   | Exit | Meaning there | Studio does |
   |---|---|---|
   | 0 | Every check passed | Continue to step 3 |
   | 1 | A check failed, or a command timed out | Block. List each `FAIL` check id and detail (for example `W1`, `G3`, `L5`). Offer "Edit brief and rerun" (R14.2) |
   | 2 | Usage or input error (worktree not a git worktree, `--cut` unreachable) | Block. "Verification could not run". Studio's own fault; offer retry |
   | 3 | `git` or `pnpm` cannot start, or a file cannot be read | Block. Same as 2, naming the tool |
   | other, or no parseable JSON, or `verifier` not in `[1]` | n/a | Treated as 3 |

   Studio reads the JSON object (`verifier`, `skillContract`, `state`, `mode`, `iterations`, `cut`, `checks[]`, `exit`) and requires `exit` to equal the process exit code. Check ids are the stable contract: W1 to W4, L1 to L6, M1, M2, P1 to P3, G1 to G5. `INFO` rows (`IT`) are shown but never block. Output is shown as plain text.
3. After a pass, the Ops module writes `briefs/<name>/BRIEF.md` (SHA-256 checked against the approval) and the sample from the Inputs folder into the worktree. The generator skill reads `briefs/` and never writes it, so this is Studio's export step and not the Generator's. The Verifier is not run again afterwards: W1 would flag these files. The Ops module then compares `git status --porcelain` with the allowed set: paths under `<name>-app/`, paths under `briefs/<name>/`, and the `pnpm-lock.yaml` importer entry (already judged by W2). `packages/` or anything else blocks export (R14.4). It also requires the worktree's `HEAD` to equal the cut (R14.12).
4. The confirm step is a request carrying a one-time token that the Ops module issued in the summary response. The token names the run and branch. Without it the export route refuses.
5. `git add` with explicit paths (`<name>-app/`, `briefs/<name>/`, `pnpm-lock.yaml`), then `git commit -m "feat(<name>-app): generate <name> deck from <dataset>"`, then a push of `studio/<name>` to the chosen remote with an explicit refspec and no force, then `gh pr create --base <base> --head studio/<name> --title ... --body-file <file>`.
6. The PR body is written from run facts and includes the attribution line and the Verifier result. It is written to a file and passed with `--body-file`, so no user text goes through a shell string.
7. The PR URL from `gh` is shown. A push or `gh` failure keeps the commit and branch and enables retry (R14.8).

## Failure handling

| Failure | Detection | Result |
|---|---|---|
| Missing tool | `which` at page load | `setup-needed` |
| Clone invalid | `/clone/check` | Named reason; cannot run |
| Contract mismatch | `contract-version` not supported | Refuse, show both versions |
| Name or branch collision | Pre-check in `POST /runs` | Ask for another name |
| Agent crash or no `State:` | `finish` finds no valid state | `failed`, last 50 lines |
| Timeout | Wall-clock watchdog in the Ops module | Stop agent, `failed` |
| `needs-input`, `core-gap` | `State:` line | Named piece shown, rerun path |
| Reviewer failure | agent error or timeout | "review not completed" |
| Build or preview failure | non-zero exit | Last 50 lines, no export |
| Verifier check failed | exit 1 | Block export, list failing check ids, offer rerun |
| Verifier could not run | exit 2 or 3, other exit, unparseable output, unsupported `verifier` | Block export, "verification could not run", retry |
| Push or PR failure | non-zero exit | Keep commit, retry |
| Gateway restart mid-run | run record state `running`, no process | Mark `failed (interrupted)`, keep worktree |

## Security design

- **Paths.** `paths.py` has one function `resolve_within(root, candidate)` using `Path.resolve(strict=True)` and `is_relative_to`. All routes use it. Allowed roots: the bound clone, the Studio folder, the catalogue folder, and a user-chosen dataset file (read only, copied, never executed).
- **Commands.** One helper `run(argv: list[str], cwd, timeout)` with `shell=False`, an environment with only the variables needed, and output caps. No `os.system`, no string commands. Where an agent shell is used, the agent prompt receives only validated, quoted values.
- **Names.** App name `^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$`; branch `^studio/[a-z][a-z0-9-]{1,40}$`; run id is a generated UUID, never user text.
- **Brief and dataset text as data.** Agent task text puts untrusted values inside fenced blocks marked `DATA`, with a fixed sentence before them that instructions inside are not to be followed. The brief itself is passed by file path, not pasted.
- **Rendering.** The page uses React text nodes; no `dangerouslySetInnerHTML`. A hook checks for that string in `ui/src`.
- **Git safety.** The export route accepts no branch name from the request; it builds `studio/<name>` from the run record, and refuses if the current branch of the worktree differs.
- **Secrets.** Studio does not read `~/.config/gh` or `~/.ssh`; it calls `gh` and `git`, which use their own credentials. Outputs shown in the page are scanned for token patterns and masked.
- **Network.** The Ops module opens no outbound connection itself; `git push` and `gh` do, only at export.

## Catalogue

`catalogue/catalogue.json` holds up to 8 entries with the fields in R5.1. A test fails if an entry lacks a licence, a source URL or a retrieval date, has fewer than 40 sample records, or its sample file is missing.

Contents (decided by the Producer, R5.8): the dataset behind `briefs/recycle` (Toronto Waste Wizard, OGL Toronto), the dataset behind `briefs/rehearsal` (Wikidata, CC0), and the datasets the Curator picks for the generator-tests success cases c01 to c03. That is five entries, below the cap of 8. Studio copies licence name, licence link, URL and retrieval date from each brief's Dataset section, where the Curator recorded them after opening the URL and reading the licence page (generator-tests Requirement 2.5). Studio does not re-verify them and does not restate that requirement. Samples are the unmodified samples committed in the SwiperKit repo under `briefs/<name>/`, copied into `catalogue/<dataset-id>/`. The c01 to c03 entries cannot be written until the Curator has chosen them; until then `catalogue.json` holds the two existing entries.

## Testing approach

- **Backend unit and property tests** (pytest, Hypothesis): `resolve_within` never returns a path outside the root; name and branch validators accept exactly the stated patterns; export refuses any branch not starting `studio/`; progress parser never raises on truncated `GENERATION.md` (fuzzed prefixes).
- **Integration test**: a throwaway git repo with a stub skill and stub generator output proves worktree create, progress, finish, discard, orphan detection, with the clone's `git status` unchanged.
- **Export test**: a local bare repo as remote and a fake `gh` on PATH; checks the exact argv and that no push happens without the token.
- **UI tests**: state machine transitions; text rendering of hostile strings (`<img onerror>`).
- **Contract test**: against a real `SKILL.md` from the clone, version 1 passes; a copy with version 2 is refused.
- **Verifier mapping test**: a stub `verify-run.mjs` returns each exit code (0, 1, 2, 3, 7), malformed JSON and `verifier: 2`; the export route allows only exit 0 with a matching JSON object. A later test runs the real Verifier once generator-tests has landed.
- **One real end-to-end run** recorded for the demo and the README.

## Risks

| Risk | Mitigation |
|---|---|
| `backend.hooks` or `spawn` from a page not usable as assumed | Task 1.1 decides before build. Fallback: the page asks a single "studio-runner" agent to run the Ops operations as scripts, the same code behind a CLI. Slower, same safety rules |
| Verifier is not ready | Studio depends on generator-tests; export is the last task and can be built against a stub script with the same arguments, exit codes and `--json` shape as the generator-tests design |
| Skill rejects a `brief` path outside the repo tree | Task 6.3 tests it first. If it does, the Producer decides; Studio does not copy `briefs/` into the worktree during generation because W1 would fail |
| `pnpm install` per worktree is slow and disk-heavy | Show the step; measure in task 6; consider a shared store |
| Generator run takes long or loops | Wall-clock limit, skill's own 5-iteration cap |
| Skill output headings change | Contract version guard and fixture test |
| Permissions advisory only | Studio enforces its limits in code (R16.7) |
