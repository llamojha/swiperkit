---
title: "The brief that made my Kiro app generator refuse: building SwiperKit"
published: false
description: "One skeleton, four swipe apps. How a guard script, a generator skill and a refusal (core-gap) proved the core is generic, with the commands to repeat it."
tags: kiro, kiroween, hackathon, typescript
---

This post was written as part of the Kiroween 2026 hackathon (category: Skeleton Crew).

I wanted people to learn by doing something interactive, not by reading about it. I also love how swiping left or right feels, so I built SwiperKit to put the two together: any dataset becomes a swipe game that teaches.

The first real brief I gave its app generator did not produce an app. It produced a refusal.

![The generator's final message: State core-gap, with the two missing capabilities named](https://raw.githubusercontent.com/llamojha/swiperkit/main/docs/hackathon/submission/img/core-gap-stop.png)

I was happy to see it. That refusal is the best evidence I have that the core is generic, and this post shows how the pieces fit, with the commands to repeat each step.

Four apps are live, free, with no login, at [swiperkit-llamojhas-projects.vercel.app](https://swiperkit-llamojhas-projects.vercel.app): FoodSense, TravelTaste, Which Bin? and Launch Week. The code is at [github.com/llamojha/swiperkit](https://github.com/llamojha/swiperkit) (MIT). There is a [short demo video](https://youtu.be/7Zou_spEeNo) too; its narration is AI generated with Amazon Polly.

![Launch Week: three bars (Budget, Trust, Time) and the card that just changed them](https://raw.githubusercontent.com/llamojha/swiperkit/main/docs/hackathon/submission/img/launch-week-bars.png)

## The skeleton

```text
packages/schema/    Zod schemas for the app definition
packages/core/      framework-free engine: order, effects, scoring, results
packages/data/      build-time pipeline: map, select, report
packages/ui/        React card stack, gestures, buttons, keyboard
templates/next-app/ the folder every app is copied from
```

An app is a folder such as `foodsense-app/`. It holds a `deck.config.ts` (how raw records become cards), a `swiper.config.ts` (mode, actions, rules, result, theme) and a committed `deck.json`. A deck goes through five stages, written down in `docs/decisions/0002-from-dataset-to-game.md`: map, select, order, effects, result. The first two run at build time. Each stage is data, and each has one escape hatch: a named function the app registers. The core never imports app code.

Swipe directions mean nothing to the core. An action is an id, a label, a direction and a key: `recycle`, `garbage` and `compost` in Which Bin?, `accept` and `deny` in Launch Week.

Three modes cover the four apps. Classification (FoodSense, Which Bin?) has right answers and a score. Preference (TravelTaste) has none and builds a weighted profile. Bars, `meters` in the config (Launch Week), gives every card a change for each bar under each action. A run can end early when a bar hits its limit, and the result lists lessons.

## A script keeps the core honest

I did not trust myself, or an agent, to remember "no domain words in `packages/`". So `scripts/check-boundaries.mjs` (66 lines) runs inside `pnpm check`:

```js
const BASE_WORDS = ["food", "foodsense", "nutrition", "broccoli", "travel", "traveltaste", "destination", "itinerary"];
// plus each app's boundary-words.json, so a new app extends the guard
```

It also fails if `packages/` imports a `*-app` folder, if core, schema or data import React or Next.js, or if `packages/ui` imports Next.js. Each app lists its own words in `boundary-words.json`. Launch Week's is `["warranty","audit","overtime","mentoring","sponsor","chairs","reporter"]`. Adding an app widens the guard and nobody edits the script.

The same rule sits in `.kiro/steering/structure.md`, so Kiro reads it before it writes. The steering file asks. The script enforces.

## The generator skill

`.kiro/skills/swiperkit-app-generator/SKILL.md` is the part I would copy into another project. It is at contract version 2.

The input is `briefs/<name>/BRIEF.md` plus a sample of at least 40 records. The output goes only inside `<name>-app/`, plus one lockfile entry. A run ends in one of three states, written to `<name>-app/GENERATION.md`:

- `generated`: the app exists and the checks pass.
- `needs-input`: something is missing, and the log names it.
- `core-gap`: the core lacks a generic capability, and the log describes it.

Nine stop rules guard the run. Two matter most. Rule 2: never weaken a test, a check or the schema to make something pass. Rule 9: an answer must come from a rule or a trait effect over mapped fields, never from a value a data script computes. If the rule language cannot express a decision, the run stops. Without rule 9 a green run proves only that the agent found a workaround.

To run it, write the brief (Audience, Decision and Dataset sections), put the sample next to it, and ask Kiro in this repo:

```text
Use the swiperkit-app-generator skill on briefs/<name>/BRIEF.md
```

The Dataset section must name a licence with a link and a retrieval date, or the run stops with `needs-input`. For bars you add a table:

```text
## Meters
| Id | Label | Start | Min | Max | Ends the run at |
| `budget` | Budget | 50 | 0 | 100 | min |
Columns: amounts `<action>_<meter>` (for example `accept_budget`), lessons `lesson_<action>`, fallback explanation `note`.
```

Launch Week has three rows: Budget, Trust and Time. The sample CSV then carries every amount and every lesson line, one pair per card. Nothing is computed at run time. Register the app on the site (two edits, in the README under "Create a new app"), then:

```sh
pnpm install
pnpm check
pnpm build:site
pnpm test:e2e
```

The last proof is one line: `git diff --stat <base> -- packages/` must print nothing. The base is the commit the run started from, not `git merge-base HEAD main`, which on a phase branch would include the whole phase.

![Terminal: git diff --stat for packages prints nothing](https://raw.githubusercontent.com/llamojha/swiperkit/main/docs/hackathon/submission/img/empty-packages-diff.png)

## The brief that made it stop

The college-majors brief (`briefs/college-majors/`, a US dataset under CC BY 4.0) wanted four traits from numeric columns. Two were impossible in the core as it stood. "Pay range" is the 75th percentile column minus the 25th, and the map had no arithmetic across fields. "Job security" should rise when the unemployment rate falls, but a trait scale needed `min < max`, so a weight could only rise with its field.

The agent stopped with `core-gap` after 4 min 37 s of wall time (some of it waiting) and wrote the smallest fix for each. It could have computed the range in `data/prepare.mjs` and flipped a sign in a script. Rule 9 forbids that, and the rule did its job.

So an agent in the spec-writing role (the Spec Architect, in Kiro Crew terms) added three generic trait sources instead (commit `c1c4614`, merged in `979ca38`):

```text
{ field, scale: [from, to] }                       from > to makes the weight fall as the field rises
{ fields: [a, b], combine: "difference", scale }
{ fields: [a, b, ...], combine: "mean", scale }    2 to 8 fields
```

A fresh agent then ran the unchanged brief. It used `Unemployment_rate` with scale `[0.12, 0.01]` for security and `P75th` minus `P25th` for range, and passed 20 of 20 checks in 7 min 21 s (`docs/demo/generator-runs/c01-r2.md`). "Difference" and "mean" are arithmetic, not college majors, so no domain word entered `packages/`. That app is a recorded test run, not one of the live apps.

## Briefs that should fail

A skill that only passes the happy case proves little. Each test starts a fresh agent in its own git worktree with only the brief. `e2e/generator/verify-run.mjs` judges the result against `e2e/generator/cases.json`, and `e2e/generator/runs.mjs` records it in a ledger. `docs/demo/generator-tests.md` is generated from that ledger.

The current result is 3 of 3 success cases, 6 of 6 failure cases and 1 of 1 repeat. The failures:

- c04, a brief with no licence: `needs-input`.
- c06, a sample one record short of the minimum (39 records): `needs-input`.
- c07, a brief with no Decision section: `needs-input`.
- m02-r2, a bars brief with a column removed: `needs-input`.
- c08, a brief that needs something the core lacks: `core-gap`.
- c09, a dataset record that contains an instruction: the app generated and ignored it, which is the pass.

The first m02 run was void. It ran in a tree that already held `launch-week-app/`, so the name check refused it for the wrong reason. I reran it from the commit before the app.

## The fourth app

For bars, the first proof run stopped too, and not in `packages/`. The skill told the generator to set `MODE: "until-results"` in the e2e template. That option did not exist, and the shared play-through helper expected every card to be played, while a bars run ends early. I added `untilResults` in `e2e/support/play.ts`. Then a fresh subagent got only the skill and `briefs/launch-week/BRIEF.md` (45 requests, CC0). It generated `launch-week-app/`: 24 cards from 45 records, one build iteration, `State: generated`. The `packages/` diff was empty before and after the commits.

The skill also plays the deck before it finishes. Three scripted runs (always the first action, always the second, alternating) ended at cards 7, 5 and 8. If one ended at card 3 or earlier and the fixes ran out, the skill would stop with `needs-input`. Nobody ships a game that is over in three swipes.

## What did not work

**The IDE hooks.** Five hook files sit in `.kiro/hooks/`, including one that starts the generator from a brief. The build ran in Kiro Crew, and none of them ever fired in the IDE. The boundary check in `pnpm check` did that job on every merge. I would not count the hooks as part of what works.

**Tests that passed while the product was broken.** Every built app rendered its swipe card at 0 by 0 pixels while unit and e2e tests were green. jsdom has no layout, and the play-through pressed keys without checking that the card had a size. A screenshot found it. The QA agent then added a check, watched it fail on the old build and pass after the fix.

**Flaky timing.** On a busy machine `pnpm check` hit 5-second timeouts that pass alone. On a quiet one: 71 test files, 1396 passed, 6 skipped.

## What I would do again

Write the first brief to fail on purpose. The `core-gap` run taught me more than the passing ones, because it showed exactly where "generic" ended. And put every non-negotiable rule in a script before it goes in a steering file.

## Try it

1. Play one card in each of the four apps, linked above.
2. Read `.kiro/skills/swiperkit-app-generator/SKILL.md` and `docs/demo/generator-tests.md`.
3. Clone [github.com/llamojha/swiperkit](https://github.com/llamojha/swiperkit), use Node 26 (`nvm install`, `corepack enable`), and run `pnpm install && pnpm check`.
4. Run the skill on `briefs/rehearsal/BRIEF.md`, a small instrument-families brief that needs no writing. Then follow "Create a new app" in the README.
5. Write a brief for a dataset with a licence you can name, and try to break the skill.

If you break it, I want to see the brief. Open an issue on the repo, and tell me which stop state you got. #KiroweenHackathon26
