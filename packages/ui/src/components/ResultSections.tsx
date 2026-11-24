"use client";
import type { AppConfig, Deck, ResultSection, SessionResult } from "../contract-stub";
import type { CopyFn } from "../copy/copy";

export type ResultSectionsProps = { result: SessionResult; config: AppConfig; deck: Deck; copy: CopyFn };

/** Default renderers for the result kinds, in the order the engine returned them (Req 17.1, 17.2). */
export function ResultSections({ result, config, deck, copy }: ResultSectionsProps) {
  return (
    <>
      {result.sections.map((section, index) => {
        const key = `${section.kind}-${index}`;
        switch (section.kind) {
          case "score-summary":
            return <ScoreSummary key={key} section={section} copy={copy} />;
          case "category-breakdown":
            return <ReviewList key={key} section={section} config={config} deck={deck} copy={copy} />;
          case "trait-profile":
            return <TraitProfile key={key} section={section} copy={copy} />;
          case "recommend":
            return <Recommend key={key} section={section} copy={copy} />;
          case "meter-summary":
            return <MeterSummary key={key} section={section} copy={copy} />;
          case "lessons":
            return <Lessons key={key} section={section} copy={copy} />;
          case "custom":
            return null; // only the `results` slot renders custom sections
        }
      })}
    </>
  );
}

type Of<K extends ResultSection["kind"]> = Extract<ResultSection, { kind: K }>;

function headline(accuracy: number): "results.score.high" | "results.score.mid" | "results.score.low" {
  return accuracy >= 0.8 ? "results.score.high" : accuracy >= 0.5 ? "results.score.mid" : "results.score.low";
}

function ScoreSummary({ section, copy }: { section: Of<"score-summary">; copy: CopyFn }) {
  return (
    <section className="sk-result-block sk-result-score" aria-labelledby="sk-result-score-title">
      <h3 id="sk-result-score-title" className="sk-result-title">
        {copy("results.score.title")}
      </h3>
      <p className="sk-result-value">{copy("results.score.value", { correct: section.correct, answered: section.answered })}</p>
      <p className="sk-result-caption">{copy("results.score.caption")}</p>
      <p className="sk-result-headline">{copy(headline(section.accuracy))}</p>
      <p className="sk-result-line">{copy("results.score.streak", { bestStreak: section.bestStreak })}</p>
    </section>
  );
}

function ReviewList({ section, config, deck, copy }: { section: Of<"category-breakdown">; config: AppConfig; deck: Deck; copy: CopyFn }) {
  const items = section.reviewCards.flatMap((id) => {
    const card = deck.cards.find((c) => c.id === id);
    if (card === undefined) return [];
    const answer = config.actions.find((a) => a.id === card.expected)?.label;
    const line = answer === undefined ? card.title : copy("results.review.item", { card: card.title, answer });
    return [{ id, line, explanation: card.explanation }];
  });
  return (
    <section className="sk-result-block sk-result-review" aria-labelledby="sk-result-review-title">
      <h3 id="sk-result-review-title" className="sk-result-title">
        {copy("results.review.title")}
      </h3>
      {items.length === 0 ? (
        <p className="sk-result-line">{copy("results.review.empty")}</p>
      ) : (
        <ul className="sk-result-list">
          {items.map((item) => (
            <li key={item.id} className="sk-result-row">
              <span className="sk-result-row-main">{item.line}</span>
              {item.explanation ? <span className="sk-result-row-note">{item.explanation}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TraitProfile({ section, copy }: { section: Of<"trait-profile">; copy: CopyFn }) {
  return (
    <section className="sk-result-block sk-result-profile" aria-labelledby="sk-result-profile-title">
      <p className="sk-result-eyebrow">{copy("results.profile.eyebrow")}</p>
      <h3 id="sk-result-profile-title" className="sk-result-archetype">
        {section.archetype.name}
      </h3>
      <h4 className="sk-result-title">{copy("results.traits.title")}</h4>
      <p className="sk-result-note">{copy("results.traits.note")}</p>
      <ul className="sk-result-list">
        {section.traits.map((t) => (
          <li key={t.trait} className="sk-result-trait" data-seen={t.seen ? "true" : "false"}>
            <span className="sk-result-trait-label">{t.label}</span>
            <span className="sk-result-trait-value">{t.seen ? `${t.percent}%` : copy("results.trait.unseen")}</span>
            {t.seen ? (
              <span className="sk-gauge" aria-hidden="true">
                <span className="sk-gauge-fill" style={{ width: `${t.percent}%` }} />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Recommend({ section, copy }: { section: Of<"recommend">; copy: CopyFn }) {
  if (section.items.length === 0) return null;
  return (
    <section className="sk-result-block sk-result-recommend" aria-labelledby="sk-result-recommend-title">
      <h3 id="sk-result-recommend-title" className="sk-result-title">
        {copy("results.recommend.title")}
      </h3>
      <ul className="sk-result-list">
        {section.items.map((item) => (
          <li key={item.id} className="sk-result-row sk-result-row--split">
            <span className="sk-result-row-main">{item.title}</span>
            <span className="sk-result-row-value">{copy("results.recommend.match", { percent: item.percent })}</span>
          </li>
        ))}
      </ul>
      <p className="sk-result-note">{copy("results.recommend.note")}</p>
    </section>
  );
}

const percentOf = (n: number, min: number, max: number): number => (max > min ? Math.round(((n - min) / (max - min)) * 100) : 0);

/** The ending line: the app's own `results.meters.end.<bar>.<side>` when set, else the default. */
function endingLine(ending: NonNullable<Of<"meter-summary">["ending"]>, copy: CopyFn): string {
  const vars = { label: ending.label, limit: copy(`meters.limit.${ending.side}`) };
  return copy(`results.meters.end.${ending.meter}.${ending.side}`, vars) || copy("results.meters.ended", vars);
}

function MeterSummary({ section, copy }: { section: Of<"meter-summary">; copy: CopyFn }) {
  return (
    <section className="sk-result-block sk-result-meters" aria-labelledby="sk-result-meters-title">
      <h3 id="sk-result-meters-title" className="sk-result-title">
        {copy("results.meters.title")}
      </h3>
      <p className="sk-result-headline">{section.ending ? endingLine(section.ending, copy) : copy("results.meters.finished")}</p>
      <ul className="sk-result-list">
        {section.meters.map((m) => (
          <li key={m.id} className="sk-result-meter" data-ended={section.ending?.meter === m.id ? "true" : undefined}>
            <span className="sk-result-meter-line">
              {copy("results.meters.row", { label: m.label, value: m.value, start: m.start, min: m.min, max: m.max })}
            </span>
            <span className="sk-mbar" aria-hidden="true">
              <span className="sk-mbar-fill" style={{ width: `${percentOf(m.value, m.min, m.max)}%` }} />
              <span className="sk-mbar-start" style={{ left: `${percentOf(m.start, m.min, m.max)}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

function Lessons({ section, copy }: { section: Of<"lessons">; copy: CopyFn }) {
  return (
    <section className="sk-result-block sk-result-lessons" aria-labelledby="sk-result-lessons-title">
      <h3 id="sk-result-lessons-title" className="sk-result-title">
        {copy("results.lessons.title")}
      </h3>
      {section.lines.length === 0 ? (
        <p className="sk-result-line">{copy("results.lessons.empty")}</p>
      ) : (
        <ol className="sk-result-list">
          {section.lines.map((line) => (
            <li key={`${line.cardId}-${line.actionId}`} className="sk-lesson" data-pinned={line.pinned ? "true" : undefined}>
              <span className="sk-result-row-main">{copy("results.lessons.item", { card: line.title, action: line.actionLabel })}</span>
              {line.pinned ? <span className="sk-lesson-stopper">{copy("results.lessons.stopper")}</span> : null}
              {line.meterLabel === null ? null : (
                <span className="sk-lesson-moved">{copy("results.lessons.moved", { label: line.meterLabel, delta: signed(line.delta) })}</span>
              )}
              <span className="sk-result-row-note">{line.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
