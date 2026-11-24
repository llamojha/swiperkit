# Final checklist

Paste this into `<name>-app/GENERATION.md` under "Tests" (or at the end of "Core untouched") with each box ticked or struck through with a reason. The state is `generated` only if every box is ticked. Replace `<name>` and `<base>`.

```md
- [ ] Brief read: Audience, Decision and Dataset present; licence allows reuse with attribution
- [ ] Sample has at least 40 records; every map entry is logged with its sample field and fill rate
- [ ] App name source logged (caller `name`, `App id:` line, brief title, or folder name as fallback)
- [ ] Mode, action ids, labels (plain words, no emoji), directions and keys logged with the reason
- [ ] `deck.config.ts` and `swiper.config.ts` pass `parseAppConfig`; no custom function (or it is justified in the log)
- [ ] Rule inputs are in `meta`; `select.size` is 20 to 30; `balanceBy` is set (meters mode: absent, there is no answer to balance)
- [ ] `pnpm --filter <name>-app deck:build` is healthy: 20 to 30 selected, no `shortfall`, `unbalanced-answers` or `deck-size-outside-recommended`
- [ ] Every build iteration (at most 5) is in the table with counts, warnings and the one change
- [ ] `pnpm --filter <name>-app deck:check` exits 0; `deck.json` and `deck.report.json` are the committed files
- [ ] `theme.css` is tokens only, scoped to `[data-app="<name>"]`, Haunted block kept; every token pair meets WCAG AA in both variants
- [ ] `app.id`, `theme.id`, the folder id and the `theme.css` scope are all `<name>`
- [ ] Copy is written (prompt, first-run line, sublabels, state screens, result lines) with a `variants.haunted.` map that changes wording only; no engine terms, no emoji
- [ ] `ATTRIBUTION.md` has every section filled (source, licence with link, retrieval date, files, changes, own work); no `TODO`
- [ ] `app.name` and `app.instruction` in `swiper.config.ts` are the app's own, not the template's "Starter" values (`app.test.ts` enforces it)
- [ ] `README.md` has no `TODO`; `app/Game.tsx` shows the real data credit; `package.json` description is the app's own
- [ ] `grep -rIn TODO <name>-app --exclude-dir=node_modules --exclude-dir=out --exclude-dir=.next` matches only `app.test.ts` (and `GENERATION.md` before it is written)
- [ ] Odd or misleading source descriptions kept (and listed under Gaps) or dropped by a rule or filter, with the counter named
- [ ] No image or asset that was not made in this run
- [ ] `pnpm --filter <name>-app test` passes (config, deck, compatibility, 20 to 30 cards, sources, contrast, no emoji, documents)
- [ ] `<name>-app/e2e/<name>.spec.ts` built from `e2e/templates/app-smoke.spec.ts` (only the CONFIG block changed) and passes against `out/`, including 390x844 and 320x568
- [ ] `pnpm check` passes
- [ ] `<name>-app/boundary-words.json` written; no generic code word in it; `pnpm check:boundaries` passes
- [ ] `git diff --stat <base> -- packages/` printed nothing
- [ ] `git status --porcelain -- packages/` printed nothing
- [ ] Nothing was written outside `<name>-app/`, except the `pnpm-lock.yaml` importer entry for the new app (recorded in the log)
- [ ] Base commit and date recorded in `GENERATION.md` (not in `deck.json`)
- [ ] Final message lists the next steps: preview command, the two site-registration edits (`APPS` in `scripts/build-site.mjs`, a card in `site/index.html`), and `pnpm check` plus `pnpm test:e2e`
- [ ] Final state written: generated | needs-input | core-gap

Meters mode only (the Decision names `meters`):
- [ ] Mode `meters` logged with the brief sentence that decided it; the `Meters` table has 1 to 6 valid rows, and no `Ends the run at` side equals its bar's `Start`
- [ ] Column map logged: every action-by-bar pair has a whole-number column with its fill rate (at most 5 percent not numeric), mapped under `map.meters`; `map.lessons` and `map.explanation` mapped from `lesson_<action>` and `note`
- [ ] Lesson coverage logged: at least 80 percent of records have a line (own or `note`) for every action; the share with their own line is stated
- [ ] No amount or lesson was computed, scaled or written by the generator (stop rules 3 and 9); `data/prepare.mjs` does not touch them
- [ ] `deck.drops['bad-meter-value']` is at most 20 percent of `deck.counts.read`
- [ ] Playability (step 6.3): the three scripted runs are logged with their card index or `finished`, and none ended at card 3 or earlier
- [ ] `result` is `meter-summary` then `lessons`; `order` is not `adaptive`; the e2e spec uses `MODE` `"until-results"`
```

For `needs-input` and `core-gap`, tick only what was reached, strike through the rest with "not reached", and state the gap under "Gaps" (the missing section, the sample shortfall with numbers, or the generic capability with the ADR 0002 stage and the smallest config field or extension point that would provide it).
