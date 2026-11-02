import type { SessionResult } from "../contract-stub";
import type { CopyVars } from "../copy/copy";

/**
 * Variables for the `results.announce` copy key, derived from the finished session.
 * Always: `answered`, `total`. With a `score-summary` section: `correct`, `points`.
 * With a `trait-profile` section: `archetype` (the archetype name). A variable whose section is
 * absent is left out, so its placeholder renders as empty text (see `formatCopy`).
 */
export function resultsAnnounceVars(result: SessionResult): CopyVars {
  const vars: Record<string, string | number> = { answered: result.answered, total: result.total };
  for (const section of result.sections) {
    if (section.kind === "score-summary" && !("correct" in vars)) {
      vars.correct = section.correct;
      vars.points = section.points;
    } else if (section.kind === "trait-profile" && !("archetype" in vars)) {
      vars.archetype = section.archetype.name;
    }
  }
  return vars;
}
