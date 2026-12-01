# SwiperKit Studio

A Kiro Crew app: pick a licensed dataset, approve a drafted brief, and a small crew of agents builds a new SwiperKit app in a git worktree.

## Why it matters to SwiperKit

SwiperKit turns structured content into swipe apps from configuration. Studio is the front door for that claim: a new app from a brief and a dataset, with no change under `packages/`. It is a thin page over the `swiperkit-app-generator` skill that lives in your SwiperKit clone. Studio does not copy or reimplement that skill.

Studio is not a no-code builder. It has no push, no pull request export and no review step. SwiperKit stands alone without it.

## Flow

1. Enter the path of your SwiperKit clone once. Studio checks the files, the tools and the generator contract version (it supports version 2).
2. Choose `recycle` or `rehearsal` and describe the deck in one sentence (up to 200 characters).
3. The **Brief writer** agent drafts `BRIEF.md`. You edit it and approve.
4. The **Generator** agent runs the skill in a new worktree on branch `studio/<app id>`. The page polls every 2 seconds and shows which files exist.
5. The page shows the exit state (`generated`, `needs-input` or `core-gap`), the Gaps, Decisions, Build iterations and Tests sections of `GENERATION.md`, and the counts and warnings from `deck.report.json`.
6. For `generated`, **Preview** builds the app and serves its static export on `127.0.0.1`. The dashboard cannot frame loopback addresses, so the page shows an open-in-browser link.

The catalogue suggests the App ids `bin-sorter` (recycle) and `instrument-quiz` (rehearsal), because `recycle-app/` already exists in the clone. You can change the id in the brief.

## How to install (for a judge)

Needs Kiro Crew 0.13.1 or later, and `git`, `node` and `pnpm` on PATH.

```bash
# 1. Install from the repository
kirocrew app install [REPO URL]
# 2. Allow this app's backend to run. Third-party app code is off by default.
kirocrew config set agent.apps_trusted '["swiperkit-studio"]'
#    (or, less narrow: kirocrew config set agent.apps_allow_third_party true)
# 3. Enable it
kirocrew app enable swiperkit-studio
```

Open **SwiperKit Studio** in the dashboard sidebar. Without step 2 the backend does not load and the page reports `app_execution_denied`.

You also need a local SwiperKit clone at contract version 2 with `git`, `node`, `pnpm` and `gh` installed (the skill's own steps use them). Studio itself never runs `gh`.

To work on Studio itself: `cd ui && npm install && npm run build` (commit `ui/dist/index.mjs`), then `.venv/bin/python -m pytest -q` after `python3 -m venv .venv && .venv/bin/pip install pytest aiohttp`.

## How Kiro was used

- **Spec-driven build.** `.kiro/specs/studio-mvp/` holds requirements (EARS), design and tasks. Each task traces to requirement ids. The design records where the build departed from the sketch.
- **Steering.** `.kiro/steering/studio.md` holds the project rules (argument-list commands only, path confinement, no push, text-only rendering).
- **Hook files.** `.kiro/hooks/studio-safety-guard.kiro.hook` is a hook file that asks the agent to run `scripts/safety_scan.py` and the tests when backend or page code changes.
- **Skill reuse.** The Generator agent runs the SwiperKit generator skill from your clone, which was itself built and tested with Kiro. Studio only adds the invocation and the result view.
- **Agents.** Two Kiro Crew agents with minimal tool lists: `brief-writer` (`fs_read`, `fs_write`) and `generator` (`fs_read`, `fs_write`, `execute_bash`, `grep`, `glob`). A third file, `skills/studio-brief-writer`, teaches the brief format.
- **Kiro Crew App Kit.** Manifest, one dashboard page, backend route hooks and `ctx.spawn`. See `docs/app-kit-findings.md`.

## Limits

- Local only. It needs a local SwiperKit clone and runs on your machine.
- One run at a time. There is no cancel (the spawn API has none): "Stop watching" releases the run and keeps the worktree on disk. Studio deletes nothing.
- Studio never commits, pushes or opens a pull request. The generated app stays in the worktree under `<studio data dir>/runs/<app id>/` on branch `studio/<app id>`. The skill may add an importer entry to `pnpm-lock.yaml` there, and the page says so.
- Two datasets only (`recycle`, `rehearsal`). No bring-your-own dataset.
- App code runs inside the gateway process and is not sandboxed. `permissions` in the manifest are mostly advisory. Studio confines paths in its own code.
- The preview server is stopped by "Stop preview" and by starting a new run. It ends when the gateway ends.
- The skill's `pnpm install` needs network, so the manifest sets `permissions.network: true`.

## Fallback if `ctx.spawn` is missing

The primary path starts agents from the backend with `ctx.spawn.run`. If it is unavailable, or `config.json` in the app data dir contains `{"spawnMode": "page"}`, the backend returns the task and the page posts it to `POST /api/spawn` (listed in `permissions.api`), then attaches the returned id. No other change is needed.

## Verification status

The backend logic, the routes (with a fake `ctx`) and the page helpers are covered by tests that pass. **The live spawn loop, the install and the trusted-app setting were verified on 30 Nov 2026: installed through the dashboard, and one generation run on the Which Bin dataset produced a generated app of 24 cards (42 candidates, 12 filtered, 8 per bin) with an empty diff under `packages/`. The preview click-through has not been confirmed yet.**

## Licence

MIT, see `LICENSE`. Dataset attribution: `ATTRIBUTION.md`. Part of the SwiperKit entry for Kiroween 2026.
