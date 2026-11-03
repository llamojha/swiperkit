---
inclusion: always
---

# Working as part of the crew

Ten Kiro Crew mates build this repo, and the work is spec-first. The full plan is in `docs/crew-plan.md`.

## Ownership

| Paths | Owner |
|---|---|
| `docs/plan.md`, `docs/crew-plan.md`, `docs/hackathon/`, `.kiro/steering/`, `.kiro/hooks/`, root config files | Producer |
| `.kiro/specs/**` (requirements, design, task text) | Spec Architect |
| `docs/design/`, `*-app/theme.css`, `packages/ui/src/tokens/` | Designer |
| `*-app/deck.config.ts`, `*-app/data/`, `*-app/deck.json`, `*-app/deck.report.json`, `*-app/ATTRIBUTION.md`, `*-app/boundary-words.json`, the `expected` rules block in `*-app/swiper.config.ts`, `briefs/` | Curator |
| `packages/schema/`, `packages/core/`, `packages/data/` | Engine |
| `packages/ui/` (except tokens) | UI |
| `templates/next-app/`, rest of `*-app/` (including generated apps), `.kiro/skills/swiperkit-app-generator/`, the generator's own hooks in `.kiro/hooks/` | App Builder |
| `e2e/`, `*-app/e2e/`, `docs/demo/generator-tests.md`, `docs/demo/generator-runs/` | QA |
| `docs/kiro-usage.md`, `docs/launch/` | Storyteller |

Builders tick the task checkboxes in specs for their own tasks. That is the one write any builder makes outside their own paths.

## Rules

- Only start building from a spec marked `Status: approved` at the top of its `requirements.md`.
- Write only inside the paths you own. For anything else, ask the owner, and give the exact change you need.
- The schema and the core's public API are the **contract**. Changes go through the Spec Architect and need the Producer's approval.
- Work on your own branch `crew/<mate>/<topic>`, cut from the **current phase branch** `phase/<n>-<slug>`, not from `main`. Only the Producer merges crew branches into the phase branch, and only a reviewed phase PR merges into `main` (production). Never push `main` or a phase branch yourself.
- Every push to a phase branch deploys a Vercel preview for each app. Check your work there when your task changes what an app shows. See `docs/decisions/0001-stack.md` § Branches and environments.
- Dependencies and root files (`package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig*.json`) go through the Producer.
- Before handing off: `pnpm check` passes, your tasks are ticked, and the PR lists the requirement ids covered. QA reviews it before the merge.
- If unsure who owns something, it belongs to the Producer.
