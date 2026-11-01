---
inclusion: always
---

# Tech stack and conventions

- **Language:** TypeScript, strict mode (`tsconfig.base.json`). No `any` in public APIs.
- **Workspace:** pnpm workspaces. Packages are `@swiperkit/schema`, `@swiperkit/core` and `@swiperkit/ui`. Apps live in `foodsense-app/` and `traveltaste-app/`.
- **Schema:** Zod. Types are inferred from schemas (`z.infer`), never duplicated by hand.
- **UI:** React 19 + Vite. Build animation on CSS transforms or a small library; the gesture logic lives in `@swiperkit/ui` only.
- **Tests:** Vitest. Use **fast-check** property-based tests for engine invariants (see `structure.md`). Playwright for app smoke and accessibility checks.
- **Persistence:** browser `localStorage` behind a storage interface in core, so tests can inject an in-memory store.
- **Hosting:** static. Each app deploys independently.

## Commands

- `pnpm check`: boundary check, typecheck, tests. Run it before saying a task is done.
- `pnpm check:boundaries`: architecture guard only.

## Testing approach

Implement the smallest coherent change, then add or update tests and run `pnpm check`. Do not use TDD.

## Data and licensing

Deck content from public datasets must keep attribution next to the data (`ATTRIBUTION.md` in the app folder) and respect the license (Open Food Facts: ODbL; Wikivoyage: CC BY-SA). Do not copy code or assets from earlier projects: this is a new-code-only hackathon.
