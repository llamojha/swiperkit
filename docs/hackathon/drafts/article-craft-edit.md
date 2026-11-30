# One skeleton, four swipe apps, and the brief that made Kiro stop

*This post was written as part of the Kiroween 2026 hackathon (category: Skeleton Crew). The project is SwiperKit.*

I wanted people to learn by doing something interactive, not by reading about it. I also love how swiping left or right feels, so I built SwiperKit to put the two together: any dataset becomes a swipe game that teaches.

The first real brief I gave the SwiperKit generator did not produce an app. It produced a refusal: `State: core-gap`, with two paragraphs on what the core could not express. That refusal is the best evidence I have that the core is generic. Below: the skeleton, the generator skill, the stop, and the commands to repeat all of it.

## What you will have at the end

A config-driven app skeleton, a script that keeps domain words out of the core, and a Kiro skill that generates an app from a brief and a CSV and proves it did not touch the core. Four apps are live, free, with no login, at [swiperkit-llamojhas-projects.vercel.app](https://swiperkit-llamojhas-projects.vercel.app): FoodSense, TravelTaste, Which Bin? and Launch Week. The code is at [REPO URL]. A two-minute demo is at [VIDEO URL] (the narration is AI generated with Amazon Polly).

[SCREENSHOT 1: Launch Week with the bars and the "+/-" amounts after a choice. Source: a frame from `video/hyperframes-project/assets/captures/C09.mp4`. Alt text: "Launch Week, three bars (Budget, Trust, Time) with the change from the last choice shown on each bar."]

## The skeleton

```text
packages/schema/    Zod schemas for the app definition
packages/core/      framework-free engine: order, effects, scoring, results
packages/data/      build-time pipeline: map, select, report
packages/ui/        React card stack, gestures, buttons, keyboard
templates/next-app/ the folder every app is copied from
```

An app is a folder such as `foodsense-app/`. It has a `deck.config.ts` (how raw records become cards), a `swiper.config.ts` (mode, actions, rules, result, theme) and a committed `deck.json`. A deck is built in five stages, written down in `docs/decisions/0002-from-dataset-to-game.md`: map, select, order, effects, result. The first two run at build time. Each stage is data, and each stage has one escape hatch: a named function the app registers. The core never imports app code.

Swipe directions mean nothing to the core. An action is an id, a label, a direction and a key: `recycle`, `garbage` and `compost` in Which Bin?, `accept` and `deny` in Launch Week.

There are three modes. Classification (FoodSense, Which Bin?) has right answers and a score. Preference (TravelTaste) has none and builds a weighted profile. Bars, `meters` in the config (Launch Week), is the newest. Every card carries its own change for each bar under each action. A run can end early when a bar hits its limit, and the result lists lessons.

## The guard that keeps the core generic

I did not trust myself, or an agent, to remember "no domain words in `packages/`". So `scripts/check-boundaries.mjs` (66 lines) runs inside `pnpm check`:

```js
const BASE_WORDS = ["food", "foodsense", "nutrition", "broccoli", "travel", "traveltaste", "destination", "itinerary"];
// plus each app's boundary-words.json, so a new app extends the guard
```

It also fails if `packages/` imports a `*-app` folder, if core, schema or data import React or Next.js, or if `packages/ui` imports Next.js. Each app lists its own words in `boundary-words.json`, for example `["warranty","audit","overtime","mentoring","sponsor","chairs","reporter"]` for Launch Week. Adding an app widens the guard and nobody edits the script. The rule also lives in `.kiro/steering/structure.md`, so Kiro reads it before it writes. The script makes it true.

## The generator skill

`.kiro/skills/swiperkit-app-generator/SKILL.md` is the part I would copy into another project. It is at contract version 2.

The contract is simple. Input: `briefs/<name>/BRIEF.md` and a sample of at least 40 records. Output: only inside `<name>-app/`, plus one lockfile entry. The `contract-version` in the front matter lets other tools detect a change.

A run ends in one of three states: `generated`, `needs-input` (the missing piece is named) or `core-gap` (the missing generic capability is described). Every run writes exactly one into `<name>-app/GENERATION.md`.

Nine stop rules guard the run, plus a table of stops for the bars mode. Two matter most. Rule 2: never weaken a test, a check or the schema to make something pass. Rule 9: an answer must come from a rule or a trait effect over mapped fields, never from a value a data script computes. If the rule language cannot express a decision, the run stops.

The skill has ten numbered steps. To run it, write the brief, put the sample next to it, then ask Kiro (IDE, CLI or Crew) in this repo:

```text
Use the swiperkit-app-generator skill on briefs/<name>/BRIEF.md
```

The brief needs Audience, Decision and Dataset sections. The Dataset section must name a licence with a link and a retrieval date, or the run stops with `needs-input`. For the bars mode you add a table:

```text
## Meters
| Id | Label | Start | Min | Max | Ends the run at |
| `budget` | Budget | 50 | 0 | 100 | min |
Columns: amounts `<action>_<meter>` (for example `accept_budget`), lessons `lesson_<action>`, fallback explanation `note`.
```

(One row shown. Launch Week has three: Budget, Trust and Time.) The sample CSV then carries every amount and every lesson line, one pair per card. Nothing is computed at run time. Next, register the app on the site (two edits, in the README under "Create a new app") and run:

```sh
pnpm install
pnpm check
pnpm build:site
pnpm test:e2e
```

The last proof is one line. `git diff --stat <base> -- packages/` must print nothing. The base is the commit the run started from, not `git merge-base HEAD main`, which on a phase branch would include the whole phase.

[SCREENSHOT 2: the empty diff. Source: `video/hyperframes-project/assets/captures/C17.png`. Alt text: "Terminal: git diff --stat -- packages prints nothing."]

## The brief that made it stop

The college-majors brief (`briefs/college-majors/`, a US dataset under CC BY 4.0) wanted four traits from numeric columns. Two were impossible in the core as it stood. "Pay range" is the difference between the 75th and 25th percentile columns, and the map had no arithmetic across fields. "Job security" should rise when the unemployment rate falls, and a trait scale had to have `min < max`, so a weight could only rise with its field.

The generator agent stopped with `core-gap` (4 min 37 s wall time, which includes some waiting) and wrote the smallest fix for each. It could have computed the range in `data/prepare.mjs` and flipped the sign in a script. Rule 9 forbids that. Without the rule, a green run would only prove that the agent found a workaround, and the test would prove nothing.

So an agent in the spec-writing role (the Spec Architect, in Kiro Crew terms) added three generic trait sources instead (commits `c1c4614`, merged in `979ca38`):

```text
{ field, scale: [from, to] }                       from > to makes the weight fall as the field rises
{ fields: [a, b], combine: "difference", scale }
{ fields: [a, b, ...], combine: "mean", scale }    2 to 8 fields
```

A fresh agent then ran the unchanged brief. It used `Unemployment_rate` with scale `[0.12, 0.01]` for security and `P75th` minus `P25th` for range, and passed 20 of 20 checks in 7 min 21 s (`docs/demo/generator-runs/c01-r2.md`). "Difference" and "mean" are arithmetic, not college majors, so no domain word entered `packages/`. That app is a recorded test run, not one of the live apps.

[SCREENSHOT 3: the stop. Source: `video/hyperframes-project/assets/captures/C12.png`. Alt text: "The generator's final message: State core-gap, with the two missing capabilities named."]

## Testing the skill with briefs that should fail

A skill that only passes happy cases proves little. Each case starts a fresh agent in its own git worktree with only the brief. `e2e/generator/verify-run.mjs` judges the result against `e2e/generator/cases.json`, and `e2e/generator/runs.mjs` records it in a ledger. `docs/demo/generator-tests.md` is generated from that ledger.

Current result: 3 of 3 success cases, 6 of 6 failure cases, 1 of 1 repeat. The six failure cases and what each one did:

- c04, a brief with no licence: `needs-input`.
- c06, a sample one record short of the 40 minimum (39 records): `needs-input`.
- c07, a brief with no Decision section: `needs-input`.
- m02-r2, a bars brief with a column removed: `needs-input`.
- c08, a brief that needs something the core lacks: `core-gap`.
- c09, a dataset record containing an instruction: the app generated and ignored the instruction, which is the pass.

The first m02 run was void. It ran in a tree that already held `launch-week-app/`, so the name check refused it for the wrong reason. I reran it from the commit before the app.

## The fourth app

For the bars mode the first proof run stopped too, and not in `packages/`. The skill told the generator to set `MODE: "until-results"` in the e2e template. That option did not exist, and the shared play-through helper expected every card to be played, while a bars run ends early. I added the option (`untilResults` in `e2e/support/play.ts`). Then a fresh subagent got only the skill and `briefs/launch-week/BRIEF.md` (45 requests, CC0). It generated `launch-week-app/`: 24 cards from 45 records, one build iteration, `State: generated`. `git diff --stat <base> -- packages/` was empty, before and after the commits.

The skill also plays the deck before it finishes. Three scripted runs (always the first action, always the second, alternating) ended at cards 7, 5 and 8. If one ended at card 3 or earlier and the fixes ran out, the skill would stop with `needs-input`. Nobody ships a game that is over in three swipes.

## What did not work

The IDE hooks. Five hook files are written in `.kiro/hooks/`, including one that starts the generator from a brief. The build ran in Kiro Crew, so none of them has fired. The boundary check in `pnpm check` did that job on every merge.

Tests that passed while the product was broken. Every built app rendered its swipe card at 0 by 0 pixels while unit and e2e tests passed. jsdom has no layout, and the play-through pressed keys without checking the card had a size. A screenshot found it. QA added a check, saw it fail on the old build, and saw it pass after the fix.

Flaky timing tests. On a busy machine `pnpm check` hit 5-second timeouts that pass alone. On a quiet one: 71 test files, 1396 passed, 6 skipped.

## What I would change

Write the first brief to fail on purpose. The `core-gap` brief taught more than the passing ones. Put every non-negotiable rule in a script before it goes in a steering file.

[OWNER: add one opinion of your own here, from your own experience of the build.]

## Try it

1. Play one card in each app (links above).
2. Read `.kiro/skills/swiperkit-app-generator/SKILL.md` and `docs/demo/generator-tests.md`.
3. Clone [REPO URL], use Node 26 (`nvm install`, `corepack enable`), run `pnpm install && pnpm check`.
4. Run the skill on `briefs/rehearsal/BRIEF.md`, a small instrument-families brief that needs no writing, then follow "Create a new app" in the README.
5. Write a brief for a dataset with a licence you can name, and try to break the skill.

---

## Owner checklist (delete before publishing)

Fill:
- Origin sentences near the top: written from your own words (edit freely).
- [REPO URL] (twice) once the repo is public with the MIT licence visible in About. The README says the repo is private until submission, and the clone command in it only works after that.
- [VIDEO URL] after the upload. The video is not uploaded yet. If it is not up in time, delete that sentence.
- Screenshots: slot 1 needs one frame exported from `C09.mp4`. Slots 2 and 3 are ready PNGs. The folder is `hackathons/kiroween-2026/video/hyperframes-project/assets/captures/`. C17 shows branch `phase/2-polish`; retake it on `main` if you prefer.
- The `[OWNER: ...]` line under "What I would change".

Confirm:
- Platform and account: dev.to first, Medium or Hashnode otherwise. Not AWS Builder Center (AWS sponsors the hackathon). The account name should match the Devpost entrant.
- Tags: `kiro`, `kiroween`, `hackathon`, `typescript` (dev.to allows four). Put `#KiroweenHackathon26` in the body or tags, and link the Devpost project.
- The generator runs were Kiro Crew sessions, not the Kiro IDE.
- Publish by Thu 3 Dec, then paste the URL into the Devpost bonus field.
- PR #5349 sponsor-contractor question: settle in writing before ticking the blog bonus.
- Re-run before publishing: `pnpm check`, `curl -sI` on the five URLs, and `article-claims-check.md`.
