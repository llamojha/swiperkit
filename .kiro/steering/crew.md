---
inclusion: always
---

# Working as part of the crew

Several Kiro Crew mates build this repo in parallel. The full plan is in `docs/crew-plan.md`.

## Ownership

| Paths | Owner |
|---|---|
| `.kiro/steering/`, `docs/`, root config files, specs `swiper-schema`, `app-generator` | Lead |
| `packages/schema/`, `packages/core/`, specs `swiper-core`, `classification-mode`, `preference-mode`, `result-engine` | Engine |
| `packages/ui/`, spec `swiper-ui` | UI |
| `foodsense-app/`, spec `foodsense` | FoodSense |
| `traveltaste-app/`, spec `traveltaste` | TravelTaste |
| `e2e/` | QA |

## Rules

- Write only inside the paths you own. For anything else, ask the owner, and give the exact change you need.
- The schema and the core's public API are the **contract**. Only the Lead changes them, through the `swiper-schema` and `swiper-core` specs.
- Work on your own branch `crew/<mate>/<topic>`. Never commit to or push `main`.
- Root files (`package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig*.json`) go through the Lead. If you need a dependency, ask for it.
- Before handing off: `pnpm check` passes, spec tasks are ticked, and the PR lists the requirement ids covered.
- If unsure which mate owns something, it belongs to the Lead.
