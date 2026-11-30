# SwiperKit

**Any dataset becomes a swipe game that teaches. One skeleton, four apps, and a Kiro skill that builds the next one from a brief.**

## Inspiration

I wanted people to learn by doing something interactive, not by reading about it. I also love how swiping left or right feels, so I built SwiperKit to put the two together: any dataset becomes a swipe game that teaches.

A swipe app is a deck of cards, a meaning for each direction, and a result. If those three live in configuration, a new app is a new config and a new deck, not a new codebase.

## What it does

SwiperKit turns structured content into a swipe experience. It has three modes, and each one plays differently.

- **Classification** (FoodSense). Judge real food products from Open Food Facts. Answers are right or wrong, with streaks, an explanation after every card, and a review list at the end.
- **Preference** (TravelTaste). No answer is right. Each swipe moves six traits, and the result is a travel profile with recommended destinations from Wikidata and Wikivoyage.
- **Meters** (Launch Week). Accept or deny requests on a project lead's desk while Budget, Trust and Time move on every choice. The result shows where the week left you and the lessons behind it.

A fourth app, Which Bin, sorts everyday objects into recycling, compost or garbage using the City of Toronto's open Waste Wizard data. Which Bin and Launch Week were not written by hand. Kiro generated them from a brief and a data sample.

Every swipe has a button and a keyboard key. Motion respects reduced motion, and layouts hold at 320 px. Nothing needs a login.

## How we built it

**Kiro Crew was the build environment.** A Producer session planned, dispatched and merged. Role-based mates (spec architect, designer, engine, UI, curator, app builder, QA) each wrote only inside their own paths, in separate git worktrees. A steering file, `crew.md`, lists those paths.

**Specs first.** Nine specs in `.kiro/specs/` carry user stories with EARS acceptance criteria, a design and tasks that cite requirement ids. A mate starts only from a spec marked approved. The nine engine invariants, such as "a completed deck always produces a result" and "serialize then restore is lossless", each have a fast-check property test.

**Steering that a script enforces.** Nine steering files set the rules. The one that mattered is `structure.md`: nothing under `packages/` may name an application domain or import an app folder. A guard script, `scripts/check-boundaries.mjs`, turns that sentence into a failing build.

**A generator skill.** `.kiro/skills/swiperkit-app-generator` is a procedure with a contract (version 2). It takes a brief and a sample of 40 or more records, writes only inside `<name>-app/`, and ends in one of three states: `generated`, `needs-input` or `core-gap`. It has stop rules, among them: never edit `packages/`, never invent a data value, never weaken a test to pass. Each run writes a log of every decision and its reason.

**Failure tests, not only success tests.** We ran the skill on briefs written to break it, each with a fresh agent that knew nothing about the case. Result: 3 of 3 success cases, 6 of 6 failure cases (no licence, too few records, a missing column and similar) and 1 of 1 repeat pass. Which Bin and Launch Week came out of the same skill with an empty diff under `packages/`.

**Hooks.** Five hook files sit in `.kiro/hooks/`: a core boundary guard, engine tests on save, app definition validation, a generated-app guard and a new-app-from-brief hook. The build ran in Kiro Crew, not the IDE, so none of them has fired. The same boundary check runs inside `pnpm check` on every merge.

## Challenges

**The brief that made Kiro stop.** The first real brief asked for a college-majors game with a "pay range" trait (the gap between two columns) and a "job security" trait that rises as unemployment falls. The agent stopped with `core-gap` after 4 minutes 37 seconds and wrote what the core could not express. It could have faked both in a data script. Stop rule 9 forbids that. We added three generic trait forms to the core (a reversed scale, a difference of two fields, a mean of several), and a fresh agent then passed the unchanged brief on 20 of 20 checks. The refusal was the best proof that the core is generic.

**The 0 by 0 card.** Every built app rendered its swipe card at zero pixels while every unit and end-to-end test passed. jsdom has no layout, and the end-to-end play-through pressed keys without checking that the card had a size. I found it on a screenshot. QA added a size check, watched it fail on the old build and pass on the fix.

## Accomplishments

- One core, four apps in separate folders (`foodsense-app`, `traveltaste-app`, `recycle-app`, `launch-week-app`), three modes.
- `pnpm check` runs 71 test files: 1,396 tests pass, 6 are skipped. The end-to-end suite runs 93 tests.

## What we learned

Put every rule that must never bend into a script before it goes into a steering file. A steering file asks; a failing build tells. The best evidence for the design was a refusal, so write the first brief to fail on purpose. And tests that cannot see a layout will pass a broken screen, so look at the screen.

## What's next

More modes behind the same contract, a brief format simple enough for a teacher to fill in, and recommendation reasons per item, which the core cannot express yet.

## Category: Skeleton Crew

The skeleton is four `@swiperkit/*` packages that read a config and a deck. The two hand-built applications are `foodsense-app/` and `traveltaste-app/`, and the generated ones, `recycle-app/` and `launch-week-app/`, add two more from the same core.

## Built with

TypeScript (strict), Next.js App Router with static export, React, Zod, pnpm workspaces, Vitest, fast-check, Playwright, Vercel. Kiro: Kiro Crew, specs, steering, a skill, hook files. Data: Open Food Facts (ODbL), Wikidata (CC0), Wikivoyage (CC BY-SA), City of Toronto Waste Wizard (Open Government Licence, Toronto), and an original CC0 request set for Launch Week. The demo narration is AI generated with Amazon Polly.

## Links

- Live site: https://swiperkit-llamojhas-projects.vercel.app
- FoodSense: https://swiperkit-llamojhas-projects.vercel.app/foodsense/
- TravelTaste: https://swiperkit-llamojhas-projects.vercel.app/traveltaste/
- Which Bin: https://swiperkit-llamojhas-projects.vercel.app/which-bin/
- Launch Week: https://swiperkit-llamojhas-projects.vercel.app/launch-week/
- Code (MIT): https://github.com/llamojha/swiperkit
- Demo video (2:25): https://youtu.be/7Zou_spEeNo
