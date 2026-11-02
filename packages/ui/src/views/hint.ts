import type { CopyFn } from "../copy/copy";

/**
 * The one faint line under the prompt (Req 16.2, 12.3): the live preview while dragging, else the
 * first-run line before any answer, else the position ("4 / 8").
 */
export function hintLine(input: {
  answered: number;
  total: number;
  position: number;
  previewLine: string | null;
  copy: CopyFn;
}): { text: string; live: boolean } {
  if (input.previewLine !== null) return { text: input.previewLine, live: true };
  if (input.answered === 0) return { text: input.copy("hint.first"), live: false };
  return {
    text: input.copy("hint.position", { position: Math.min(input.position, input.total), total: input.total }),
    live: false,
  };
}
