# Kiroween 2026: Prize Targets

Main project: **SwiperKit** (Skeleton Crew). One Overall **or** Category prize, plus any number of Bonus prizes (rules §8).

## Targets

| Prize | Award | What it needs | Status |
|---|---|---|---|
| Overall 1st–3rd / Best Skeleton Crew | $30k / $20k / $10k, or $5k | Highest judged score | Main effort |
| Best Ghost of Kiroween Past | $2,000 | 2025 registration (novibenocode.com), confirmed in the form | Free, depends on overall score |
| Best Kiro Crew App | $1,000 | Separate public GitHub repo, new this period, same GitHub account. Kiro team picks from the **top 50** submissions that include one, on usefulness and technical innovation | Separate repo, see below |
| Best Demo | $1,000 | Highest Presentation score among the **top 10%** overall | Free, comes from video quality |
| Bonus Blog Prize | 2,000 credits (top 100) | Public post on a **third-party** platform, published Oct 30–Dec 4, mentions Kiroween 2026 | Planned |
| Social Blitz | 3-month Kiro Pro+ (5 picks) | Post **starting with** `#KiroweenHackathon26`, favorite Kiro thing and how it changed our approach, original writing, good image/video | Cheap, add it |
| Best Startup / Best Student | | Not applicable | Skip |

The Crew App, Demo, Blog and Ghost prizes all depend on the main project scoring well. Polishing the main project raises every bonus.

## Kiro Crew app: SwiperKit Studio

A Kiro Crew app built with the Kiro Crew App Kit (`app.json` manifest, dashboard UI page, agent, skill). It lives in its own repo, e.g. `swiperkit-studio`.

**What it does:** you pick a licensed open dataset and describe a deck in a Kiro Crew dashboard page ("teach kids which household items are recyclable"). A small crew of agents produces a ready SwiperKit app:
- **Brief writer** drafts the brief, which you edit and approve
- **Generator** runs the `swiperkit-app-generator` skill unchanged (it validates against the schema, builds the deck, theme and tests)
- **Reviewer** checks the explanations and the deck report against the source records and flags weak cards

No card content is invented: it comes from the dataset. Then you preview it locally, and the generator-tests verifier gates the export: a branch and a PR with the new app folder, which runs on the unmodified SwiperKit core. Spec draft: `docs/studio/spec/`.

**Why it fits:** it is useful on its own, so it scores on value. Multi-agent generation that validates against a schema scores on technical innovation. It also produces the "third app without touching the core" moment for the main demo video. The rules say the Crew app is a separate repo, so the main project must still stand alone without it.

**Scope guard:** start it only after SwiperKit's schema has been frozen (Phase 4, ~Nov 20). Keep it to one page, one crew and the export step.

## Blog post

- **Platform:** dev.to, Medium or Hashnode. Avoid AWS Builder Center: AWS is the sponsor, so it may not count as "third-party".
- **Angle:** how specs, steering, hooks and PBT kept the SwiperKit core domain-free while two apps and a Crew app were built on it. This doubles as the "how we used Kiro" write-up.
- **Must include:** the sentence "written as part of the Kiroween 2026 hackathon", links to the repo and video, and screenshots.
- **When:** draft during Phase 5 (Nov 26–Dec 1), publish by Dec 3.

## Social post

- Must start with `#KiroweenHackathon26`.
- One personal insight in your own words, plus a short screen recording of the two apps.
- Post any time before Dec 4. Earlier gives time to share it.

## TODO

- [ ] Confirm eligibility (not an AWS/Devpost employee, agent or contractor, including Kiro contract work)
- [ ] Create the `swiperkit-studio` repo after the schema freeze, under the same GitHub account
- [ ] Read the App Kit docs (`docs/app-kit/getting-started.md`, `manifest-reference.md` in the KiroCrew repo) before building
- [ ] Draft the blog post in Phase 5, publish on dev.to/Medium by Dec 3
- [ ] Publish the social post with the hashtag first
- [ ] Add every bonus URL to the Devpost form
