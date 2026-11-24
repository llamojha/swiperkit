// Records legacy-session.json with the engine as it is checked out. Run it only on an engine that
// has not been changed for meters: `pnpm tsx packages/core/test/record-legacy.ts`.
// The commit id goes in the fixture header (`recordedAtCommit`).
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LEGACY_PLAY, legacyEngines } from "./legacy-setup.js";
import type { LegacyFixture } from "./legacy-setup.js";

const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const snapshots: Record<string, string> = {};

for (const [mode, engine] of Object.entries(legacyEngines())) {
  let state = engine.createSession({ seed: 7 });
  snapshots[`${mode}-answering`] = engine.serialize(state);
  let step = 0;
  while (state.phase !== "complete") {
    const t = engine.applyAction(state, LEGACY_PLAY[step++ % LEGACY_PLAY.length] ?? "yes");
    if (!t.ok) throw new Error(t.error.message);
    state = t.value.state;
    if (state.phase === "feedback") {
      snapshots[`${mode}-feedback`] ??= engine.serialize(state);
      const adv = engine.advance(state);
      if (!adv.ok) throw new Error(adv.error.message);
      state = adv.value.state;
    }
  }
  snapshots[`${mode}-complete`] = engine.serialize(state);
}

const fixture: LegacyFixture = {
  recordedAtCommit: commit,
  recordedBy: "packages/core/test/record-legacy.ts, engine unchanged since the commit before meters mode",
  snapshots,
};
const out = fileURLToPath(new URL("./fixtures/legacy-session.json", import.meta.url));
writeFileSync(out, `${JSON.stringify(fixture, null, 2)}\n`);
console.log(`wrote ${out} at ${commit}: ${Object.keys(snapshots).join(", ")}`);
