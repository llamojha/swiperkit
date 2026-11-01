---
inclusion: fileMatch
fileMatchPattern: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "vitest.config.ts"]
---

# Testing

## Approach

- Implement the smallest coherent change, then add or update tests. No TDD.
- Run targeted tests while working (`pnpm vitest run <path>`), and the full `pnpm check` before calling a task done.
- Keep runs light: no parallel full-suite runs or watch modes left running in the background.

## Property-based tests (fast-check)

- Each engine invariant in `structure.md` has at least one property test in `packages/core`, named after the invariant (e.g. `progress never exceeds deck length`).
- Build arbitraries for app definitions and decks from the Zod schema shape. Generate valid definitions with 1–50 cards, 2–4 actions, and both classification and preference modes.
- Generate action sequences, including invalid action ids and actions after the deck completes. The engine must reject these without corrupting state.
- When fast-check finds a counterexample, keep it as a regular unit test so it never comes back.
- Note in `docs/kiro-usage.md` any bug a property test found that unit tests missed. That goes in the write-up.

## Schema tests

- Valid fixtures parse. Each invalid fixture fails with a specific error path.
- Every app definition in `*-app/` is validated in CI by the same schema the runtime uses.

## App tests (Playwright)

- One smoke test per app: open, complete the deck using **keyboard only**, see the result screen.
- One check per app that every action button has an accessible name.
- Run against the built static output, not the dev server.

## Determinism

Engine tests never use real time or randomness. Inject a clock and a seeded random source.
