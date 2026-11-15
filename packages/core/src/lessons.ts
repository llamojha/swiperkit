import type { AppConfig, Card, Deck, SessionState } from "@swiperkit/schema";
import { replay } from "./meters.js";
import { readOwn } from "./own.js";

/** One authored line about one answer, with the bar that moved most for that answer (its driver). */
export type LessonLine = {
  cardId: string;
  title: string;
  actionId: string;
  actionLabel: string;
  /** Driver bar and its applied delta; `null` and `0` when every applied delta of the answer is zero. */
  meter: string | null;
  meterLabel: string | null;
  delta: number;
  text: string;
  source: "lesson" | "explanation";
  /** True only for the line of the answer that ended the run early. */
  pinned: boolean;
};

type Ranked = LessonLine & { rank: number; index: number };

/**
 * The lesson lines of a finished run (Req 5.5 to 5.9). Total: a config that is not meters mode or an
 * answer whose card is gone yields no line, never an error. Order: the pinned line, then driver rank
 * (bars by total movement, ties by declaration order), then absolute delta, then answer order.
 */
export function lessonLines(
  config: AppConfig,
  deck: Deck,
  state: SessionState,
  limit: number,
): { lines: LessonLine[]; available: number } {
  if (config.mode !== "meters") return { lines: [], available: 0 };
  const cards = new Map<string, Card>(deck.cards.map((c) => [c.id, c]));
  const { steps } = replay(config, cards, state.answers);
  const items = config.meters.items;

  const movement = items.map((_, m) => steps.reduce((sum, s) => sum + Math.abs(s.applied[m] ?? 0), 0));
  const order = items.map((_, m) => m).sort((a, b) => (movement[b] ?? 0) - (movement[a] ?? 0) || a - b);
  const rankOf = new Map(order.map((m, r) => [m, r]));

  const ranked: Ranked[] = [];
  steps.forEach((step, index) => {
    const card = cards.get(step.cardId);
    const text = card === undefined ? undefined : (readOwn(card.lessons ?? {}, step.actionId) ?? card.explanation);
    if (card === undefined || text === undefined) return;
    let driver = -1;
    let best = 0;
    step.applied.forEach((applied, m) => {
      const size = Math.abs(applied);
      if (size > best || (size === best && size > 0 && (rankOf.get(m) ?? 0) < (rankOf.get(driver) ?? 0))) {
        driver = m;
        best = size;
      }
    });
    const meter = items[driver];
    ranked.push({
      cardId: card.id,
      title: card.title,
      actionId: step.actionId,
      actionLabel: config.actions.find((a) => a.id === step.actionId)?.label ?? step.actionId,
      meter: meter?.id ?? null,
      meterLabel: meter?.label ?? null,
      delta: meter === undefined ? 0 : (step.applied[driver] ?? 0),
      text,
      source: readOwn(card.lessons ?? {}, step.actionId) === undefined ? "explanation" : "lesson",
      pinned: state.ended !== undefined && index === steps.length - 1,
      rank: meter === undefined ? Infinity : (rankOf.get(driver) ?? Infinity),
      index,
    });
  });

  ranked.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      (a.rank === b.rank ? 0 : a.rank < b.rank ? -1 : 1) ||
      Math.abs(b.delta) - Math.abs(a.delta) ||
      a.index - b.index,
  );
  const lines = ranked.slice(0, Math.max(0, limit)).map(({ rank: _r, index: _i, ...line }) => line);
  return { lines, available: ranked.length };
}
