# Generator rehearsal: Instrument Families

Rehearsal of the `swiperkit-app-generator` skill on `briefs/rehearsal/BRIEF.md` (Wikidata, CC0), for the demo (app-generator Req 13.2, 13.3). Run by the QA crew mate on 2026-11-02 in a scratch worktree cut from `8ef21fb`, following `.kiro/skills/swiperkit-app-generator/SKILL.md` step by step. The rehearsal app was not committed and the scratch worktree was removed.

The `new-swiperkit-app` hook was not fired: it is an IDE hook (`userTriggered`) and this run was a Kiro Crew mate reading the skill directly, the same way the Which Bin? run was. Beat 2 below is therefore shown from the hook file, not from a live trigger.

## Outcome

| | |
|---|---|
| Exit state | `generated` |
| Time | 3 min 27 s wall clock, from `git worktree add` to the green `pnpm check`, the green e2e and the written `GENERATION.md` (17:02:27 to 17:05:54 CET) |
| Build iterations | 1 (first build healthy, no change needed) |
| Report counts | read 46, filtered out 0, dropped 4 (`no-rule-matched`), candidates 42, requested 24, selected 24 |
| Selected per answer | strings 8, wind 8, percussion 8 (14 available each) |
| Warnings | none |
| `deck:check` | exit 0 |
| App tests | `pnpm --filter instruments-app test`: 17 passed, 1 skipped |
| Repository check | `pnpm check`: exit 0 (1076 tests passed, 5 skipped) |
| e2e | `instruments-app/e2e/instruments.spec.ts`, template CONFIG block only: 7 passed (390x844 and 320x568 included) |
| Core untouched | `git diff --stat 8ef21fb -- packages/` empty, `git status --porcelain -- packages/` empty, `pnpm check:boundaries` passed |
| Files outside the app folder | `pnpm-lock.yaml` only (new importer, allowed by skill step 2) |

For comparison, the Which Bin? run took about 5 minutes.

## Demo beats

| # | Beat | What to show | Evidence from this run |
|---|---|---|---|
| 1 | Brief | `briefs/rehearsal/BRIEF.md`: the Decision table (three actions, directions, keys) and the sentence that the filter language has no "starts with" | The brief is the only input besides `sample.json`; it states the limit on purpose |
| 2 | Hook | `.kiro/hooks/new-swiperkit-app.kiro.hook` (userTriggered, asks the agent to use the skill) and `generated-app-guard.kiro.hook` (fileEdited on `*-app/**`, runs the core-untouched proof) | Both hook files parse as JSON and use the same keys as the other three hooks (the userTriggered one has no `patterns`, as expected). Not fired live in this run |
| 3 | Configs | `deck.config.ts` (10 lines of map and select) and `swiper.config.ts`: the rules use three `in` lists of exact `hs` codes (10, 13 and 12 values) because the language cannot say starts-with | The skill said what to do in step 5; no custom function, `registry.ts` untouched |
| 4 | Report iteration | `pnpm --filter instruments-app deck:build`, then `deck.report.json` | `deck.json: 24 cards (46 read, 0 filtered out, 4 dropped, 42 candidates)`, rule hits 14 / 14 / 14, 8 per answer, 0 warnings. The 4 drops are the electrophones (synthesizer, theremin, electric guitar, Hammond organ): rules decided, not hand labels |
| 5 | App | `pnpm --filter instruments-app build`, serve `out/`, play with ArrowLeft, ArrowRight and ArrowUp; toggle Haunted | Lilac and plum palette, distinct from the other three apps. Card shows only the instrument name; the family appears only in the feedback |
| 6 | Proof | The three commands from skill step 9, then the e2e run | Both `packages/` commands print nothing, `Boundary check passed: packages/ are domain-free and app-independent.`, 7 e2e tests green |

Suggested screen order: brief, hook file, the two configs side by side, the report, the running app, the proof output.

## Skill wording gaps hit

None stopped the run. Wording to fix in the skill (not edited here):

1. **App name.** The Contract says the name defaults to the brief's folder name. For `briefs/rehearsal/` that gives `rehearsal-app`, which says nothing about the game. I passed `instruments` as the optional `name`. The skill should say where the name comes from when the brief's folder is not the app name (for example a `Name:` line in the brief), or say that the caller must pass it.
2. **Root files.** The Contract still says the run "never writes root files" and checklist item "Nothing was written outside `<name>-app/`" has no exception, but step 2 now allows the `pnpm-lock.yaml` importer. The Contract row and the checklist box should name the lockfile as the one exception, or every run has to strike a box.
3. **Explanation from a fragment.** Wikidata descriptions are lowercase fragments ("percussion musical instrument"). Step 5 says `explanation` is shown after the answer but not how to make a fragment read as a sentence when `map` cannot capitalise. I used a template with a fixed lead ("From Wikidata: {itemDescription}. Hornbostel–Sachs code {hs}."). The skill could suggest that pattern.
4. **Source text quality.** Some Wikidata descriptions are odd ("any unspecified or undetermined member of the clarinet family" for clarinet; a 280-character one for marimba). The skill says never invent values, so they are shown as published. The skill does not say whether to drop such cards or flag them in the log. I flagged them here only.
5. **Stub vs real request in `fetch.mjs`.** Step 4.4 begins "Replace the stub ... with the real request" and then allows keeping the stub for SPARQL. The two sentences read as a rule and its exception; a one-line "for SPARQL or login, keep the stub" first would be quicker to follow.

## Independent core-untouched proof for Which Bin? (task 6.2)

Re-run by QA on `crew/qa/g6-recycle` (cut from `8ef21fb`). `Base:` in `recycle-app/GENERATION.md` is `e881bb8a2e5856b692efc181d017ee39cc872449`. The generation commit is `bf23bab` (`feat(recycle-app): generate Which Bin? ...`, 16:11), followed by `ecea0e8` (lockfile importer).

```text
$ git diff --stat e881bb8 bf23bab -- packages/
(no output)
$ git log --format=%H e881bb8..bf23bab -- packages/
(no output)
$ pnpm check:boundaries
Boundary check passed: packages/ are domain-free and app-independent.
```

`git diff --stat e881bb8 -- packages/` on the current branch tip is not empty: it lists `packages/ui/src/gesture/motion.ts` and `packages/ui/src/styles/swiperkit.css`, from four `fix(ui)` commits (`de1495b`, `820f3aa`, `c31ffd5`, `d51e2c0`, 16:26 to 16:43). All four are descendants of `bf23bab`, so they came after the generation and are the UI fixes, not part of it. The `Base:` diff is only empty on the generation commit, not on later tips.

The `generated-app-guard` hook did not run during generation. The generation ran as a Kiro Crew mate following the skill directly, and an IDE hook cannot fire there. The proof above is a manual re-run, not hook history.
