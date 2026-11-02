"use client";
import { useEffect, useRef, type ComponentType } from "react";
import type { AppConfig, Deck, SessionResult, TraitScore } from "../contract-stub";
import type { CopyFn } from "../copy/copy";
import { ResultSections } from "./ResultSections";
import type { ResultsSlotProps } from "../session/types";

export type ResultsProps = {
  result: SessionResult;
  config: AppConfig;
  deck: Deck;
  traitScores: readonly TraitScore[];
  copy: CopyFn;
  slot?: ComponentType<ResultsSlotProps> | undefined;
  onRestart: () => void;
  exitHref?: string | undefined;
};

/**
 * The results screen: heading with focus, the sections (or the `results` slot), Play again and the
 * exit link (Req 17.1 to 17.6). The `complete` event is the session's job, not this component's.
 */
export function Results({ result, config, deck, traitScores, copy, slot: Slot, onRestart, exitHref }: ResultsProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="sk-result">
      <h2 ref={heading} tabIndex={-1} className="sk-result-heading">
        {copy("results.title")}
      </h2>
      {Slot ? (
        <Slot result={result} config={config} deck={deck} traitScores={traitScores} copy={copy} />
      ) : (
        <ResultSections result={result} config={config} deck={deck} copy={copy} />
      )}
      <div className="sk-result-actions">
        <button type="button" className="sk-btn sk-btn--primary" onClick={onRestart}>
          {copy("results.restart")}
        </button>
        {exitHref ? (
          <a className="sk-btn sk-btn--plain" href={exitHref}>
            {copy("results.exit")}
          </a>
        ) : null}
      </div>
    </div>
  );
}
