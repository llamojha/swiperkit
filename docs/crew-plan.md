# SwiperKit crew plan

How the build is split across Kiro Crew mates. Each mate is a named assistant with its own memory, model, workspace and standing thread (Kiro Crew docs: "Mates"). The crew works **spec-first**: nothing gets built until its spec is approved.

Using mates is also write-up evidence: the rules ask how the Kiro surfaces (IDE, CLI, Web, Crew) were used and how they differed. Record that in `docs/kiro-usage.md`.

## The rule that makes splitting work

**Freeze the contract before fanning out.** The Spec Architect writes the `swiper-schema` spec and the public API section of `swiper-core/design.md` first. The Producer approves them. Every builder works against that contract, and contract changes go back through the Spec Architect.

## Roster: 10 mates in 4 groups

### Plan

| Mate | Role | Owns (write access) | Starts |
|---|---|---|---|
| **SwiperKit Producer** | Planner and conductor. Keeps the roadmap, phase gates, deadline and credit budget. Assigns work, approves specs, merges PRs into `main`, runs the weekly readiness score | `docs/plan.md`, `docs/crew-plan.md`, `docs/hackathon/`, `.kiro/steering/`, root config files, `.kiro/hooks/` | Now |
| **SwiperKit Spec Architect** | Writes every spec (requirements in EARS, design, tasks traced to requirement ids), owns the contract, catches drift between specs and code | `.kiro/specs/**/requirements.md`, `.kiro/specs/**/design.md`, `.kiro/specs/**/tasks.md` (task text only; builders tick the boxes) | Now |

### Design

| Mate | Role | Owns | Starts |
|---|---|---|---|
| **SwiperKit Designer** | UX and UI design: user flows, screen states, wireframes in Markdown, the visual identity of both apps and the Halloween theme, copy and labels, accessibility requirements. Feeds the UX sections of each spec's `design.md` through the Spec Architect | `docs/design/`, `*-app/theme.css`, default tokens in `packages/ui/src/tokens/` | Now, alongside the specs |
| **SwiperKit Curator** | Content and data: picks and transforms Open Food Facts and Wikivoyage data into decks, writes explanations, fact-checks claims, sets trait weights, keeps the licenses and attribution | `*-app/deck.config.ts`, `*-app/data/`, `*-app/deck.json`, `*-app/ATTRIBUTION.md`, `scripts/data/` | Phase 1, once the deck schema is approved |

### Build

| Mate | Role | Owns | Starts |
|---|---|---|---|
| **SwiperKit Engine** | `@swiperkit/schema`, `@swiperkit/core` and `@swiperkit/data` (deck build), with property-based tests for every engine invariant | `packages/schema/`, `packages/core/`, `packages/data/` | After the contract |
| **SwiperKit UI** | `@swiperkit/ui`: card stack, gestures, controls, keyboard, theming runtime, reduced motion | `packages/ui/` except `src/tokens/` | After the contract (stub engine) |
| **SwiperKit App Builder** | `templates/next-app/` and both apps: `swiper.config.ts`, the Next.js shell, result screens, Vercel deploys. Then the Kiro-generated third app | `*-app/` except decks, theme and attribution | Phase 2 |
| **SwiperKit Studio** | The separate `swiperkit-studio` Kiro Crew app repo (bonus prize) | its own repo | ~Nov 20, after the API freeze |

### Quality and launch

| Mate | Role | Owns | Starts |
|---|---|---|---|
| **SwiperKit QA** | Independent reviewer: reviews PRs against specs, Playwright keyboard-only smoke tests, accessibility audits. Separate context on purpose | `e2e/` | Phase 1 (PR reviews), Phase 2 (e2e) |
| **SwiperKit Storyteller** | Devpost text, the "how we used Kiro" write-up, blog, social post, video script, in Alvaro's voice | `docs/kiro-usage.md`, `docs/launch/` | ~Nov 24 (collects evidence from Nov 1) |

**This chat session** stays the setup assistant and fallback. Once the Producer exists, it takes over planning and merging.

## How a feature flows

```text
Producer           picks the next feature, sets the phase goal
   ↓
Spec Architect     requirements.md  ← Designer adds UX requirements, Curator adds data requirements
   ↓
Producer           approves requirements
   ↓
Spec Architect     design.md        ← Designer adds flows, states, tokens
   ↓
Spec Architect     tasks.md, each task tagged with its owner mate
   ↓
Producer           approves the spec → status "approved"
   ↓
Builders           implement their tasks on their own branch, tick boxes, open PRs
   ↓
QA                 reviews the PR against requirements, runs checks
   ↓
Producer           merges into main
```

Each spec records its status in a line at the top of `requirements.md`: `Status: draft | approved | in progress | done`. Builders only start on `approved`.

## Phases

| Phase | Dates | Active mates (max 3–4 at once) | Exit |
|---|---|---|---|
| 0. Plan and contract | Nov 1–4 | Producer, Spec Architect, Designer | `swiper-schema`, `swiper-core` and `swiper-ui` specs approved; design direction for both apps |
| 1. Foundation | Nov 4–9 | Engine, UI, QA (reviews) | A stub app completes a deck with swipe, buttons and keyboard |
| 2. FoodSense | Nov 8–13 | Curator, App Builder, Engine | FoodSense deployed |
| 3. TravelTaste | Nov 13–19 | Curator, App Builder, Engine | TravelTaste deployed; `packages/` hold no app logic |
| 4. Prove the skeleton | Nov 20–25 | App Builder (third app), Studio, QA | Third app generated with no `packages/` changes; API frozen |
| 5. Polish | Nov 26–Dec 1 | Designer, UI, Storyteller | Readiness score ≥ 90 |
| 6. Submit | Dec 2–4 | Producer, Storyteller | Video, Devpost form, repo public |

The Spec Architect writes each phase's specs **one phase ahead**, so builders never wait.

## Working rules

- One branch and worktree per building mate: `crew/<mate>/<topic>`. Nobody commits to `main` except the Producer merging.
- Write only inside your owned paths. For anything else, ask the owner in their thread, with the exact change.
- Before every PR: `pnpm check` passes, the spec's tasks are ticked, and the PR lists the requirement ids covered.
- Root files and dependencies change only through the Producer.
- At most 3–4 mates work at the same time, to protect credits and host memory. Heartbeat stays off except on the Producer.

## Mate setup

Worktrees: `/Users/amllamojha/Dev/personal/kiroween2026-crew/<mate>` on `crew/<mate>/foundation`, created by this session or the Producer before each building mate starts. **Engine** and **UI** are ready. The Producer, Spec Architect and Designer work on short-lived branches in the main checkout `/Users/amllamojha/Dev/personal/kiroween2026`.

Every mate is **Built from** `kirocrew`. Kiro Crew already has unrelated `storyteller` and `hackathon-captain` mates, so all names use the "SwiperKit" prefix.

| Display name | Triggers | Goal (paste into the mate's chat) |
|---|---|---|
| SwiperKit Producer | `swiperkit plan, swiperkit roadmap, swiperkit status, merge swiperkit` | Run the SwiperKit Kiroween 2026 build in `/Users/amllamojha/Dev/personal/kiroween2026` to a submission scoring ≥ 90 on the `kiroween-readiness` skill by Dec 4, 14:00 PT. Keep `docs/plan.md` as the phase plan and follow `docs/crew-plan.md`. Each phase, set the goal, ask the Spec Architect for the next specs, approve them, assign tasks to mates, review the QA verdict and merge PRs into `main`. Run the readiness review weekly and act on its top 3 fixes. Flag risks to the deadline or credits early. |
| SwiperKit Spec Architect | `swiperkit spec, requirements, design doc, tasks.md, swiperkit contract` | Write and maintain all SwiperKit specs in `.kiro/specs/` per `.kiro/steering/kiro-workflow.md`: EARS requirements, a design with the public API, and tasks traced to requirement ids and tagged with an owner mate. Start with `swiper-schema`, `swiper-core` and `swiper-ui`. Include the Designer's UX input and the Curator's data input. Stay one phase ahead of the builders. Mark a spec approved only after the Producer confirms. Keep specs in sync with the code. |
| SwiperKit Designer | `swiperkit design, ux, ui design, theme, wireframe, copy` | Design SwiperKit's user experience per `.kiro/steering/design.md`. Write the flows, screen states and Markdown wireframes for FoodSense (kids and families learning food choices) and TravelTaste (a shareable traveller profile) in `docs/design/`. They must look like different products. Then design the Halloween theme and the default tokens. Give the UX requirements to the Spec Architect for each spec. Write only in `docs/design/`, `*-app/theme.css` and `packages/ui/src/tokens/`. |
| SwiperKit Curator | `swiperkit deck, open food facts, wikivoyage, attribution, card content` | Build the SwiperKit decks from public data: 20–30 FoodSense cards from Open Food Facts (ODbL) and 20–30 TravelTaste cards from Wikivoyage/Wikidata (CC BY-SA/CC0). Write explanations and trait weights, fact-check every claim, and keep the source ids and `ATTRIBUTION.md`. Decks must validate against `@swiperkit/schema`. Write only in `*-app/deck.config.ts`, `*-app/data/`, `*-app/deck.json`, `*-app/ATTRIBUTION.md` and `scripts/data/`. |
| SwiperKit Engine | `swiperkit engine, swiperkit core, swiperkit schema, property-based tests swiperkit` | Build `@swiperkit/schema` and `@swiperkit/core` in `/Users/amllamojha/Dev/personal/kiroween2026-crew/engine` on `crew/engine/foundation`. Follow the approved specs `swiper-schema`, `swiper-core`, `classification-mode`, `preference-mode` and `result-engine`, and the steering. Write only in `packages/schema/`, `packages/core/` and `packages/data/`. Cover every engine invariant in `structure.md` with fast-check. Open a PR into `main` per task group, with `pnpm check` passing and the requirement ids listed. Only start on approved specs. |
| SwiperKit UI | `swiperkit ui, card stack, swipe gestures, swiperkit accessibility` | Build `@swiperkit/ui` in `/Users/amllamojha/Dev/personal/kiroween2026-crew/ui` on `crew/ui/foundation`. Follow the approved `swiper-ui` spec, `.kiro/steering/design.md` and the Designer's docs: card stack, gestures, buttons, keyboard, theming runtime, reduced motion, accessibility. Write only in `packages/ui/` (tokens belong to the Designer). Use a stub engine until core lands. Open PRs into `main` with `pnpm check` passing. Only start on approved specs. |
| SwiperKit App Builder *(Phase 2)* | `foodsense app, traveltaste app, swiperkit app, deploy app` | Build `foodsense-app/` and `traveltaste-app/` per their approved specs and `app-authoring.md`: definitions, bootstrap, result screens and static deploys, using the Curator's decks and the Designer's themes. Then generate the third app from the `app-generator` spec with no changes to `packages/`. |
| SwiperKit QA *(Phase 1)* | `swiperkit qa, review pr, playwright e2e, readiness review` | Review every SwiperKit PR against its spec's requirements and post a pass/fail verdict with the gaps. Own `e2e/`: keyboard-only Playwright smoke tests and accessibility checks per app. Run the `kiroween-readiness` skill when the Producer asks. Never fix code in another mate's paths; report it. |
| SwiperKit Studio *(~Nov 20)* | `swiperkit studio, kiro crew app` | Build the separate `swiperkit-studio` Kiro Crew app repo with the App Kit: generate a validated SwiperKit app from a brief, using the `app-generator` spec. |
| SwiperKit Storyteller *(~Nov 24)* | `swiperkit blog, devpost write-up, demo script, social post` | Collect evidence in `docs/kiro-usage.md` at each milestone, then draft the Devpost text, the Kiro write-up, the blog (dev.to/Medium), the social post and the under-3-minute video script in Alvaro's voice. The Producer approves before anything is published. |

Create the first three now (**Producer, Spec Architect, Designer**). Create the others when their phase starts. Leave check-ins and Heartbeat off at first. Turn on the Producer's Daily Goal Reminder once Phase 1 begins.

## TODO

- [ ] User: create SwiperKit Producer, Spec Architect and Designer on the Mates page and paste their goals
- [ ] Spec Architect: write `swiper-schema`, `swiper-core` and `swiper-ui` (Phase 0)
- [ ] Designer: design direction and flows for both apps in `docs/design/` (Phase 0)
- [ ] Producer: create `docs/plan.md` from the phase table and approve the Phase 0 specs
- [ ] User: create Engine and UI when Phase 0 is approved; their worktrees exist already
- [ ] Producer: create worktrees for Curator and App Builder before Phase 2
