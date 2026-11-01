# Kiroween 2026: Idea Evaluation

Both ideas target **Skeleton Crew**. Scored 2026-11-01 against the official judging criteria (20% each), plus feasibility and rules risk, which decide whether the project can actually be finished and judged.

## Ideas

**A. SwiperKit.** Schema-driven foundation for swipe apps (TypeScript, React, Zod, static hosting, no backend). Two apps: FoodSense (objective classification with feedback and score) and TravelTaste (subjective preferences turned into a profile and recommendations). Stretch goal: Kiro generates a third app from a spec without changing the core.

**B. AgentCrew.** A `crew.yaml` blueprint plus a visual builder that compiles to Strands code and deploys to Bedrock AgentCore (Runtime, Memory, A2A, Agent Registry, observability). Two apps: Travel Crew (supervisor topology) and Learning Crew (graph topology).

## Stage 1 gate

| Check | A | B |
|---|---|---|
| Fits Skeleton Crew, two folders | Yes | Yes |
| Kiro use central | Yes (specs, steering, hooks, PBT) | Yes (adds custom agents, MCP) |
| Clean "new project" story | **Risk:** earlier swipe work exists (the PRD names "Kiro Swipper"; there is also a prior swipedeck-template). Needs a fresh repo, new code and a disclosure | Lower risk, though earlier Strands/RimWorld code must not be reused undisclosed |

## Scoring (1–10, our estimate of a well-executed version)

| Criterion | A | B | Why |
|---|---|---|---|
| Potential Impact | 5 | 8 | B targets a real, current developer pain. Swipe apps are a nice-to-have, and FoodSense/TravelTaste are toy end products |
| Technological Implementation (Kiro) | 7 | 8 | Both suit specs, steering, hooks and PBT well. B adds custom agents and AWS MCP naturally |
| Design | 8 | 5 | A is all UI and polish. B's builder, graph view and deploy console are a lot of surface to polish in 5 weeks |
| Innovation / Idea | 4 | 7 | Swiping is not novel, and the PRD admits an Impulse Kit (2025) overlap. "Compose for agent systems" is fresher, though AgentCore CLI/starter tooling covers part of it |
| Presentation | 8 | 6 | A demos instantly and visually. B's deploy takes minutes and agent output is text-heavy; it can be edited down |
| **Judged total** | **32/50** | **34/50** | Close. B wins only if fully delivered |
| Feasibility in 33 days | **9** | **3** | A is ~3 packages plus 2 static apps. B is a compiler, codegen, five AWS integrations, a web builder, a test console and 2 apps |
| Judge-testability | High | **Low** | Rules require free, unrestricted access until Jan 29, 2027. B needs a hosted backend with Bedrock spend and abuse exposure, and judges cannot exercise the headline "deploy a crew" without AWS credentials |

## Risk-adjusted view

B's judged score is 2 points higher **if completed**. Its scope is roughly 3–4× larger, it depends on AWS services whose APIs (A2A on AgentCore, Agent Registry) may shift or be region-limited, and it runs up live AWS cost through judging. A half-finished B scores lower than a finished A on Design and Presentation, and probably on Impact too, because judges score "what's demonstrated".

A's main weaknesses are fixable: low novelty and weak impact.

## Decision

**Recommend A, SwiperKit**, with these changes to raise Impact and Innovation:

1. **Make the Kiro-generated third app the headline** instead of a stretch goal. "Spec in, new app out, core untouched" is the novel part, and it scores Tech Implementation as well. Ship it as a Kiro skill/power plus a steering file that anyone can use.
2. **Pick demo apps with a real audience**, e.g. keep FoodSense for kids/education and make TravelTaste produce a shareable result. State who each app is for.
3. **Lean into Halloween in the theme layer** (one app themed as a "haunted" deck). It costs little and proves theming. Category fit doesn't require it, but judges remember it.
4. **Settle eligibility now:** fresh repo, first commit after Oct 30, no copied code from earlier swipe projects, plus a README "Prior work" disclosure.
5. Optional: build a small **Kiro Crew app** (e.g. a crew that generates and validates new SwiperKit decks) for the Best Kiro Crew App bonus.

**Kiroween 2025 participation (novibenocode.com):** this adds Best Ghost of Kiroween Past ($2,000) to whichever idea we pick. It goes to the highest overall score among 2025 registrants, so it rewards finishing a polished project. That favors A. Neither idea overlaps No Vibe No Code, but no code from it may be reused, and the README should mention the 2025 project only as context, not as a foundation.

Pick B instead only if we have a teammate dedicated to the AWS side and accept a hosted demo budget through Jan 29.

## Readiness rubric projection (v2026.0, 100 pts)

This applies `.kiro/skills/kiroween-readiness/SKILL.md` to each PRD as a forecast; there is no repo yet. **Planned** means the PRD built exactly as written. **Likely** means what one person realistically delivers by Dec 4. This item-level pass replaces the rough 10-point estimate above. The rubric gives more weight to cold-start usability, category fit and code hygiene, and those are AgentCrew's weak spots.

| Section | Max | SwiperKit planned | SwiperKit likely | AgentCrew planned | AgentCrew likely |
|---|---|---|---|---|---|
| A Submission readiness | 15 | 15 | 15 | 15 | 15 |
| B Potential Impact | 15 | 12 | 11 | 12 | 10 |
| C Technological Implementation | 15 | 13 | 12 | 15 | 14 |
| D Design | 15 | 15 | 13 | 12 | 7 |
| E Innovation/Idea | 15 | 9 | 8 | 12 | 11 |
| F Presentation | 15 | 14 | 13 | 11 | 9 |
| G Category fit | 10 | 10 | 10 | 8 | 7 |
| **Total** | **100** | **88** | **82** | **85** | **73** |
| Band | | Strong | Strong | Strong | Gaps |

### Item notes

- **B1 user/problem (6):** SwiperKit 4: the creator audience is plausible, but the end apps are generic. AgentCrew 6: a concrete pain for Strands/AgentCore developers.
- **B2 cold start (5):** SwiperKit 5: static site, buttons and keyboard, reduced motion. AgentCrew 2: needs an AWS account, Bedrock model access and IAM before any value.
- **B3 adoption (4):** SwiperKit 3, AgentCrew 4.
- **C4 MCP (2):** SwiperKit 0 as written, because the PRD has no MCP. AgentCrew 2 (AWS docs/AgentCore MCP).
- **C1–C3, C5:** full marks for both if specs, steering, hooks, PBT and custom agents are tracked.
- **D1–D3:** SwiperKit is mostly UI, so 5/6/4. AgentCrew's builder, graph view and deploy console are a lot to polish (planned 4/5/3), and credential handling adds D3 risk.
- **E1 originality (6):** SwiperKit 3 (swiping is familiar), AgentCrew 4 (agent builders were common in 2025–26).
- **E2 differentiation (5):** both 4. SwiperKit names Impulse Kit; AgentCrew names existing AWS tooling.
- **E3 unusual resources (4):** SwiperKit 2 (hand-curated decks). AgentCrew 4 (A2A + Registry + AgentCore combined).
- **F2 end-to-end proof (5):** SwiperKit 5, AgentCrew 3 (deploys take minutes and output is text-heavy).
- **G1 category definition (6):** SwiperKit 6, a lean template. AgentCrew 4: a heavy platform is a stretch for "lean enough to be clear".

### SwiperKit with four cheap upgrades: ~93 planned

1. Add MCP to the workflow, e.g. Playwright MCP for UI checks and a docs MCP for the schema (C4 +2).
2. Build decks from public datasets: Open Food Facts for FoodSense, Wikivoyage/Wikidata for TravelTaste, with attribution (E3 +2).
3. Give one deck a Halloween theme and add a screenshot gallery (F3 +1).
4. Make the Kiro-generated third app plus the SwiperKit Studio Crew app the headline (E1 +1).

## Final decision

**SwiperKit.** It leads by 3 points as planned and 9 points as likely delivered, and it is the safer base for every bonus prize we target.
