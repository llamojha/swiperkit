"use client";

const KEY_LABELS: Record<string, string> = {
  ArrowLeft: "\u2190",
  ArrowUp: "\u2191",
  ArrowDown: "\u2193",
  ArrowRight: "\u2192",
  " ": "Space",
};

/** Arrow keys as arrows, single characters upper-cased, other keys by name (Req 9.3). */
export function keyLabel(key: string): string {
  if (Object.hasOwn(KEY_LABELS, key)) return KEY_LABELS[key] ?? key;
  return [...key].length === 1 ? key.toUpperCase() : key;
}

/** The key printed on a button. Hidden from assistive technology: `aria-keyshortcuts` carries it. */
export function KeyCap({ keyName }: { keyName: string }) {
  return (
    <kbd className="sk-key" aria-hidden="true">
      {keyLabel(keyName)}
    </kbd>
  );
}
