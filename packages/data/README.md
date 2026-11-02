# @swiperkit/data

Node-only deck build: reads a raw dataset (JSON, NDJSON as `jsonl`, CSV), maps it to cards and
writes `deck.json` plus `deck.report.json`. Behaviour is defined by `.kiro/specs/swiper-data/`.
Output is deterministic: the same config, input and seed give the same bytes.

## App scripts (`deck:build` / `deck:check`)

Each app lists `@swiperkit/data` as a devDependency (`workspace:*`) and defines:

```json
{
  "scripts": {
    "deck:build": "tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build",
    "deck:check": "tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build --check"
  },
  "devDependencies": { "@swiperkit/data": "workspace:*" }
}
```

`tsx` is a root devDependency: pnpm puts the workspace root's `node_modules/.bin` on the `PATH` of
package scripts, so the app needs no `tsx` of its own. Run `pnpm --filter <app> deck:build` from
anywhere in the repo, or `pnpm deck:build` inside the app folder. `deck:check` builds in memory
and fails if the committed files differ, so CI can run it where the raw data is committed.

The app folder holds a `swiper.config.ts` (default export, or a `config` export) that may import
a `deck.config.ts` and `@swiperkit/schema`. `deck.json` and `deck.report.json` are written next to
it and committed; Vercel never runs the build.

## Usage

```text
swiperkit-deck build [--cwd <dir>] [--config <file>] [--out <file>] [--report <file>] [--check] [--quiet]
swiperkit-deck --help
```

| Option | Default | Notes |
|---|---|---|
| `--cwd` | current directory | the app folder; input paths resolve against it |
| `--config` | first of `swiper.config.ts`, `.mts`, `.mjs`, `.js` | must be inside `--cwd` |
| `--out` | `deck.json` | inside `--cwd` |
| `--report` | `deck.report.json` | inside `--cwd` |
| `--check` | off | build in memory, write nothing, compare bytes |
| `--quiet` | off | hides the summary and warnings, never errors |

| Exit | Meaning |
|---|---|
| `0` | built, or `--check` matched (warnings may be printed) |
| `1` | build error (invalid config or template, reader error, invalid deck, config not found or not loadable, write failed) |
| `2` | usage error (unknown option or command, missing value, path outside `--cwd`) |
| `3` | `--check`: `deck.json` or `deck.report.json` is missing or different |

Errors go to stderr as `error <code>[ at <path>]: <message>`, warnings to stdout as
`warning <code>: <message>`. Both files are written to temporary files first and renamed only when
both exist, so a failed build leaves the committed files as they were.

## API

`buildDeck({ config, appDir })` reads the inputs and returns `{ ok, value | errors }`, writing
nothing. `buildFromRecords` is the pure, in-memory variant; `runCli(argv, io)` is the CLI without
the process wiring. No exported function throws.
