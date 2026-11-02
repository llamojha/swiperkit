"use client";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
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

/**
 * True while the element's content is taller than its box. A box that scrolls takes a tab stop so a keyboard
 * user can scroll it (swiper-ui Req 22.2: a long line scrolls inside its own box, never the page).
 */
function useScrollable(ref: RefObject<HTMLElement | null>): boolean {
  const [scrollable, setScrollable] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScrollable(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scrollable;
}

/** Mounted once per answer (keyed), so Why? starts closed for every new line. */
function FeedbackLine({ feedback, whyLabel, next }: { feedback: FeedbackView; whyLabel: string; next: FeedbackProps["next"] }) {
  const [open, setOpen] = useState(false);
  const whyRef = useRef<HTMLButtonElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  const whyTextRef = useRef<HTMLParagraphElement>(null);
  const msgScrolls = useScrollable(msgRef);
  const whyScrolls = useScrollable(whyTextRef);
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
        <div ref={msgRef} className="sk-fb-msg" tabIndex={msgScrolls ? 0 : undefined}>
          {feedback.icon !== "none" ? <Icon name={feedback.icon} className="sk-fb-ic" /> : null}
          <span className="sk-fb-text">
            <b className="sk-fb-subject">{feedback.subject}</b>
            {feedback.title ? <b className="sk-fb-title">{feedback.title}</b> : null} {feedback.text}
          </span>
        </div>
        <div className="sk-fb-controls">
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
      </div>
      {feedback.why !== null ? (
        <p ref={whyTextRef} className="sk-why-text" id={panelId} hidden={!open} tabIndex={open && whyScrolls ? 0 : undefined}>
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
