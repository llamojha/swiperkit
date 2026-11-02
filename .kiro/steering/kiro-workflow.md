---
inclusion: always
---

# How we work with Kiro

Judges score "Technological Implementation" on how deeply Kiro was used. The workflow itself is part of the product.

## Specs

- One spec per feature in `.kiro/specs/<name>/`: `requirements.md`, `design.md`, `tasks.md`.
- Planned specs: `swiper-schema`, `swiper-core`, `swiper-ui`, `classification-mode`, `preference-mode`, `result-engine`, `foodsense`, `traveltaste`, `app-generator`.
- Write requirements as user stories with EARS acceptance criteria ("WHEN ... THE SYSTEM SHALL ..."). Each engine invariant from `structure.md` becomes a requirement that a property-based test covers.
- Every task traces to requirement ids. Tick tasks off as they are completed. A spec whose tasks don't match the code is a lost point.
- If the implementation departs from the design, update `design.md` in the same change. Don't leave silent drift.

## Steering

- `product.md`, `tech.md`, `structure.md`, `hackathon-compliance.md` and this file are always included.
- `design.md` loads when working on UI or apps. `app-authoring.md` loads inside `*-app/`. `testing.md` loads on test files.
- Change steering when a decision changes. Steering records rules, not progress.

## Hooks and MCP

- Hooks live in `.kiro/hooks/`. Each one automates a real check (boundaries, tests, schema/accessibility validation). Don't add trivial hooks.
- Playwright MCP is used for app smoke tests, keyboard-only walkthroughs and screenshots.

## Evidence for the write-up

The Devpost form needs a "how we used Kiro" write-up. Keep `docs/kiro-usage.md` up to date at **milestone boundaries only**, not per task. Record:
- which Kiro surface (IDE, CLI, Crew) was used for what;
- what a spec, hook, steering rule or PBT caught or prevented, with a concrete example;
- how spec-driven work compared to vibe coding on this project.

Durable decisions go in the docs. Routine progress does not.

## Session log

The Producer commits a session summary to `docs/sessions/YYYY-MM-DD-HHMMSS.md` (real clock, never overwrite) at each milestone: a completed wave of merges, a phase PR, a deploy, or before a context reset. Sections: Summary, Key Decisions (with reasons), Outcomes (SHAs, test counts), What specs, tests and hooks caught, Open Items. This is the raw trail behind `docs/kiro-usage.md`; the Storyteller distils from it. No secrets, no tokens.
