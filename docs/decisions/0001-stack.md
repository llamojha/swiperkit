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

## To verify

- [ ] Vercel's supported Node.js versions include 26.x. If not, pin the Vercel project to the newest supported version and keep local development on 26. Static output doesn't depend on the build Node version.
