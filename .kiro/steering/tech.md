---
inclusion: always
---

# Tech stack and conventions

Decisions: `docs/decisions/0001-stack.md` (stack) and `docs/decisions/0002-from-dataset-to-game.md` (data pipeline, rules, effects, results).

- **Language:** TypeScript, strict mode (`tsconfig.base.json`). No `any` in public APIs.
- **Runtime:** Node 26 locally (`.nvmrc`, `engines.node >=26`) and on Vercel (`26.x`).
- **Branches:** mates branch from the current `phase/<n>-<slug>` branch; each phase push gets Vercel previews; phase PRs merge into `main` (production). See ADR 0001.
- **Apps:** Next.js App Router, one Next.js app per application folder (`foodsense-app/`, `traveltaste-app/`, generated apps), created from `templates/next-app/`. Static rendering; the swipe session is a client component. No API routes, database or auth.
- **Hosting:** Vercel, one project (`swiperkit`) for the whole site. Each app is a static export served under its own path (`/foodsense/`, `/traveltaste/`, ...), built with `SWIPERKIT_BASE_PATH`; a root script assembles the site and a landing page. A new app adds a path, not a project. See ADR 0001.
- **Workspace:** pnpm workspaces. Packages are `@swiperkit/schema`, `@swiperkit/core`, `@swiperkit/data` (Node-only deck build) and `@swiperkit/ui`. Apps consume them as TypeScript source through `transpilePackages`.
- **Runtime libraries:** Next.js, React, and Zod (schema package only). Nothing else: no state, CSS or animation libraries. Gestures use Pointer Events, and motion uses CSS transforms in `@swiperkit/ui`.
- **Schema:** Zod. Types are inferred from schemas (`z.infer`), never duplicated by hand.
- **Rules:** the JSON rule language from ADR 0002 (`eq`, `in`, `lt`, `gt`, `between`, `exists`, `contains`, `all`/`any`/`not`). Never `eval`, `Function` or code strings.
- **Tests:** Vitest. Use **fast-check** property-based tests for engine invariants (see `structure.md`). Playwright for app smoke and accessibility checks.
- **Persistence:** browser `localStorage` behind a storage interface in core, so tests can inject an in-memory store.
- **Decks:** built before `next build` by `pnpm deck:build`. The generated `deck.json` is committed; Vercel builds never fetch third-party data.

## Commands

- `pnpm check`: boundary check, typecheck, tests. Run it before saying a task is done.
- `pnpm check:boundaries`: architecture guard only.

## Testing approach

Implement the smallest coherent change, then add or update tests and run `pnpm check`. Do not use TDD.

## Data and licensing

Deck content from public datasets must keep attribution next to the data (`ATTRIBUTION.md` in the app folder) and respect the license (Open Food Facts: ODbL; Wikivoyage: CC BY-SA). Do not copy code or assets from earlier projects: this is a new-code-only hackathon.
