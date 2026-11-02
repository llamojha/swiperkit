"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { FeedbackView } from "../views/feedback";
import { Icon } from "./Icon";

export type FeedbackProps = {
  feedback: FeedbackView | null;
  fading: boolean;
  whyLabel: string;
  /** Pause timing only. */
  next: { label: string; onNext: () => void } | null;
};

function NextButton({ label, onNext }: { label: string; onNext: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <button ref={ref} type="button" className="sk-btn sk-btn--plain" onClick={onNext}>
      {label}
    </button>
  );
}

/** Mounted once per answer (keyed), so Why? starts closed for every new line. */
function FeedbackLine({ feedback, whyLabel, next }: { feedback: FeedbackView; whyLabel: string; next: FeedbackProps["next"] }) {
  const [open, setOpen] = useState(false);
  const whyRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      whyRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="sk-fb-row">
        {feedback.icon !== "none" ? <Icon name={feedback.icon} className="sk-fb-ic" /> : null}
        <span className="sk-fb-text">
          <b className="sk-fb-subject">{feedback.subject}</b>
          {feedback.title ? <b className="sk-fb-title">{feedback.title}</b> : null} {feedback.text}
        </span>
        {feedback.why !== null ? (
          <button
            ref={whyRef}
            type="button"
            className="sk-why"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            {whyLabel}
          </button>
        ) : null}
        {next ? <NextButton label={next.label} onNext={next.onNext} /> : null}
      </div>
      {feedback.why !== null ? (
        <p className="sk-why-text" id={panelId} hidden={!open}>
          {feedback.why}
        </p>
      ) : null}
    </>
  );
}

/**
 * One quiet line in a reserved slot between card and buttons. It is not a live region: the
 * session announces through its own region (Req 15.1).
 */
export function Feedback({ feedback, fading, whyLabel, next }: FeedbackProps) {
  const cls = ["sk-feedback"];
  if (feedback) cls.push(`sk-fb--${feedback.tone}`);
  if (fading) cls.push("is-fading");
  return (
    <div className={cls.join(" ")}>
      {feedback ? <FeedbackLine key={feedback.key} feedback={feedback} whyLabel={whyLabel} next={next} /> : null}
    </div>
  );
}
