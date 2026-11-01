# SwiperKit

**Build swipe experiences from a schema.**

SwiperKit is an open-source foundation for swipe-based apps. You define the cards, the actions and the result. SwiperKit provides gestures, the card stack, scoring, feedback, preference tracking, theming, persistence and accessible button and keyboard controls.

Built for [Kiroween 2026](https://kiroween.devpost.com), **Skeleton Crew** category.

> Status: setting up. Nothing runs yet.

## One skeleton, two different apps

| App | Folder | Mode | Result |
|---|---|---|---|
| **FoodSense** | [`foodsense-app/`](foodsense-app) | Classification: objective answers | Score, streaks, explanations, what to review |
| **TravelTaste** | [`traveltaste-app/`](traveltaste-app) | Preference: no right answer | Weighted travel profile and recommendations |

Both apps use the same packages and keep all domain logic out of the core.

## Repository layout

```text
.kiro/              Kiro specs, steering, hooks, skills, MCP settings
packages/schema/    App definition schema, validation, types (@swiperkit/schema)
packages/core/      Framework-free engine: deck, actions, scoring, preferences, results (@swiperkit/core)
packages/ui/        React card stack, gestures, controls, accessibility (@swiperkit/ui)
foodsense-app/      Application 1
traveltaste-app/    Application 2
scripts/            Repo checks (core/app boundary)
docs/               PRD and hackathon reference
```

## Development

Requires Node 20+ and pnpm.

```bash
pnpm install
pnpm check      # boundary check + typecheck + tests
```

## Category: Skeleton Crew

SwiperKit is the skeleton: a lean core that holds no domain logic. FoodSense and TravelTaste are two apps built on it with different purposes, modes and results. A third app can be generated from a new spec without changing the core.

## Prior work disclosure

This repository was created on 2026-11-01, inside the Kiroween 2026 Submission Period. The author built earlier, unrelated or separate projects, including a swipe-deck template (`swipedeck-template`), a "Kiro Swipper" prototype and the Kiroween 2025 entry [No Vibe No Code](https://novibenocode.com). **No code or assets from those projects are used here.** Third-party libraries are listed in each `package.json`.

## License

[MIT](LICENSE)
