# Reading `deck.report.json`

`pnpm --filter <name>-app deck:build` writes `deck.json` and `deck.report.json` next to `swiper.config.ts`. The report is deterministic: the same config, input and seed give the same bytes. Read it after every build. Definitions come from `.kiro/specs/swiper-data/design.md` "Build report".

## Shape

```text
appId, deckId, mode, seed, reportVersion, schemaVersion
deck.input        { format, path }
deck.counts       { read, filteredOut, dropped, candidates, requested, selected }
deck.drops        { <reason>: count }        only non-zero reasons
deck.samples      { <reason>: [ { index, line?, sourceId?, path? } ] }   first 5 per reason
deck.balance      { by, groups: [ { key, available, selected } ] }
expected          { rules: [ { index, action, matched } ], selectedByAction, undecided }   classification only
warnings          [ { code, count, message } ]
```

Every record has exactly one outcome: `read = filteredOut + dropped + candidates`. `candidates` is what survived filter, mapping and rules; `selected` is what the size, seed and balance picked from them.

## Health

In `meters` mode the health rule below also needs `bad-meter-value` drops of at most 20 percent of `deck.counts.read`; `unbalanced-answers` and `expected` do not apply (there is no answer to balance).

The deck is healthy when all hold:

1. the build succeeded (exit code 0),
2. `deck.counts.selected` is between 20 and 30,
3. `warnings` contains none of `shortfall`, `unbalanced-answers`, `deck-size-outside-recommended`.

Other warnings (`image-without-alt`, `tags-truncated`) do not make the deck unhealthy; fix them if cheap and note them in the log.

## What each warning means and the one change to try

| Warning | Meaning | Try (one change) |
|---|---|---|
| `shortfall` | Fewer candidates than `select.size`; all were selected | Widen `select.filter`, or add a rule so more records are decided, or lower `size` (not below 20). If `candidates` is under 20 even with the widest honest filter, the sample is too small for the brief: `needs-input`. |
| `unbalanced-answers` | One action holds more than 60% of the selected cards | Set `balanceBy: "expected"` if it is not set. If it is set and still unbalanced, one answer has too few candidates (see `expected.rules[].matched` and `balance.groups[].available`): add a rule for that answer, widen its values under `in`, or reduce the number of actions. |
| `deck-size-outside-recommended` | `selected` is under 20 or over 30 | Set `size` between 20 and 30; if `selected` is still under 20, it is a `shortfall` problem. |
| `image-without-alt` | An image was mapped without alt text | Map `alt`, or do not map the image. A generated app maps no images. |
| `tags-truncated` | A tags list was cut | Map fewer tags or none. |

## What each drop reason means

| Reason | Meaning | Usual cause and fix |
|---|---|---|
| `missing-id`, `missing-title`, `missing-source-id` | The mapped field was empty or absent | Wrong field path or sparse field: map a field with a high fill rate (step 1 of the procedure lists fill rates). Many of these = map a different field. |
| `invalid-card` | The mapped card failed the schema (the first issue path is in `samples`) | A value too long or of the wrong type. The build never truncates. Fix the map or clean the text in `data/prepare.mjs`. When every record drops with path `id`, the id has characters a card id may not have (card ids allow letters, digits and `. _ : -`; a URI fails): derive a clean id in `data/prepare.mjs` (the prepared path of procedure step 4). |
| `no-rule-matched` | A classification rule set decided nothing for this record | Expected for non-target records (this is how rules, not hand labels, decide). Too many of these inside the target set means a rule misses a value: read `deck.samples` and `expected.rules[].matched`; add the missing value to an `in` list or add a rule. Count equals `expected.undecided`. |
| `missing-expected`, `unknown-expected` | The card's `expected` is empty or names no declared action | Only with `map.expected`; the generator derives answers with rules instead, so this means a config mistake. |
| `duplicate-id` | Two records had the same id | The id field is not unique: pick a unique field. |
| `duplicate` | `dedupeBy` found the same value again | Expected; keep. If it removes most records, `dedupeBy` names a field with few distinct values. |
| `no-traits` | A preference card had no trait values | Map a field that exists; check `scale`. |
| `bad-meter-value` | A meters card had an amount that is empty, not a number, not whole or outside `[-1000, 1000]` (`meters` mode only). An amount larger than the bar's range is not a drop: it is an error of the deck check (`meter-amount-out-of-range`), so fix the sample | Read `deck.samples` for the column and the value. A stray text value or a blank cell is a problem in the sample: more than 5 percent in one column is `needs-input` naming the column and the share, and the generator does not patch it. More than 20 percent of `deck.counts.read` dropped is unhealthy for the same reason. Never turn a blank into `0`. |
| `not-an-object`, `malformed-line` | The input is not records | A reader or `recordsAt` problem. |

`deck.counts.filteredOut` is the records `select.filter` removed. A large number is normal when the sample includes non-target categories on purpose.

**Where non-target records land.** A non-target record is counted in `filteredOut` when `select.filter` excludes it, and in `deck.drops['no-rule-matched']` (equal to `expected.undecided`) when the rules refuse it instead. The brief decides which: if it names the target set by a raw field, filter on it; if it names the answers by value, let the rules refuse the rest. Use one mechanism per class of record, and say which in the log, so the two counters are not both used for the same records.

## Iteration discipline

1. Change ONE thing per iteration: a rule, a filter, the map, or the size. Never two.
2. After each build, add a row to the log: iteration number, `selected`, selected per action (`expected.selectedByAction`), warnings (codes), the change made and why.
3. Maximum 5 iterations, counting the first build. If the deck is still unhealthy after the 5th, stop with `needs-input` and state what the sample lacks, with numbers from the report, for example "only 9 records decide as Compost".
4. Do not hand-edit `deck.json` or `deck.report.json`. Do not lower the 20-card floor or hide a warning to reach health.
5. When healthy, run `pnpm --filter <name>-app deck:check`. It builds in memory and compares bytes with the committed files; it must exit 0 (exit 3 means the committed files are stale: rebuild).

## Reading rule hits

`expected.rules[i].matched` counts the records (after filter and mapping) that rule decided first. A rule with `matched: 0` is dead: wrong field, wrong value (remember `eq` and `in` compare exactly, including case and trailing spaces), or a rule that reads a raw field instead of a mapped `meta.*` field. Rules run on the mapped card; `select.filter` runs on the raw record.
