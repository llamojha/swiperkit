import type { AppConfig, Card, Outcome } from "../contract-stub";
import { joinList, type CopyFn } from "../copy/copy";
import type { TraitDelta } from "./deltas";

export type FeedbackView = {
  tone: "good" | "bad" | "neutral";
  icon: "check" | "cross" | "up" | "down" | "none";
  /** `cardSubject(card)`, else `card.title` (Req 14.8). */
  subject: string;
  /** "Correct" / "Not quite", no full stop: CSS adds it (classification only). */
  title: string | null;
  text: string;
  /** `outcome.explanation`. */
  why: string | null;
  /** Changes per answer. */
  key: number;
};

/** Req 14.8: the prop, or the title when the prop is absent or returns an empty string. */
export function subjectOf(card: Card, cardSubject?: ((card: Card) => string) | undefined): string {
  const s = cardSubject?.(card);
  return s !== undefined && s !== "" ? s : card.title;
}

function labelOf(config: AppConfig, id: string): string {
  return config.traits?.items.find((t) => t.id === id)?.label ?? id;
}

function actionLabel(config: AppConfig, id: string | null): string {
  if (id === null) return "";
  return config.actions.find((a) => a.id === id)?.label ?? "";
}

export type FeedbackInput = {
  config: AppConfig;
  outcome: Outcome;
  copy: CopyFn;
  subject: string;
  key: number;
};

/** The one feedback line (Req 14.2). Null for `end` and `none` timing (Req 14.6). */
export function buildFeedback(input: FeedbackInput): FeedbackView | null {
  const { config, outcome, copy, subject, key } = input;
  if (config.feedback.timing === "end" || config.feedback.timing === "none") return null;
  const why = outcome.explanation !== null && outcome.explanation !== "" ? outcome.explanation : null;

  if (config.mode === "classification") {
    const correct = outcome.correct === true;
    return {
      tone: correct ? "good" : "bad",
      icon: correct ? "check" : "cross",
      subject,
      title: copy(correct ? "feedback.correct" : "feedback.wrong"),
      text: copy("feedback.answer", { answer: actionLabel(config, outcome.expected) }),
      why,
      key,
    };
  }

  const and = copy("list.and");
  const up = outcome.traitDeltas.filter((d) => d.delta > 0).map((d) => labelOf(config, d.trait));
  const down = outcome.traitDeltas.filter((d) => d.delta < 0).map((d) => labelOf(config, d.trait));
  const parts: string[] = [];
  if (up.length > 0) parts.push(copy("feedback.up", { traits: joinList(up, and) }));
  if (down.length > 0) parts.push(copy("feedback.down", { traits: joinList(down, and) }));
  if (parts.length === 0) parts.push(copy("feedback.none"));

  const both = up.length > 0 && down.length > 0;
  const onlyUp = up.length > 0 && !both;
  const onlyDown = down.length > 0 && !both;
  return {
    tone: onlyUp ? "good" : onlyDown ? "bad" : "neutral",
    icon: up.length > 0 ? "up" : down.length > 0 ? "down" : "none",
    subject,
    title: null,
    text: parts.join(" "),
    why,
    key,
  };
}

/**
 * The answer part of the live announcement (Req 15.2). Empty for `end` and `none` timing, where
 * only the next-card or last-card copy is announced (Req 15.6).
 */
export function buildAnnouncement(input: FeedbackInput & { deltas: readonly TraitDelta[] }): string {
  const { config, outcome, copy, subject, deltas } = input;
  if (config.feedback.timing === "end" || config.feedback.timing === "none") return "";

  if (config.mode === "classification") {
    const correct = outcome.correct === true;
    const answer = actionLabel(config, outcome.expected);
    const base = correct
      ? copy("announce.correct", { card: subject, answer, points: outcome.points, streak: outcome.streak })
      : copy("announce.wrong", { card: subject, answer, points: outcome.points });
    const hasWhy = outcome.explanation !== null && outcome.explanation !== "";
    return hasWhy ? `${base} ${copy("announce.why")}` : base;
  }

  const changes = deltas.map((d) => {
    const trait = labelOf(config, d.trait);
    if (d.value > 0) return copy("announce.change.up", { trait, delta: d.value });
    if (d.value < 0) return copy("announce.change.down", { trait, delta: Math.abs(d.value) });
    return copy("announce.change.none", { trait });
  });
  // `announce.preference` ends with a period after {changes}, so the fallback drops its own.
  const joined =
    changes.length > 0 ? joinList(changes, copy("list.and")) : copy("feedback.none").replace(/\.$/, "");
  return copy("announce.preference", {
    card: subject,
    action: actionLabel(config, outcome.actionId),
    changes: joined,
  });
}

/** "Next: {title}." or the last-card copy (Req 15.3). */
export function nextCardAnnouncement(copy: CopyFn, next: Pick<Card, "title"> | null): string {
  return next === null ? copy("announce.last") : copy("announce.next", { card: next.title });
}

/** Joins non-empty announcement parts with a space. */
export function composeAnnouncement(...parts: readonly string[]): string {
  return parts.filter((p) => p !== "").join(" ");
}
