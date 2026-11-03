# SwiperKit: Product Requirements Document

**Status:** Draft v0.2 (v0.1 plus the amendments below)
**Hackathon:** Kiroween 2026
**Category:** Skeleton Crew
**Build period:** October 30 – December 4, 2026
**Primary goal:** Best Skeleton Crew / competitive Overall submission
**Repository:** [llamojha/swiperkit](https://github.com/llamojha/swiperkit) (private until submission)

---

## 0. Amendments in v0.2

Agreed on 2026-11-01 after scoring both ideas with the readiness rubric (`docs/hackathon/idea-evaluation.md`). These amendments take precedence over the v0.1 text below where they conflict.

1. **The Kiro-generated third app is P0, not a stretch goal.** "Spec in, new app out, `packages/` untouched" is the headline of the demo.
2. **Decks come from public datasets with attribution:** Open Food Facts (ODbL) for FoodSense, Wikivoyage / Wikidata (CC BY-SA / CC0) for TravelTaste. Each app keeps an `ATTRIBUTION.md`.
3. **MCP is part of the workflow:** Playwright MCP drives the apps for smoke tests, accessibility checks and screenshots.
4. **A Halloween theme layer:** at least one deck ships with a haunted theme, to show off theming and make the demo memorable.
5. **Real audiences:** FoodSense targets kids and families learning food choices. TravelTaste produces a shareable profile card.
6. **Bonus prizes we target:** Best Ghost of Kiroween Past (2025 entrant: novibenocode.com), Best Kiro Crew App (**SwiperKit Studio**, a separate repo started after the schema freeze), Best Demo, Bonus Blog, Social Blitz. See `docs/hackathon/bonus-strategy.md`.
7. **Eligibility:** new repo created 2026-11-01. No code or assets from `swipedeck-template`, Kiro Swipper or No Vibe No Code. Disclosed in the README.

### TODO from the amendments

- [ ] Promote "Kiro-powered app creation" (§10) and the third app to P0 in §21
- [ ] Pick the Open Food Facts and Wikivoyage subsets (20–30 cards each) and record the licenses
- [ ] Add `.kiro/settings/mcp.json` with Playwright MCP (blocked for the agent by the `kiro-scope` rule; the user adds it)
- [ ] Design the Halloween theme as a theme config, not as code
- [ ] Define the TravelTaste share card
- [ ] Start the SwiperKit Studio repo after the API freeze (~Nov 20)

---

## 1. Executive Summary

**SwiperKit** is an open-source foundation for building swipe-based interactive applications from a declarative schema.

Instead of implementing card stacks, gestures, scoring, feedback, progression, preference tracking and theming repeatedly, developers define the experience:

```yaml
mode: preference

actions:
  left: dislike
  right: like

cards:
  source: destinations.json

result:
  type: recommendation
```

SwiperKit provides the reusable runtime.

The Kiroween submission will prove its versatility through two substantially different applications:

### FoodSense

An educational experience where users classify food and receive immediate feedback.

**Primary mode:** learning / classification.

### TravelTaste

A preference-discovery experience where users swipe through destinations and activities. SwiperKit builds a preference profile and produces personalized travel recommendations.

**Primary mode:** preference / recommendation.

The central Skeleton Crew argument is:

> **Same foundation. Different behavior. Different purpose. Different product.**

SwiperKit is deliberately broader than a binary Go/No-Go game. The foundation supports objective answers, subjective preferences, classification, scoring and recommendation-driven experiences.

---

## 2. Problem & Opportunity

Swipe interfaces are trivial to prototype but repetitive to build properly.

A complete experience requires:

- gesture handling;
- card-stack state;
- animations;
- action mapping;
- feedback;
- scoring;
- progression;
- persistence;
- accessibility;
- theming;
- result generation;
- content schemas.

Most implementations tightly couple these concerns to one specific application.

The opportunity is to turn the interaction pattern into a reusable product primitive:

> **Define cards, actions and behaviour. SwiperKit handles the experience.**

### User problem

Creators who want to build lightweight interactive experiences should not need to rebuild the interaction engine every time.

### Jobs to be done

**Creator JTBD**

> When I have content that users should evaluate, classify or explore, I want to turn it into an interactive swipe experience without implementing the entire UX from scratch.

**End-user JTBD**

> When I am learning or discovering something, I want interactions that are quick, visual and engaging rather than navigating traditional forms or long lists.

---

## 3. Product Positioning

### Product promise

**Build swipe experiences from a schema.**

Not:

> Tinder cards as a React component.

Not:

> A yes/no quiz engine.

Instead:

> A foundation for building learning, discovery, classification and preference applications around swipe interaction.

### Core modes

| Mode | Purpose | Example |
|---|---|---|
| Quiz | Determine correct/incorrect | Language learning |
| Classification | Sort content into categories | FoodSense |
| Preference | Learn what the user likes | TravelTaste |
| Discovery | Explore large content sets | Art discovery |
| Recommendation | Convert preferences into results | Travel profile |

---

## 4. Target Users

### Primary: Rapid application creators

Developers, educators, hackathon participants and creators who want to turn structured content into an interactive application quickly.

**Pain points**

- Reimplementing the same interaction logic.
- UI and business logic become tightly coupled.
- Changing the domain requires rewriting the application.
- Swipe prototypes often lack accessibility and polish.

### Secondary: End users

People consuming learning, discovery or recommendation experiences.

They should not need to know SwiperKit exists.

---

## 5. Product Principles

**Schema first.** Application behavior should primarily come from configuration rather than application-specific logic.

**Core stays generic.** Food, travel, education or Kiro-specific concepts must never appear inside the core package.

**Different products, same foundation.** The two demonstration applications must differ in purpose and output, not merely content.

**Immediate interaction.** A user should understand what to do within seconds.

**Accessible without gestures.** Every swipe action must have equivalent buttons and keyboard controls.

**No unnecessary AI runtime.** The swipe experience must remain deterministic and fast. AI should help create applications, not sit unnecessarily inside every swipe.

---

## 6. Skeleton Crew Strategy

Kiroween defines Skeleton Crew as a lean code template flexible enough to support different use cases and requires two distinct applications from the same foundation. The 2026 submission requirements also require two separate application folders.

SwiperKit will therefore use:

```text
swiperkit/
│
├── .kiro/
│
├── packages/
│   ├── core/
│   ├── schema/
│   └── ui/
│
├── foodsense-app/
│
└── traveltaste-app/
```

Both applications depend on the same packages.

Neither application may duplicate the swipe engine.

---

## 7. Application 1: FoodSense

### Concept

A fast educational application for understanding everyday food choices.

Cards display food items.

The user classifies each card.

Example:

```text
BROCCOLI

High in fibre
High in vitamins

<- OCCASIONAL       HEALTHY ->
```

SwiperKit provides immediate feedback.

```text
Correct.

Broccoli is nutrient dense and
a useful source of fibre.
```

### Core behavior demonstrated

- objective answers;
- classification;
- correctness;
- explanations;
- scoring;
- streaks;
- progress.

### Result screen

```text
FOODSENSE SCORE

18 / 20

Strong:
Vegetables
Protein

Review:
Added sugar
Processed food
```

This proves SwiperKit can support **learning experiences**.

---

## 8. Application 2: TravelTaste

### Concept

A discovery application that learns what kind of traveller the user is.

Cards can represent:

- destinations;
- activities;
- landscapes;
- accommodation;
- food;
- climate.

Example:

```text
HIKING IN THE DOLOMITES

<- NOT FOR ME       LOVE IT ->
```

There is no correct answer.

Each swipe modifies a preference profile.

Example internal dimensions:

```text
adventure
culture
food
nature
nightlife
relaxation
budget
luxury
warm
cold
urban
remote
```

### Result

SwiperKit generates a profile:

```text
YOUR TRAVEL STYLE

THE EXPLORER

Nature       92%
Adventure    87%
Food         76%
Culture      64%
Nightlife    21%
```

And recommendations:

```text
You may enjoy:

Madeira
Iceland
Dolomites
Patagonia
```

### Core behavior demonstrated

- subjective decisions;
- preference accumulation;
- weighted metadata;
- profile generation;
- recommendations;
- no concept of correct/incorrect answers.

This proves SwiperKit can support **discovery and recommendation products**.

---

## 9. Core Functional Requirements

### FR-01: Application definition

SwiperKit must load an application definition from JSON, YAML or TypeScript configuration.

The definition must specify:

- metadata;
- interaction mode;
- actions;
- deck;
- scoring behavior;
- feedback behavior;
- theme;
- result behavior.

### FR-02: Card schema

Each card must support:

```text
id
title
description
image
tags
metadata
actions
feedback
```

Applications may extend metadata without changing the core.

### FR-03: Swipe engine

The engine must support:

- left swipe;
- right swipe;
- optional up/down swipe;
- mouse drag;
- touch interaction;
- keyboard interaction;
- explicit action buttons.

Actions must map to semantic application actions rather than hard-coded directions.

Example:

```yaml
actions:
  left:
    id: dislike

  right:
    id: like
```

### FR-04: Interaction modes

MVP must support:

- **Classification:** known expected action.
- **Preference:** no expected action; update user preference model.
- **Quiz:** classification with feedback that pauses on each answer (`feedback.timing: "pause"`), not a separate mode *(v0.2, ADR 0002)*.

### FR-05: Feedback engine

Applications must be able to configure:

- immediate feedback;
- delayed feedback;
- explanation;
- no feedback.

### FR-06: Scoring

The engine must support:

- points;
- streaks;
- correctness;
- progress;
- custom scoring callbacks.

### FR-07: Preference engine

Cards may contain weighted metadata.

Example:

```yaml
traits:
  nature: 0.9
  adventure: 0.7
  luxury: 0.1
```

Actions modify the user's profile.

TravelTaste uses this system to produce recommendations.

### FR-08: Results

The engine must support pluggable result strategies.

MVP:

- score summary;
- category breakdown;
- preference profile;
- ranked recommendations.

### FR-09: Theming

Apps must be visually distinct without modifying SwiperKit internals.

Configurable:

- typography;
- spacing;
- card style;
- background;
- animation style;
- icons;
- result layout.

FoodSense and TravelTaste should not look like simple reskins.

### FR-10: Persistence

MVP uses browser-local persistence.

Persist:

- current deck position;
- decisions;
- score;
- preference model;
- completed sessions.

No accounts or backend are required.

---

## 10. Kiro Integration

Kiro must be part of the product-development workflow rather than simply the editor used to write the code.

### Specs

Create Kiro specs for:

```text
swiper-core
classification-mode
preference-mode
result-engine
foodsense
traveltaste
```

Requirements should explicitly describe invariants and acceptance criteria.

### Steering

Steering documents enforce architectural boundaries:

```text
CORE MUST NOT:
- reference an application domain;
- import application packages;
- contain FoodSense-specific logic;
- contain TravelTaste-specific logic.

APPLICATIONS MUST:
- use public SwiperKit APIs;
- define behavior through schema/configuration where possible.
```

### Hooks

Hooks should automatically:

- validate app schemas;
- run tests after core changes;
- detect application-to-core boundary violations;
- build both demo applications;
- ensure every configured action has an accessible equivalent.

### Property-based testing

Useful invariants:

> Every card has at least one valid action.

> Every declared action resolves to a valid engine transition.

> Progress never exceeds deck length.

> A completed deck always generates a result.

> Preference scores remain inside their defined range.

> The same input sequence produces the same deterministic result.

### Kiro-powered app creation

*(P0 since v0.2, see §0.)*

Provide a Kiro workflow such as:

> "Create a SwiperKit app that helps children identify recyclable objects."

Kiro should generate:

```text
app config
deck schema
sample content
theme
result strategy
tests
```

without changing the foundation.

This becomes one of the strongest demo moments.

---

## 11. Technical Architecture

### Assumed stack

- TypeScript
- React
- Vite
- pnpm workspaces
- Zod for schema validation
- lightweight animation library
- Vitest
- Playwright
- static hosting

No backend required for MVP.

### Architecture

```text
                    Application Schema
                           │
                           ▼
                    Schema Validator
                           │
                           ▼
                    SwiperKit Core
                     /     |      \
                    /      |       \
             Deck Engine  State   Actions
                    \      |       /
                     \     |      /
                      Result Engine
                           │
                           ▼
                       UI Layer
                           │
               ┌───────────┴───────────┐
               ▼                       ▼
          FoodSense               TravelTaste
```

---

## 12. Package Responsibilities

### `@swiperkit/schema`

Owns:

- application schema;
- validation;
- types.

### `@swiperkit/core`

Owns:

- state machine;
- deck lifecycle;
- actions;
- scoring;
- preferences;
- progression;
- result strategies.

Must have no React dependency where practical.

### `@swiperkit/ui`

Owns:

- card stack;
- gestures;
- animations;
- controls;
- accessibility;
- rendering primitives.

### Application folders

Own:

- content;
- theme;
- application configuration;
- app-specific result presentation where required.

---

## 13. Non-Goals

The hackathon version will NOT include:

- authentication;
- cloud profiles;
- multiplayer;
- social network features;
- marketplace;
- native mobile applications;
- complex ML recommendation models;
- real-time LLM calls for every card;
- collaborative deck editing;
- full no-code builder;
- arbitrary React component generation.

These features create scope without strengthening the Skeleton Crew story.

---

## 14. UX Requirements

### Card interaction

A card should communicate:

1. what is being evaluated;
2. available actions;
3. immediate visual response.

### Performance

Swipe interaction must feel instant.

Animations should never wait on network operations.

### Accessibility

Every gesture must have:

- keyboard equivalent;
- visible button equivalent;
- semantic labels;
- screen-reader-friendly text.

Reduced-motion preferences must be respected.

---

## 15. Success Metrics

These are **MVP target metrics**, not existing measurements.

| Metric | Target |
|---|---:|
| Independent applications using same foundation | **2** |
| Core modifications required to switch between the two apps after API freeze | **0** |
| Shared runtime logic between apps | **≥85%** |
| Invalid schemas caught before runtime | **100%** |
| Core actions available without swipe gestures | **100%** |
| Automated core test pass rate before submission | **100%** |
| Time to scaffold a third simple app using Kiro after engine completion | **≤15 min** |
| Demo video length | **<3 min** |

The official submission video must remain under three minutes.

---

## 16. Acceptance Criteria

SwiperKit is submission-ready when:

- FoodSense is deployed and functional.
- TravelTaste is deployed and functional.
- Both apps use the same SwiperKit packages.
- Both applications exist in separate repository folders.
- A third app can be produced without editing core code *(v0.2: demonstrated, not theoretical)*.
- Classification and preference modes operate independently.
- Swipe, button and keyboard controls work.
- Schema validation rejects invalid applications.
- `.kiro` is present at repository root.
- Specs, steering and hooks demonstrate meaningful Kiro usage.
- Repository is public, licensed and reproducible.
- Both applications have working URLs.
- Demo video is under three minutes.

These repository and submission requirements reflect the current Kiroween 2026 requirements.

---

## 17. Differentiation From Impulse Kit 2025

This is the critical competitive risk.

SwiperKit must NOT be positioned as:

> A reusable correct/incorrect card game.

Its differentiation should be explicit:

| Impulse-style mechanic | SwiperKit |
|---|---|
| Primarily Go/No-Go | Multiple semantic actions |
| Correct/incorrect | Objective + subjective |
| Reaction game | Interaction foundation |
| Game scoring | Scoring + preference modeling |
| Similar gameplay across examples | Different product outcomes |
| Static decision mechanic | Configurable modes + results |

The strongest proof is:

```text
FoodSense
objective classification
        │
        │
        ▼
    SWIPERKIT
        ▲
        │
        │
TravelTaste
subjective preference
+ recommendations
```

If both applications feel like the same quiz with different pictures, SwiperKit fails its core differentiation test.

---

## 18. Key Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Looks too similar to Impulse Kit | Critical | Emphasize preference engine, recommendation results and schema-driven generation |
| Two demos feel like reskins | High | Use different modes, result screens and visual systems |
| Foundation becomes over-engineered | High | Freeze APIs after required modes work |
| Too much time spent generating content | Medium | Small curated decks: 20–30 cards each |
| Kiro use looks superficial | High | Specs + steering + hooks + generated third-app demonstration |
| Old Kiro Swipper creates eligibility ambiguity | High | New repository, new code, new assets and new official applications |
| Swipe UX inaccessible | Medium | Buttons + keyboard + reduced motion from day one |

---

## 19. Release Plan

### Phase 1: Foundation (Oct 30 – Nov 5)

Build:

- repository structure;
- schemas;
- card/deck engine;
- state transitions;
- basic swipe UI;
- keyboard/buttons;
- Kiro steering.

Exit criterion:

> One hard-coded demo can complete a full deck.

### Phase 2: FoodSense (Nov 6 – Nov 12)

Build:

- classification mode;
- feedback;
- scoring;
- progress;
- FoodSense theme/content;
- result summary.

Exit criterion:

> FoodSense is independently deployable.

### Phase 3: TravelTaste (Nov 13 – Nov 19)

Build:

- preference model;
- weighted metadata;
- recommendations;
- TravelTaste content/theme;
- travel-profile results.

Exit criterion:

> TravelTaste works without modifying application-specific logic inside core.

### Phase 4: Prove the Skeleton (Nov 20 – Nov 25)

Build:

- Kiro workflow for creating apps;
- hooks;
- stronger steering;
- PBT/tests;
- schema documentation;
- third app generated live *(v0.2: required)*.

Exit criterion:

> A new simple SwiperKit experience can be scaffolded rapidly from a spec.

### Phase 5: Polish (Nov 26 – Dec 1)

Focus entirely on:

- animation;
- accessibility;
- mobile UX;
- README;
- deployment;
- screenshots;
- documentation;
- repository cleanup.

No major new features.

### Phase 6: Submission (Dec 2 – Dec 4)

Produce:

- <3 minute video;
- Devpost description;
- architecture diagram;
- Kiro usage write-up;
- final tests;
- license;
- final deployments.

The official deadline is December 4, 2026 at 2:00 PM Pacific Time.

---

## 20. Three-Minute Demo Narrative

**0:00–0:15: Promise**

> "Most swipe apps rebuild the same interaction logic. SwiperKit turns that pattern into a reusable foundation."

**0:15–0:45: FoodSense**

Show rapid interaction. Demonstrate:

- classification;
- feedback;
- score.

**0:45–1:15: TravelTaste**

Same interaction primitive, completely different outcome. Show:

- preference discovery;
- profile changing;
- final recommendations.

**1:15–1:40: Reveal**

Show side-by-side:

```text
FoodSense      TravelTaste
     \            /
      \          /
       SWIPERKIT
```

Open the schemas.

Show that behavior changes through configuration.

**1:40–2:20: Kiro**

Show Kiro receiving:

> "Create a new SwiperKit experience for identifying recyclable household objects."

Show it generate configuration/content/tests using the established spec and steering.

**2:20–2:45: Architecture**

Quickly show:

```text
core
schema
ui
foodsense-app
traveltaste-app
.kiro
```

**2:45–2:58: Close**

> **"One skeleton. Any deck. Completely different experiences."**

---

## 21. MVP Priority

### P0: Must ship

- SwiperKit schema
- core state engine
- swipe/buttons/keyboard
- classification mode
- preference mode
- score/progress
- preference profile
- results
- theming
- FoodSense
- TravelTaste
- `.kiro`
- tests
- two deployments
- Kiro-generated third demo *(moved from P1 in v0.2)*

### P1: Strongly desirable

- multi-direction swipe
- polished animations
- shareable results
- PBT coverage
- app scaffold template

### P2: Only if everything else is finished

- AI-generated deck content
- advanced recommendation algorithm
- visual app builder
- deck editor
- public gallery

---

## 22. Final Product Thesis

SwiperKit should not win because swiping is novel.

Swiping is not novel.

It should win because it demonstrates that a familiar interaction can be turned into a **small, understandable, extensible product foundation** capable of powering genuinely different applications.

The hackathon submission should make three things undeniable:

1. **The skeleton is real.**
2. **The applications are genuinely different.**
3. **Kiro materially accelerated and protected the process of extending that skeleton.**

The entire submission should reinforce one sentence:

> **SwiperKit turns structured content into interactive swipe experiences without rebuilding the application each time.**
