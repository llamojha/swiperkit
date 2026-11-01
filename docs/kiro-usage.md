# How we used Kiro

Source for the Devpost "how Kiro was used" write-up and the blog post. Update at milestone boundaries only.

## Kiro surfaces

| Surface | Used for |
|---|---|
| Kiro Crew | Hackathon research, idea scoring with the readiness rubric, repo scaffold, steering |
| Kiro IDE | _TBD_ |
| Kiro CLI | _TBD_ |

## Steering

- Nov 1: foundational steering written before any engine code. `product`, `tech`, `structure`, `hackathon-compliance` and `kiro-workflow` are always on; `design`, `testing` and `app-authoring` load only on matching files. `structure.md` turns the "core stays generic" principle into rules that `scripts/check-boundaries.mjs` enforces.

## Specs

_TBD per spec: how it was structured, what changed during implementation._

## Hooks

| Hook | Trigger | What it caught |
|---|---|---|
| Core boundary guard | Save under `packages/` | _TBD_ |
| Engine tests on save | Save in core/schema `src/` | _TBD_ |
| Validate app definitions | Save of `*.swiper.yaml` / decks | _TBD_ |

## MCP

_TBD: Playwright MCP use._

## Property-based testing

_TBD: invariants covered, bugs found that unit tests missed._

## Spec-driven vs vibe coding

_TBD._
