"use client";
import { useEffect, useRef } from "react";
import type { CopyFn } from "../copy/copy";

/**
 * Minimal results frame: heading with focus, Play again and the exit link (Req 17.4, 17.5).
 * Swiper-ui task 5.1 replaces the body with `<Results>` and its sections.
 */
export function ResultsShell({ copy, exitHref, onRestart }: { copy: CopyFn; exitHref?: string | undefined; onRestart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="sk-result">
      <h2 ref={heading} tabIndex={-1}>
        {copy("results.title")}
      </h2>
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
