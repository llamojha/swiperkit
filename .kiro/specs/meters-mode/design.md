# Design: meters-mode

Implements the third game mode `meters` (plan decisions D1 to D5). It amends `swiper-schema`, `swiper-data`, `swiper-core`, `swiper-ui` and `app-generator`; where this file and an older spec disagree about meters mode, this file wins once approved, and each older spec gets a one-paragraph amendment in the same change set (as the trait-sources change did on 2026-11-02). Types not defined here come from `@swiperkit/schema`.

## Overview

```text
build time:  brief + CSV -> deck.config.ts (map.meters, map.lessons) -> deck.json (cards carry meters + lessons)
run time:    swiper.config.ts (mode "meters", meters.items, meters.endWhen)
             -> engine: effects (non-trait) -> meter step (clamp) -> end check -> outcome.meterDeltas
             -> session state (+ meters, + ended) -> localStorage (same key, same format)
             -> result: meter-summary + lessons (replay of answers, ordered by movement) -> UI
```

Nothing in the loop calls a model. The lesson text exists in `deck.json` before the first swipe.

## Answers to the ten design questions

Each row is the chosen default and one line on the alternative that was rejected. Details follow in the sections named in the last column.

| # | Question | Chosen default | Rejected alternative | Section |
|---|---|---|---|---|
| 1 | Schema | Third union member `mode: "meters"`; `meters.items` 1 to 24 bars `{ id, label, description?, icon?, start, min, max }`; defaults `min 0`, `max 100`, `start` midpoint; three bars is the documented default in the brief, not enforced by the schema | Reuse `traits` with a flag: its score is `0.5 + 0.5 * profile / (exposure + prior)`, so it cannot start at a chosen value, cannot reach a limit and cannot be a resource | Schema |
| 2 | Per-card effects | The card carries `meters[actionId][meterId]` whole numbers; action-level `effects` stay for the six non-trait primitives; the `traits` effect and card trait weights are not used in this mode; schema bound `[-1000, 1000]`, deck bound `|amount| <= max - min` | Action coefficient times a card weight (the current `traits` form): it cannot give accept and deny independent amounts. A `{ meters: true }` marker effect was also rejected: it adds a config line with no meaning | Per-card amounts |
| 3 | Value model | Resource: `value = clamp(value + amount, min, max)` on whole numbers, in declaration order, applied delta recorded | Normalised 0..1 evidence average: it never reaches a limit on one card | Value model |
| 4 | End rules | Optional `meters.endWhen.at: { meterId: "min" \| "max" \| "both" }`; unlisted meters never end the run; first listed meter in declaration order wins; early end keeps the unanswered queue and sets `ended` | A flag on each meter item (spreads the rule over the declaration) or a rule-language expression over state (more power, needs a state evaluator; such a need is `core-gap`) | End rules |
| 5 | Lessons | `card.lessons[actionId]`, fallback `card.explanation`; ordered by driver-meter rank (movement, then declaration order), the ending answer pinned first; default 3 lines, 1 to 8; strategies `meter-summary` and `lessons` | Group lines per bar (more UI, same information); order by net change (a bar that went up and back down would look quiet) | Lessons |
| 6 | Result and deltas | Reuse the stat row delta (`+12`, `−8`) with the applied value; one feedback line of bars that rose and fell, no lesson during play; end screen shows `meter-summary` then `lessons` | Show the lesson after each choice: it spoils the end screen and slows play | Result and deltas |
| 7 | Persistence | Same key and format; optional `meters` and `ended` in state, written in meters mode only; restore replays the answers and rejects a mismatch; legacy fixtures prove old sessions load byte-identically | Bump `format` to 2 or the schema version: it would invalidate every saved session of the shipped apps | Persistence |
| 8 | Generator | Contract version 2; `Meters` brief section; columns `<action>_<meter>`, `lesson_<action>`, `note`; new `needs-input` and `core-gap` rules; playability check with the engine | Let the generator write lessons or amounts: stop rule 3 forbids invented data and nobody can verify it | Generator |
| 9 | UI | One stat row; 1 to 6 bars fit at 320 px; 7 to 24 scroll in a snap strip; generator limits a brief to 6; tick marks the loss side; polite live region; reduced motion removes fill transition and fade | Wrap into rows: the card falls off a 320x568 screen | UI |
| 10 | Testing | Schema, core and data unit tests; properties M1 to M3 plus invariants 1 to 7; legacy fixtures; golden worked example; e2e at 390x844 and 320x568; generator cases m01 and m02 | Visual snapshot tests as the main guard: they do not catch arithmetic or persistence faults | Testing |

## Schema

New file `packages/schema/src/meters.ts` (exported from `index.ts`):

```ts
export const MeterIdSchema = ActionIdSchema;                  // ^[a-z][a-z0-9-]{0,31}$ (same pattern as trait ids)
const Whole = z.number().int().min(-1000).max(1000);

export const MeterDefSchema = z
  .strictObject({
    id: MeterIdSchema,
    label: z.string().min(1).max(40),
    description: z.string().max(200).optional(),
    icon: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/).optional(),   // key for the app's stat icon slot
    start: Whole.optional(),
    min: Whole.default(0),
    max: Whole.default(100),
  })
  .transform((m) => ({ ...m, start: m.start ?? Math.floor((m.min + m.max) / 2) }));  // default start: midpoint

export const EndSideSchema = z.enum(["min", "max", "both"]);

export const MetersSchema = z.strictObject({
  items: z.array(MeterDefSchema).min(1).max(24),
  endWhen: z.strictObject({ at: z.record(MeterIdSchema, EndSideSchema) }).optional(),  // at: 1 or more keys
});
```

`Math.floor` on a negative sum rounds down (for example min -5, max 0 gives -3); the default is only a convenience and the brief states `Start` explicitly.

`app-config.ts` adds a third member to the union:

```ts
const MetersConfigSchema = z.strictObject({
  ...Base,
  mode: z.literal("meters"),
  meters: MetersSchema,
  effects: z.record(ActionIdSchema, EffectListSchema).optional(),   // keys must be declared actions; may omit actions
});
```

`ResultStrategySchema` gains two members: `{ strategy: "meter-summary" }` and `{ strategy: "lessons", limit: z.number().int().min(1).max(8).default(3) }`. `applyModeDefaults` returns `feedback.timing = "inline"` for meters. `ParsedConfig`, `effectLists`, `checkEffects`, `checkResults` and `collectFunctionRefs` (which reads `config.effects`) treat the optional `effects` as `{}`.

`card.ts` adds, with no default (an absent field stays absent, so the canonical bytes of every existing deck do not change):

```ts
meters: z.record(ActionIdSchema, z.record(MeterIdSchema, Whole)).optional(),
lessons: z.record(ActionIdSchema, z.string().min(1).max(300)).optional(),
```

`deck-config.ts` adds to `CardMapSchema`:

```ts
meters: z.record(ActionIdSchema, z.record(MeterIdSchema, z.union([FieldPathSchema, z.strictObject({ const: Whole })]))).optional(),
lessons: z.record(ActionIdSchema, ValueSourceSchema).optional(),
```

`session.ts` adds to `SessionStateSchema`: `meters: z.record(MeterIdSchema, z.number().int()).optional()` and `ended: z.strictObject({ meter: MeterIdSchema, side: z.enum(["min","max"]) }).optional()`; to `OutcomeSchema`: `meterDeltas: z.array(z.strictObject({ meter: MeterIdSchema, delta: z.number().int() })).optional()`.

### Issue codes added

| Where | Code | When |
|---|---|---|
| config | `duplicate-meter`, `bad-meter-range`, `start-out-of-range` | Requirement 1.4, 1.5 |
| config | `meters-traits-effect`, `meters-order-adaptive`, `effects-action-mismatch` (existing code reused) | 1.6, 1.8 |
| config | `end-unknown-meter`, `end-start-on-limit` | 4.2 |
| config | `strategy-mode-mismatch` (existing), `missing-lessons-map` | 5.2, 5.3 |
| config | `missing-meters-map`, `meters-map-incomplete`, `unknown-action` and `unknown-meter` (paths under `deck.map.meters`), `meters-map-wrong-mode` | 6.2 |
| deck vs config | `missing-meters`, `meters-incomplete`, `unknown-action`, `unknown-meter`, `meter-amount-out-of-range`, `meters-not-allowed`, `lessons-not-allowed` | 2.3, 2.4 |
| data drop | `bad-meter-value` (a `DropReason`) | 6.3 |

## Per-card amounts

A card in meters mode, as it sits in `deck.json` (unrelated fields left out):

```json
{ "id": "r01", "title": "A client wants delivery two weeks early",
  "meters": { "accept": { "budget": 15, "time": -25, "trust": -10 }, "deny": { "budget": -5, "time": 10, "trust": 10 } },
  "lessons": { "accept": "Rush fees helped the budget but a squeezed schedule wore the team down.",
               "deny": "Holding the date protected the team and gave up the rush fee." } }
```

Rules:

- Every available action names every declared meter. A zero is written as `0` (CSV: a `0` cell, or `{ const: 0 }` in the map when a column is constant). This is deliberate: an absent cell is a defect, not a zero.
- The action-level `effects` list is the place for `score`, `tally`, `review`, `flag` and `custom`. A meters app that wants a tally of a field (for a custom result) still can. The default meters app uses none (`effects` omitted).
- Typical amounts are 5 to 30 on a 0 to 100 bar. The schema only bounds sanity (`[-1000, 1000]`, deck check `|amount| <= max - min`); balance is the curator's job and the generator's playability check reports it (Requirement 10.7).

## Value model

State: `meters: Record<MeterId, number>`, whole numbers, initialised to each `start`.

For one answer on card `c` with action `a`, for each meter `m` in declaration order:

```text
amount  = c.meters[a][m.id]            // validated present by createEngine; treated as 0 only if absent (never throws)
next    = min(m.max, max(m.min, prev + amount))
applied = next - prev                  // whole number, may be smaller than amount at a limit, may be 0
```

`Outcome.explanation` is `null` in meters mode (the card's `explanation` is read only by the lessons fallback), so the default pause card face and the feedback line cannot show a lesson during play. `Outcome.meterDeltas` lists `{ meter, delta: applied }` for every `applied != 0`, in declaration order. `-0` becomes `0`.

The order inside the transition is: validate action, apply the action's `effects` list (existing `applyEffects`, with `traits` empty), run the meter step, run the end check, build the outcome, then go to `feedback` or `selectNext`. The two steps are independent, so an effect list cannot change a meter and a meter cannot change points.

New module `packages/core/src/meters.ts` (pure, total):

```ts
export type MeterStep = { meters: Record<string, number>; deltas: { meter: string; delta: number }[] };
export function applyMeterStep(config: MetersConfig, current: Readonly<Record<string, number>>, card: Card, actionId: string): MeterStep;
export function endedBy(config: MetersConfig, meters: Readonly<Record<string, number>>): { meter: string; side: "min" | "max" } | null;
export function replay(config: MetersConfig, cardById: ReadonlyMap<string, Card>, answers: readonly { cardId: string; actionId: string }[]):
  { meters: Record<string, number>; steps: { cardId: string; actionId: string; applied: number[]; ended: { meter: string; side: "min" | "max" } | null }[] };
```

`applied` is indexed by declaration order. `replay` applies `applyMeterStep` and `endedBy` per answer from the `start` values; it does not stop at an end (the caller checks that only the last step may end). `MetersConfig` is `Extract<AppConfig, { mode: "meters" }>`.

## End rules

`endedBy` walks `meters.items` in declaration order. For a meter listed in `endWhen.at`: side `min` matches `value === min`, side `max` matches `value === max`, side `both` matches either. The first match returns `{ meter, side }` where `side` is the limit actually reached (`min` or `max`). Because the value is clamped, "reached" means "equals the limit", so a choice that would overshoot also ends the run.

Transition in `engine.ts`, after the meter step:

```text
ended = endedBy(config, meters)                                   // null when endWhen is absent
state' = { ...answered, meters, ...(ended ? { ended } : {}) }
timing "pause":   phase = "feedback" (always shown, also for the ending answer)
other timing:     selectNext(state')
selectNext(state): if state.ended is set -> { phase: "complete", current: null }   // queue kept as is
                   else existing behaviour (empty queue -> complete)
advance (from feedback) calls selectNext, so it completes when `ended` is set.
```

Normal finish versus early end, as seen by the player and the result:

| | Normal finish | Early end |
|---|---|---|
| Trigger | queue empty, no listed side reached | a listed meter equals a listed side after an answer |
| `state.ended` | absent | `{ meter, side }` |
| `state.queue` | empty | the unanswered cards, untouched |
| `phase` | `complete` | `complete` (via `feedback` first when timing is `pause`) |
| `meter-summary.ending` | `null` | `{ meter, label, side }` |
| Lessons | all answers eligible | all answers eligible; the ending answer's line is pinned first |
| End screen heading | "You reached the last card." | "The run ended early. {label} reached its {limit}." |

`checkState` (restore) changes only for meters mode, see Persistence. `progress` is unchanged: `position = total` when complete.

## Lessons

Module `packages/core/src/lessons.ts`:

```ts
export type LessonLine = {
  cardId: string; title: string; actionId: string; actionLabel: string;
  meter: string | null; meterLabel: string | null; delta: number;   // driver meter and its applied delta; null and 0 when none
  text: string; source: "lesson" | "explanation"; pinned: boolean;
};
export function lessonLines(config: MetersConfig, deck: Deck, state: SessionState, limit: number): { lines: LessonLine[]; available: number };
```

Algorithm (all steps are total functions of config, deck and `state.answers`):

1. `steps = replay(...)`. If the replay disagrees with `state.meters` the state was already rejected at restore, so the function uses the replay and does not throw.
2. `movement[m] = sum over steps of |applied[m]|`. `rank` sorts meters by `movement` descending, then declaration index ascending. `rank[m]` is the position.
3. For each step `i` (answer order, 1-based): `driver = argmax_m |applied[m]|`; if several meters tie on the maximum, pick the one with the lowest `rank`. If the maximum is 0, `driver = null`. `delta = applied[driver]`.
4. `text = card.lessons?.[actionId] ?? card.explanation`; no text means the answer is skipped. `source` records which one was used.
5. `pinned = (state.ended !== undefined and i is the last step)`; a pinned line without text is skipped, and nothing else is pinned.
6. Sort by: pinned first; then drivers before `null`; then `rank[driver]` ascending; then `|delta|` descending; then `i` ascending. This is a total order (answer order is unique), so the result does not depend on the sort's stability.
7. `available` is the count of lines before the limit; return the first `limit` lines.

`results.ts` gains two cases in `section()`: `meter-summary` (reads `state.meters`, the replay for `movement`, `state.ended`) and `lessons` (calls `lessonLines`). `ResultSection` gains:

```ts
| { kind: "meter-summary"; answered: number; total: number;
    meters: { id: string; label: string; start: number; min: number; max: number; value: number; movement: number }[];
    ending: { meter: string; label: string; side: "min" | "max" } | null }
| { kind: "lessons"; lines: LessonLine[]; available: number }
```

Decision on "moved most": movement (sum of absolute applied deltas) rather than net change, so a bar that swung up and down is not hidden. The owner may prefer net change; it is one line in step 2 and the golden test (see Open questions).

## Result and deltas

During play (UI, `views/`):

- `deltas.ts`: add `meterDeltasOf(outcome)` returning `{ id, value }[]` straight from `outcome.meterDeltas` (the percent maths of `computeDeltas` is for traits and is not used), and `meterTone(endWhen, meterId, delta)` returning `"bad"` when the delta moves toward the listed side (a negative delta with side `min`, a positive delta with side `max`), `"good"` when it moves away from it, and `"muted"` for unlisted meters, for side `both` and for a zero delta. `formatDelta` and `DELTA_HOLD_MS` are reused unchanged.
- `stats.ts`: `StatSpec` gains `{ kind: "meter"; meter: string }`; `defaultStats` for meters returns one per declared meter; `buildStats` gets `meterValues` and builds a view with `value = String(value)`, `fill = (value - min) / (max - min)`, `loss`, `icon`, and the sentence from copy. `StatView.kind` gains `"meter"`; `preview` stays `null`; `decorateStats` applies deltas to `kind === "meter"` too.
- `feedback.ts`: a meters branch: `tone` and `icon` from the moved bars (up only: good; down only: bad; both: neutral), `text` joins `feedback.meters.up` and `feedback.meters.down` with the labels, falling back to `feedback.none`; `why` is `null` always (no lesson during play). `buildAnnouncement` reuses `announce.preference` and `announce.change.*` with the label passed as `trait`, and appends `announce.ended` when the outcome ended the run. No preview: `previewFor` returns `NO_PREVIEW` for meters.

End screen (`ResultSections.tsx`): `MeterSummary` renders the heading line (`results.meters.finished` or the ending line), then one row per bar: a horizontal bar with the start marked, value and range (visible text, plus a hidden sentence). `Lessons` renders an ordered list: card title, "you chose {action}", the driver bar with its signed delta, the text; the pinned line carries `results.lessons.stopper`. Empty: `results.lessons.empty`. The `custom` kind still renders only in a `results` slot. `resultsAnnounceVars` is unchanged.

## Persistence

| Item | Value |
|---|---|
| Key | `swiperkit:v1:<appId>:<deckId>` (unchanged) |
| Snapshot | `{ kind: "swiperkit-session", schemaVersion: "0.1.0", fingerprint, state }` (unchanged) |
| `state.format` | `1` (unchanged) |
| New state fields | `meters?`, `ended?` (meters mode only) |
| New outcome field | `lastOutcome.meterDeltas?` (meters mode only) |
| Completed list | `...:completed` entries hold `result`; the two new section kinds are plain JSON and pass `isSummary` |

Compatibility argument. The state schema is a strict object, so an unknown field is rejected; both new fields are optional, so a snapshot without them parses. The engine writes them only when `config.mode === "meters"`: `createSession` builds the state object with a conditional spread, `applyAction` adds `lastOutcome.meterDeltas` only in meters mode, and `serialize` writes the state as it is. An existing app therefore produces exactly the bytes it produced before. `deckFingerprint` hashes `stringifyDeck(deck)`; cards without `meters` and `lessons` serialise as before, so fingerprints of the three shipped decks do not change and their saved sessions still match `fingerprint`.

Restore for meters mode (`checkState`, in addition to the existing partition checks):

- `state.meters` must have exactly the declared meter ids and equal `replay(answers).meters`;
- no step before the last may have `ended`; `state.ended` must be present iff the last step has `ended` and must equal it;
- a `complete` state with `ended` may keep unanswered cards in `queue` and must have `current === null`; the card-partition check still holds (answers, current and queue cover each card once);
- `feedback` and `answering` states need `ended` absent except `feedback` after the ending answer;
- for any other mode, a state with `meters` or `ended` is rejected.

Proof that old sessions load (all in Requirement 12.10 and 13.4):

1. Fixtures `packages/core/test/fixtures/legacy-*.json` are recorded with a script from the engine at the commit before T3 (`2f34f87`): one classification and one preference snapshot, each in answering, feedback and complete states. A test restores each and checks `serialize(restore(x)) === x`.
2. `git diff --stat <base> -- foodsense-app traveltaste-app recycle-app` is empty after the last group, so no deck or config of a shipped app changed, and `deck:check` passes (so fingerprints are unchanged).
3. No existing test is edited except enumerations (Requirement 11.1).

## Generator and brief format

Skill `swiperkit-app-generator`: `contract-version: 2`; the header and `Skill contract:` line say 2; `e2e/generator/verify-run.mjs` `SKILL_CONTRACT = 2`. Runs recorded at contract 1 stay valid history; the verifier is run against a run with the skill version that made it (the recorded runs are not re-verified against contract 2).

Brief additions (`references/brief.md`), for `meters` mode:

```md
## Decision
One swipe decides whether to accept or deny a request. Mode: `meters`.

| Action id | Label | Direction | Key |
|---|---|---|---|
| `accept` | Accept | right | ArrowRight |
| `deny` | Deny | left | ArrowLeft |

## Meters
| Id | Label | Start | Min | Max | Ends the run at |
|---|---|---|---|---|---|
| `budget` | Budget | 50 | 0 | 100 | min |
| `trust` | Trust | 50 | 0 | 100 | min |
| `time` | Time | 50 | 0 | 100 | min |

Columns: amounts `<action>_<meter>` (for example `accept_budget`), lessons `lesson_<action>`, fallback explanation `note`.
```

`Meters` is required when the Decision names `meters`; `Columns` is optional and defaults as written. Everything else (Audience, Dataset with licence, Tone, Constraints) is unchanged. The CSV column mapping the generator writes into `deck.config.ts`:

| CSV column | `deck.config.ts` |
|---|---|
| `id` (or the brief's id column) | `map.id`, `map.source.idField` |
| title column | `map.title` |
| `accept_budget` ... `deny_time` | `map.meters.accept.budget` = `"accept_budget"` and so on, one entry per action and meter |
| `lesson_accept`, `lesson_deny` | `map.lessons.accept`, `map.lessons.deny` |
| `note` | `map.explanation` |

SKILL.md changes: step 1 (read `Meters`; Dataset check), step 3 (mode: `meters` when the Decision says the player balances bars and the sample has numeric columns for every pair; actions: default direction and key table unchanged), step 5 (a "Meters" bullet beside Classification and Preference: items from the table, `endWhen` from `Ends the run at`, `result: [meter-summary, lessons]`, `order` shuffle, `feedback` default, `effects` omitted, `map.meters` from the column map), step 6 (health: no `bad-meter-value` drops beyond 20 percent of the sample, playability check below), step 7 copy keys, step 8 e2e (a meters spec plays until results), checklist lines. Stop rules 3 and 9 are restated for meters: amounts and lessons come from the sample, never computed in `prepare.mjs`.

Stops:

| State | Condition | What the log names |
|---|---|---|
| `needs-input` | `Meters` section missing or a row invalid (id pattern, `min >= max`, start outside range) | the row |
| `needs-input` | more than 6 bars asked | the count and "6 is the most the default layout shows" |
| `needs-input` | a column for an action-by-meter pair is missing, non-numeric in more than 5 percent of records, or holds a non-whole number | the column names and the shares |
| `needs-input` | fewer than 80 percent of records have a lesson line (own or `note`) for every action | the shares |
| `needs-input` | `Ends the run at` names a side the start already sits on | the meter |
| `needs-input` | playability check: a scripted run ends before card 4 after the iteration budget | the three card indexes |
| `core-gap` | an amount computed from other fields or from earlier choices; a loss rule over several bars together; a bar derived from other bars; a lesson that depends on a combination of choices | the generic capability, ADR 0002 stage (`effects` or `result`), the smallest field that would give it |

Playability check (new step 6.3), run with the real engine through `pnpm exec tsx -e`: create the engine from the built deck and config, play three scripted runs (always the first action, always the second, alternating), print the card index where each run ended or `finished`. Not a unit test of the app; a logged fact and a stop condition.

Generator tests: QA adds `m01` (success: `briefs/<meters-brief>/`, CSV of 40 or more rows, expected `generated`, mode `meters`) and `m02` (stop: the same brief with the `deny_time` column removed from the sample, expected `needs-input`, the log names `deny_time`). The brief and CSV are the Curator's. The CSV is original work released under CC0 1.0 and the brief's Dataset section says so (licence, link, date); the generator's licence rule is met by that statement.

## UI

Layout. The stat row is the existing `sk-stats` list. For meters each `li` shows the vertical gauge (default icon), the value and the label, as for traits. At 320 px with up to 6 bars the columns share the row evenly; a label that does not fit is cut with an ellipsis on one line, the full label stays in the screen-reader sentence and a `title`. With 7 to 24 bars the list sets `overflow-x: auto`, `scroll-snap-type: x proximity`, a minimum column width, and each focusable `li` scrolls into view on focus; the height of the row never changes, so the card stays on screen. The loss side is a tick on the gauge end (`sk-gauge-tick--min` or `--max`, both ticks for `both`); the tick is a shape and is also in the sentence.

Accessibility. Each stat's sentence reads "Budget: 62 of 100. The run ends if it reaches 0." The delta and the pulse are `aria-hidden`; the live region carries the information ("Take the deal: Trust up 20. Time down 15."). `announce.ended` is appended on an early end. Reduced motion: no fill transition, no pulse, delta removed after `DELTA_HOLD_MS` without fade (existing `StatRow` behaviour). Keyboard and buttons unchanged. Focus on the results heading unchanged.

Tokens (Designer): reuse the gauge, delta and state tokens; add at most `--sk-gauge-tick` (a UI contrast pair against the gauge track, 3:1) to `required-pairs.json` for both variants. No new palette.

### Copy keys added (defaults, all overridable in `config.copy` and under `variants.haunted.`)

| Key | Default | Placeholders |
|---|---|---|
| `stat.meter.sentence` | `{label}: {value} of {max}.` | label, value, min, max |
| `stat.meter.risk.min` | `The run ends if it reaches {min}.` | min |
| `stat.meter.risk.max` | `The run ends if it reaches {max}.` | max |
| `stat.meter.risk.both` | `The run ends if it reaches {min} or {max}.` | min, max |
| `feedback.meters.up` | `{traits} rose.` | traits |
| `feedback.meters.down` | `{traits} fell.` | traits |
| `meters.limit.min` / `meters.limit.max` | `lowest point` / `highest point` | |
| `announce.ended` | `The run is over. {label} reached its {limit}.` | label, limit |
| `results.meters.title` | `Where you ended up` | |
| `results.meters.finished` | `You reached the last card.` | |
| `results.meters.ended` | `The run ended early. {label} reached its {limit}.` | label, limit |
| `results.meters.end.<id>.<min or max>` | (none; looked up first when present) | label, limit |
| `results.meters.row` | `{label}: {value}, started at {start}, range {min} to {max}.` | label, value, start, min, max |
| `results.lessons.title` | `Lessons learned` | |
| `results.lessons.item` | `{card}: you chose {action}.` | card, action |
| `results.lessons.moved` | `{label} {delta}` | label, delta |
| `results.lessons.stopper` | `This choice ended the run.` | |
| `results.lessons.empty` | `No lessons were written for your choices.` | |

Existing keys reused: `list.and`, `feedback.none`, `announce.preference`, `announce.change.up`, `announce.change.down`, `announce.change.none`, `announce.last`, `results.title`, `results.restart`, `results.exit`, `stats.label`.

The `contract-stub.ts` re-exports gain `MeterDef`, `MetersConfig` and `LessonLine`.

## Testing

| Layer | What | Owner |
|---|---|---|
| Schema unit (`packages/schema`) | one passing and one failing case for every code in "Issue codes added"; defaults (`min`, `max`, `start`, `limit`, `feedback`); a card without `meters` serialises to the same bytes as before; strict objects reject `traits` and `expected` in meters mode; 1, 24 and 25 bars; `testing.ts` gains `arbMetersConfig` and `arbMetersDeck` | Engine |
| Core unit (`packages/core`) | `applyMeterStep` (clamp low, clamp high, zero, `-0`); `endedBy` (each side, `both`, first in declaration order, none listed); engine early end with timing `pause` and `inline`; early end on the first and on the last card; ending answer pinned; `lessonLines` ties (driver ties, equal delta, no driver, missing text, fallback to explanation, limit); restore rejects a wrong `meters`, an answer after an end, `ended` without cause; legacy fixtures | Engine |
| Core properties | invariants 1 to 7 for meters; M1, M2, M3 (Requirement 12.8) | Engine |
| Data (`packages/data`) | `map.meters` from a CSV with numeric strings and blanks; `bad-meter-value` drop names the path; lessons map with a template; deterministic build (invariant 9) | Engine |
| Golden | the worked example below, exact expected values | Engine |
| UI unit | `defaultStats`, `buildStats`, `meterTone`, `buildFeedback` (meters), `ResultSections` (both sections, empty lessons, early and normal heading), copy defaults has every new key, no emoji | UI |
| e2e (`e2e/`, proof app) | keyboard play until the results screen; bars show deltas; lessons present; focus; viewports 390x844 and 320x568 fit; reduced motion; stat strip scroll with a 7-bar fixture config | QA |
| Generator | `verify-run.mjs` tests updated for contract 2; m01 and m02 recorded | QA |
| Static | `pnpm check` (boundaries, tokens, typecheck, tests, generator tools, `deck:check`) | all |

## Worked example

Domain-neutral numbers in `packages/` fixtures use ids `alpha`, `beta`, `gamma`; the example below uses the names of the proof app so the owner can read it. The numbers are the same.

`swiper.config.ts`:

```ts
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: { id: "launch-week", name: "Launch Week", instruction: "Accept or deny each request. Keep every bar above zero." },
  deck,
  mode: "meters",
  actions: [
    { id: "accept", label: "Accept", direction: "right", key: "ArrowRight" },
    { id: "deny", label: "Deny", direction: "left", key: "ArrowLeft" },
  ],
  meters: {
    items: [
      { id: "budget", label: "Budget", start: 50, min: 0, max: 100 },
      { id: "trust", label: "Trust", start: 50, min: 0, max: 100 },
      { id: "time", label: "Time", start: 50, min: 0, max: 100 },
    ],
    endWhen: { at: { budget: "min", trust: "min", time: "min" } },
  },
  order: { strategy: "shuffle" },
  result: [{ strategy: "meter-summary" }, { strategy: "lessons", limit: 3 }],
  theme: { id: "launch-week", variants: [{ id: "haunted", label: "Haunted" }] },
});
```

`deck.config.ts` (the 8 cards are an illustration; a real deck has 20 to 30):

```ts
export default defineDeckConfig({
  id: "launch-week-deck",
  input: { path: "data/raw/requests.csv", format: "csv" },
  map: {
    id: "id",
    title: "request",
    explanation: "note",
    meters: {
      accept: { budget: "accept_budget", trust: "accept_trust", time: "accept_time" },
      deny: { budget: "deny_budget", trust: "deny_trust", time: "deny_time" },
    },
    lessons: { accept: "lesson_accept", deny: "lesson_deny" },
    source: { dataset: "launch-week-requests", idField: "id" },
  },
  select: { size: 8, seed: 2026 },
});
```

`data/raw/requests.csv` (eight cards; `r08` has no `lesson_deny`, so its deny line falls back to `note`):

```csv
id,request,accept_budget,accept_trust,accept_time,deny_budget,deny_trust,deny_time,lesson_accept,lesson_deny,note
r01,A client wants delivery two weeks early,15,-10,-25,-5,10,10,Rush fees helped the budget but a squeezed schedule wore the team down.,Holding the date protected the team and gave up the rush fee.,A rushed date is paid for twice.
r02,The team asks to stop working weekends,-5,20,-15,5,-20,10,Rest rebuilt trust but the plan lost two working days.,Weekend work bought time and spent the team's goodwill.,Goodwill is a budget too.
r03,A tool promises to save time,-20,0,20,0,-5,-10,The tool paid back in schedule at the price of budget.,Skipping the tool saved money and the old way kept eating hours.,Tools trade money for hours.
r04,A supplier is late and offers a discount,10,-5,-20,-15,5,5,A discount helped the budget but waiting for parts burned schedule.,Switching suppliers cost money and showed the team you would act.,A discount is not free if you wait for it.
r05,Executives want an extra demo,0,10,-25,0,-15,15,A good demo built confidence upstairs and used up team days.,Saying no protected the plan and cost goodwill with sponsors.,Every demo costs build days.
r06,Hire a contractor for two months,-30,10,20,10,-15,-10,A contractor bought time and trust with extra hands and drained the budget.,Using the current team saved money and wore everyone out.,Help costs money and saves hours.
r07,A known bug is minor. Ship anyway?,5,-20,25,-5,10,-25,Shipping on time saved days and risked credibility if the bug bites.,Fixing it first earned respect and cost two days of schedule.,Shipping known bugs borrows trust.
r08,The team asks for a small celebration,-10,20,-5,10,-15,5,A small celebration lifted morale for a small price.,,Morale is cheap to keep and expensive to rebuild.
```

Check against the schema: every action names every meter; all amounts are whole numbers with `|amount| <= 100`; `start` 50 is inside `[0, 100]` and not on a listed side; `meters.items` ids are unique; `endWhen` names declared meters; `lessons` strategy has `map.lessons`; mode strategies match; `order` is not `adaptive`; `effects` is omitted. The built card for `r01` is the JSON shown under "Per-card amounts". The last card has `lessons: { accept: "..." }` only.

Run A, scripted: accept on every card, sequential order. Applied deltas as (budget, trust, time), bars after:

| Card | Applied | Bars after |
|---|---|---|
| r01 | +15, -10, -25 | 65, 40, 25 |
| r02 | -5, +20, -15 | 60, 60, 10 |
| r03 | -20, 0, +20 | 40, 60, 30 |
| r04 | +10, -5, -20 | 50, 55, 10 |
| r05 | 0, +10, -10 (requested -25, clamped at 0) | 50, 65, 0 |

Time equals its `min`, which is listed, so the run ends at r05: `ended = { meter: "time", side: "min" }`, three cards stay in the queue. `meter-summary`: budget 50 (movement 50), trust 65 (45), time 0 (90); `ending` is Time at its lowest point. Rank: time, budget, trust. Lessons with `limit 3`, in order:

1. r05, accept, driver Time, -10, pinned: "A good demo built confidence upstairs and used up team days."
2. r01, accept, driver Time, -25: "Rush fees helped the budget but a squeezed schedule wore the team down."
3. r03, accept, driver Time, +20: "The tool paid back in schedule at the price of budget."

r04 has the same absolute delta as r03 (20) and comes later, so it is cut by the limit; `available` is 5.

Run B, scripted: deny, accept, deny, accept, deny, accept, deny, accept (sequential order). Final bars: budget 5, trust 95, time 20. The run finishes (no bar reached 0); `ending` is `null`. Movement: budget 65, trust 95, time 120; rank: time, trust, budget. Drivers: r01 deny ties trust 10 and time 10 and picks time (better rank); r05 deny ties trust 15 and time 15 and picks time; r06 accept is budget (30). Lessons with `limit 3`:

1. r07, deny, driver Time, -25: "Fixing it first earned respect and cost two days of schedule."
2. r04, accept, driver Time, -20: "A discount helped the budget but waiting for parts burned schedule."
3. r05, deny, driver Time, +15: "Saying no protected the plan and cost goodwill with sponsors."

These two runs, with the exact bars, endings and lines above, are the golden test (Requirement 12.9). A third golden case plays r08 with deny: the line is the `note` text (fallback), `source: "explanation"`.

Bounds check of the example: always-deny finishes (budget 50, trust 5, time 50 after the eight cards, no bar at 0) and always-accept ends at the fifth card, so no single-action run is lost before card 4; the playability check would log `accept: ended at 5`, `deny: finished`, `alternate: finished`.

## Resolved decisions

| # | Decision | Reason |
|---|---|---|
| R1 | Meters are a mode, not a flag on preference | Preference scores are evidence averages anchored at 50 percent (D1). |
| R2 | Amounts are whole numbers | A CSV carries them without rounding rules; the player reads "+12" without decimals. |
| R3 | A missing amount drops the card, never a silent zero | A broken CSV must show in `deck.report.json` and stop the generator. |
| R4 | No lesson shown during play, no effect preview | The end screen has a payoff; the decision stays a dilemma. |
| R5 | `SCHEMA_VERSION`, key and `format` do not change | Saved sessions of shipped apps must load; the change is additive. |
| R6 | Lessons are authored data, never generated | Product rule: no model call in the swipe loop; generator stop rule 3. |
| R7 | Two result strategies, not one | The summary of the bars is needed even when an app wants no lessons. |
| R8 | Owner approval at G2 on 2026-11-15, all four defaults of the open questions below accepted: lessons ordered by movement (total movement per bar); no preview of which bars a swipe touches; generator and default layout limited to 6 bars while the schema allows 24; the proof app's own CC0 CSV counts as the dataset for the generator's licence rule | Owner decision. Product name stays SwiperKit |

## Risks and open questions for the owner

Risks:

1. Size. The change touches schema, data, core, UI and the skill. The cut line of the plan (T3 green by Tue 24 Nov) protects the deadline. If time runs short, drop in this order: the 7 to 24 bar strip (cap the UI at 6 by schema until after submission), `pause` timing in meters, the per-bar ending copy override, the third golden case. Nothing else in this spec is optional.
2. A second hand-written CSV is the weak point of the generator claim. The proof app's CSV is original work; the brief must say so, and the demo must show a brief plus a CSV in, an app out.
3. Balance. Amounts that end the run too soon make the game feel unfair. The playability check reports it and the Curator tunes the CSV; the engine never auto-balances.

Open questions (answered by the owner on 2026-11-15: all four defaults accepted, see R8):

1. Order lessons by movement (default) or by net change from the start value? Recommendation: movement. A bar that swung up and down taught more than a bar that never moved; net change would hide it.
2. Show a preview of which bars a swipe will touch (marks without numbers)? Recommendation: no in this release. The existing preview code reads trait weights; meters would need its own marks and design review. Revisit after submission.
3. Cap the generator and default UI at 6 bars while the schema allows 24? Recommendation: yes; 24 bars stay valid for an app with its own stat slot, and the scroll strip keeps 7 to 24 usable.
4. Does a CSV written by the Curator count as a dataset under the generator's licence rule? Recommendation: yes, with the brief stating "original work, CC0 1.0, retrieved on the authoring date"; no Devpost rule is touched because the content is ours.

## Amendments during implementation

| Date | Change | Reason |
|---|---|---|
| 2026-11-15 | The per-bar metric "travel" is named `movement` in the glossary, the `meter-summary` section and the lessons algorithm. | `travel` is on the domain-word list of `scripts/check-boundaries.mjs`, so a field of that name cannot exist in `packages/`. The rule is unchanged: the sum of the absolute applied changes. |
| 2026-11-15 | `config.effects` of a meters config defaults to `{}` instead of being optional, and `traits` is declared as an always-absent key on the meters member. | A parsed meters config then always has an `effects` record and `config.traits` types as absent, so every reader of `AppConfig` in `core`, `data` and `ui` still compiles with no edit. Authored configs are unchanged: `effects` may still be omitted and a `traits` block is still rejected. |
| 2026-11-15 | The schema type `MetersConfig` is the `meters` block (`items`, `endWhen`); the whole meters-mode config type is `MetersModeConfig`. | The design used `MetersConfig` for both. The contract list (item 1) and task 2.1 name `MetersConfig` as the block. |
| 2026-11-15 | Group 1 leaves out everything of group 3: the `lessons` result strategy, `card.lessons`, `map.lessons` and their codes (`missing-lessons-map`, `lessons-not-allowed`, `lessons` `unknown-action`). | Tasks 3.1 and 3.2 own them. `arbMetersConfig` and `arbMetersDeck` have no lessons for the same reason. The golden test of group 1 covers bars and endings; the lesson lines are asserted in task 3.4. |
| 2026-11-15 | The `swiper-ui` design "Copy keys" table lists the meters and lessons keys. The lessons driver is shown as `results.lessons.moved` with a signed delta (`+20`, `-25`), no colour tone. | Req 8.5. A tone would need the ending side per bar; the sign and the bar name already carry the meaning, and the line is read as text. |
