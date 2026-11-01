# SwiperKit crew plan

How the build is split across Kiro Crew mates. Each mate is a named assistant with its own memory, model, workspace and standing thread. See the Kiro Crew docs page "Mates".

Using mates is also write-up evidence: the rules ask how the Kiro surfaces (IDE, CLI, Web, Crew) were used and how they differed. Record that in `docs/kiro-usage.md`.

## The one rule that makes splitting work

**Freeze the contract before fanning out.** The Lead writes the `swiper-schema` spec and the public API section of the `swiper-core` design first. Every other mate builds against that contract. Changing the contract goes through the Lead. Without a contract, five agents produce five incompatible engines.

## Roster

| Mate | Owns (write access) | Starts | Notes |
|---|---|---|---|
| **Lead** | `.kiro/steering/`, `docs/`, root config (`package.json`, `pnpm-*`, `tsconfig*.json`), specs `swiper-schema` + `app-generator`, merges | Now | Can be this session. Integrates and reviews every PR against the specs |
| **Engine** | `packages/schema/`, `packages/core/`, specs `swiper-core`, `classification-mode`, `preference-mode`, `result-engine` | After contract | Property-based tests for all 7 invariants |
| **UI** | `packages/ui/`, spec `swiper-ui` | After contract (works against a stub engine) | Gestures, card stack, controls, accessibility, theme tokens |
| **FoodSense** | `foodsense-app/`, spec `foodsense` | After contract (deck content can start earlier) | Open Food Facts deck, attribution, theme, results screen |
| **TravelTaste** | `traveltaste-app/`, spec `traveltaste` | After contract (deck content can start earlier) | Wikivoyage deck, trait weights, profile and share card |
| **QA** | `e2e/` (Playwright), readiness reports | Phase 2 | Separate context on purpose: reviews what others built. Runs the readiness rubric weekly |
| **Studio** | separate repo `swiperkit-studio` | ~Nov 20, after the API freeze | Kiro Crew app for the bonus prize |
| **Storyteller** | `docs/kiro-usage.md` drafts, blog, social, video script, Devpost text | ~Nov 24 | Writes from the evidence; the Lead approves |

To save credits and host memory, have **at most 3 mates working at the same time**. The FoodSense and TravelTaste mates can be one "Apps" mate if credits get tight.

## Phases

| Phase | Dates | Active mates | Exit |
|---|---|---|---|
| 0. Contract | Nov 1–3 | Lead | `swiper-schema` spec approved; core public API in `swiper-core/design.md` |
| 1. Foundation | Nov 3–8 | Engine, UI, Lead | A stub app completes a deck with swipe, buttons and keyboard |
| 2. FoodSense | Nov 6–12 | Engine, FoodSense, QA | FoodSense deployed |
| 3. TravelTaste | Nov 13–19 | Engine, TravelTaste, QA | TravelTaste deployed, `packages/` diff has no app logic |
| 4. Prove the skeleton | Nov 20–25 | Lead (third app), Studio, QA | Third app generated with no `packages/` changes; API frozen |
| 5. Polish | Nov 26–Dec 1 | UI, apps, Storyteller | Readiness score ≥ 90 |
| 6. Submit | Dec 2–4 | Lead, Storyteller | Video, Devpost form, repo public |

## Working rules

- **One branch and worktree per mate:** `crew/<mate>/<topic>`. Mates never commit to `main`.
- **Write only inside owned paths.** If a change is needed elsewhere, ask the owner (or the Lead for the contract) in their thread. Don't edit it yourself.
- **Before every PR:** `pnpm check` passes, the spec's `tasks.md` boxes are ticked for the work done, and the PR description lists the requirement ids covered.
- **Root files** (`package.json`, `pnpm-lock.yaml`, `tsconfig*.json`, `pnpm-workspace.yaml`) change only through the Lead, so lockfile conflicts don't happen.
- **Handoffs** happen in the mate's thread: what changed, which spec tasks, PR link, open questions.

## TODO

- [ ] Lead: write the `swiper-schema` spec and the core public API (Phase 0)
- [ ] User: enable **Settings → Developer → Feature Previews → Mates** if it is not on yet
- [ ] User: create the mates (Engine, UI first) on the Mates page, built from `kirocrew`, with this repo's worktree as their workspace
- [ ] Set each mate's goal from its roster row above, with check-ins
- [ ] Decide whether to merge FoodSense and TravelTaste into one "Apps" mate
