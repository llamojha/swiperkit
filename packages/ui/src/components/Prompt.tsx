"use client";

/**
 * The short prompt (hidden when empty) and the one faint line under it: the first-run sentence,
 * then the position, or the live preview while dragging (Req 16.2, 16.3, 12.3).
 * Not a live region: previews are announced once through the session's own region.
 */
export function Prompt({ prompt, hint, live }: { prompt: string; hint: string; live: boolean }) {
  return (
    <>
      {prompt !== "" ? <p className="sk-prompt">{prompt}</p> : null}
      <p className={live ? "sk-hint is-live" : "sk-hint"}>{hint}</p>
    </>
  );
}
