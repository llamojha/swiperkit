import { stringifyDeck } from "@swiperkit/schema";
import type { Deck } from "@swiperkit/schema";

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a, 32 bits, over the UTF-8 bytes of `text`; 8 lowercase hex digits. */
export function fnv1a32(text: string): string {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Identifies a deck build: FNV-1a 32 of `stringifyDeck(deck)` (Req 12.5). */
export function deckFingerprint(deck: Deck): string {
  return fnv1a32(stringifyDeck(deck));
}
