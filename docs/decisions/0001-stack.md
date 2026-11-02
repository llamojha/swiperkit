# ADR 0001: Stack

**Status:** accepted (2026-11-01). Supersedes the "React + Vite" line in PRD §11.

## Decision

| Concern | Choice |
|---|---|
| Language | TypeScript, strict |
| Runtime | Node 26 (`engines.node >=26`, `.nvmrc` = `26`) |
| App framework | Next.js (App Router), one Next.js app per application folder |
| Hosting | Vercel, one Vercel project per app (Root Directory = the app folder) |
| Workspace | pnpm workspaces, packages consumed as TypeScript source via `transpilePackages` |
| Validation | Zod, used by the schema package only. It is the one runtime library beyond Next.js and React |
| Tests (dev only) | Vitest, fast-check (property-based), Playwright |

Nothing else at runtime: no state library, no CSS framework, no animation library. Gestures and motion are built with Pointer Events and CSS transforms in `@swiperkit/ui`.

## Rendering model

- Pages render statically. The swipe session runs client-side (`"use client"` components in `@swiperkit/ui`), with state in `localStorage`. No API routes, no database, no auth.
- Decks are static JSON built **before** `next build` (see ADR 0002), so a Vercel build never calls a third-party dataset API.

## Consequences

- `@swiperkit/schema` and `@swiperkit/core` stay framework-free (no React, no Next imports), so they run in Node scripts, tests and the browser alike.
- `@swiperkit/ui` depends on React only, not on Next. Apps own the Next.js shell.
- Each app deploys independently and gets its own public URL, as the rules require.

## Verified (2026-11-02)

- Vercel's project settings offer Node up to `24.x`, not 26. Vercel projects are pinned to `24.x`; local development stays on Node 26 (`.nvmrc`). `engines.node` is `>=24` so both are valid. Nothing in the code may rely on a Node 25/26-only API.

## Branches and environments

- **Production:** `main`. Each app's Vercel project deploys `main` to its production URL.
- **One preview branch per phase:** `phase/<n>-<slug>` (e.g. `phase/1-foundation`). Mates' `crew/<mate>/<topic>` branches merge into the current phase branch, never into `main`. Every push to a phase branch gets a Vercel preview URL per app.
- **Phase exit:** QA checks the preview, then the phase branch merges into `main` through a GitHub PR, which promotes it to production. The next phase branch is cut from the updated `main`.
- **Vercel projects:** `swiperkit-foodsense` (root `foodsense-app/`) and `swiperkit-traveltaste` (root `traveltaste-app/`), framework Next.js, Node 24. An ignored-build step skips a build until the app folder has a Next.js config, and unaffected-project skipping avoids rebuilding an app no change touched. A generated third app gets its own project the same way.
