# ADR 0001: Stack

**Status:** accepted (2026-11-01). Supersedes the "React + Vite" line in PRD §11.

## Decision

| Concern | Choice |
|---|---|
| Language | TypeScript, strict |
| Runtime | Node 26 (`engines.node >=26`, `.nvmrc` = `26`) |
| App framework | Next.js (App Router), one Next.js app per application folder |
| Hosting | Vercel, one project (`swiperkit`) serving every app under its own path, e.g. `/foodsense/` (amended 2026-11-02, see "Hosting: one site, one path per app") |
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
- Each app keeps its own folder and its own public URL (a path on the shared site), as the rules require ("2 separate folders"; "URL to the functional app(s)").
- Apps build with `next build --webpack`, not Turbopack (Next 16's default). The packages are consumed as TypeScript source and use `.js` import suffixes (NodeNext style), and Turbopack does not map `./x.js` to `./x.ts` inside transpiled packages. Each app's `next.config.ts` sets webpack `resolve.extensionAlias` (`.js` → `.ts`, `.tsx`, `.js`). Revisit if Turbopack gains extension aliasing.

## Verified (2026-11-02)

- Vercel builds on Node `26.x`: both new projects report `nodeVersion: 26.x` as their default. Local development and Vercel use the same major version (`.nvmrc` 26, `engines.node >=26`).

## Branches and environments

- **Production:** `main`. The `swiperkit` Vercel project deploys `main` to its production URL; each app is a path on it.
- **One preview branch per phase:** `phase/<n>-<slug>` (e.g. `phase/1-foundation`). Mates' `crew/<mate>/<topic>` branches merge into the current phase branch, never into `main`. Every push to a phase branch gets one Vercel preview URL with every app under its path.
- **Phase exit:** QA checks the preview, then the phase branch merges into `main` through a GitHub PR, which promotes it to production. The next phase branch is cut from the updated `main`.
- **Vercel project:** `swiperkit` (repo root), Node 26, Vercel Authentication on previews only, so production is public for judges.

## Hosting: one site, one path per app (amended 2026-11-02)

The first plan was one Vercel project per app, with the Root Directory set to the app folder (`swiperkit-foodsense`, `swiperkit-traveltaste`). It is replaced by one project because:

- judges get one link with a landing page that lists every app;
- a generated app needs no new Vercel project, only a path, which keeps "no rebuild of the skeleton" true for hosting too;
- branches cannot replace projects: a Vercel project builds one root and has one production branch, and the rules require the apps in separate folders of one repo.

How it works:

- Each app is still its own Next.js static export. `next.config.ts` reads an optional `SWIPERKIT_BASE_PATH` (for example `/foodsense`) into `basePath`. Unset, the app builds at `/`, so local development, the template and the e2e suite are unchanged.
- A root script builds every app with its path and copies each `out/` plus a static landing page into one output folder, which Vercel serves. The app list lives in one place in that script; a generated app is added there.
- Browser storage is already namespaced per app (`<appId>:theme`, `swiperkit:v1:<appId>:<deckId>`), so apps sharing an origin do not see each other's state.

Cost: every push rebuilds every app (each export takes well under a minute), instead of only the app a change touched.
