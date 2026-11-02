import type { ResultSection } from "@swiperkit/core";
import type { ResultsSlotProps } from "@swiperkit/ui";
import { FOOD_ART } from "../art";

type Of<K extends ResultSection["kind"]> = Extract<ResultSection, { kind: K }>;

/** Headline bands by accuracy (requirements 10.2). Presentation only: the accuracy itself comes from the engine. */
const HIGH = 0.85;
const MID = 0.6;

/**
 * The results screen. Every number comes from the engine's `SessionResult`; this file picks a headline,
 * looks up each review card's picture, name and reason, and lays the page out.
 * swiper-ui renders the "Results" heading above this slot and moves focus to it; `slots.css` hides it
 * visually and the "Your score" eyebrow below is the visible label.
 */
export default function Results({ result, config, deck, copy }: ResultsSlotProps) {
  const summary = result.sections.find((s): s is Of<"score-summary"> => s.kind === "score-summary");
  const breakdown = result.sections.find((s): s is Of<"category-breakdown"> => s.kind === "category-breakdown");
  if (summary === undefined) return null;

  const headline =
    summary.accuracy >= HIGH ? "results.score.high" : summary.accuracy >= MID ? "results.score.mid" : "results.score.low";

  const review = (breakdown?.reviewCards ?? []).flatMap((id) => {
    const card = deck.cards.find((c) => c.id === id);
    if (card === undefined) return [];
    const answer = config.actions.find((a) => a.id === card.expected)?.label ?? "";
    const key = card.meta["art"];
    return [{ card, answer, Art: typeof key === "string" ? FOOD_ART[key] : undefined }];
  });

  return (
    <div className="fs-result">
      <p className="fs-eyebrow">{copy("results.score.title")}</p>
      <p className="fs-score">
        {summary.correct}
        <span> / {summary.total}</span>
      </p>
      <p className="fs-msg">{copy(headline)}</p>
      <p className="fs-line">
        {copy("results.score.caption")} {copy("results.score.streak", { bestStreak: summary.bestStreak })}
      </p>

      <h3 className="fs-review-h">{copy("results.review.title")}</h3>
      {review.length === 0 ? (
        <p className="fs-line">{copy("results.review.empty")}</p>
      ) : (
        <ul className="fs-review">
          {review.map(({ card, answer, Art }) => (
            <li key={card.id}>
              {Art ? <Art /> : null}
              <strong>{copy("results.review.item", { card: card.title, answer })}</strong>
              {card.explanation ? <p>{card.explanation}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
