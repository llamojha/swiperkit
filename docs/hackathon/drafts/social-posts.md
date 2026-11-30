# Social post drafts for the Social Blitz bonus (DRAFT, not posted)

Written by kiroween-2026 on Sun 15 Nov 2026. Updated Sun 29 Nov 2026 (four apps live, bars mode built and merged). Older copy: `social-posts-2026-11-15.md`. Nothing has been posted.

## Rules for the bonus (from `docs/hackathon/overview.md`, `bonus-strategy.md`, `rules.md`)

- The post must start with `#KiroweenHackathon26`. The hashtag is the first token of the post.
- Content: your favorite thing about Kiro and how it changed your approach. In your own words.
- Judged by the Kiro team on original thinking (human writing, not AI writing), insight about Kiro, and quality of the asset (image or video). Five picks. Prize: 3 months of Kiro Pro+.
- Social profiles that do not match the submission details can lead to disqualification. Post from an account whose name matches the Devpost entrant.
- Add the post URL to the Devpost bonus field. Post any time before Fri 4 Dec 14:00 PT; earlier leaves time to share.
- I wrote these as starting points. The rules ask for your own words, so rewrite each in your voice before posting. A judge compares human and AI writing. Keep what is true and cut what does not sound like you.

## PENDING claims

| Id | Claim | Depends on |
|---|---|---|
| P5 | A fourth app generated in the bars mode | VERIFIED 29 Nov: `launch-week-app/`, live at `/launch-week/`, empty `packages/` diff (`t7-report.md`) |
| P9 | Video or clip exists | OWNER: rendered, not uploaded, no URL yet. Its narration is AI generated (Amazon Polly); say so when you post it |
| P8 | Link to a public repo | OWNER: the repo is still private |

Post C now uses only verified facts. Replace the placeholders before posting.

## Post A (X, short, the stop)

#KiroweenHackathon26 The most useful thing Kiro did for me was refuse. I gave a generator skill a brief for a swipe app. It stopped with "core-gap" and said exactly which two things my core could not express. I added them as generic options, and the same brief then passed. The core never learned a domain word.

[Asset: screenshot of the `core-gap` section of `docs/demo/generator-runs/c01.md` next to the passing `c01-r2.md` checklist.]

Facts: c01 stopped with `core-gap`; c01-r2 passed 20 of 20 checks (`docs/demo/generator-tests.md`). VERIFIED. The text is 311 characters. X's standard limit is 280, so cut the last sentence (it then fits) or post it as a thread.

## Post B (LinkedIn, medium, steering and spec as a guard)

#KiroweenHackathon26

What changed my approach with Kiro: I stopped writing rules for the agent in prose and started writing them as checks it cannot skip.

For SwiperKit, a skeleton for swipe apps, the rule is "the core stays free of domain words". I put it in a steering file so Kiro reads it, then in a short script (`scripts/check-boundaries.mjs`, 66 lines) that runs in every `pnpm check` so it is true. Seven Kiro Crew mates built the project in separate git worktrees, each allowed to write only its own paths. When a mate needed something outside its paths, it wrote the exact change down and stopped.

The specs caught things I would have missed. A worked example said 63 percent. Running it on the real deck gave 62.

Four apps are live and free to try, no login: https://swiperkit-llamojhas-projects.vercel.app. Code: [P8: repo URL, OWNER].

[Asset: a 20 to 30 second screen recording of one card swipe in FoodSense and in TravelTaste, side by side, no audio. P9 if reused in the demo.]

Facts: `scripts/check-boundaries.mjs`, `.kiro/steering/structure.md`, `crew.md`, 63 versus 62 (`docs/kiro-usage.md`). The script is 66 lines (`wc -l`). VERIFIED.

## Post C (X thread opener, bars mode)

#KiroweenHackathon26 One CSV, three bars, a lesson per choice. I gave Kiro a brief and a CSV with accept and deny numbers for each card, and it generated a game where each swipe moves three bars and the run can end when a bar hits its limit. No change under `packages/`. Play it: https://swiperkit-llamojhas-projects.vercel.app/launch-week/

The text is about 340 characters with the URL, over X's 280: cut the last two sentences or make it a thread. Safe to use: the app is live (HTTP 200 on 29 Nov) and the empty diff is in `t7-report.md`. Rewrite in your own words first (see the rules above).

[Asset: `video/hyperframes-project/assets/captures/C11t.mp4` (a run ending on the lessons screen, real recording of the live app), or C09.mp4 (bars with amounts). Both exist.]

## Notes

- No emojis, per `.kiro/steering/design.md` and the demo rules.
- Do not post a screenshot of Kiro credits, tokens or any account page.
- Do not call the project an "AI app builder". It is a config-driven skeleton with a generator skill, and the card content comes from datasets.
