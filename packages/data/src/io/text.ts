/** json and csv inputs larger than this fail with `input-too-large`; jsonl is streamed (Req 3.4). */
export const MAX_BUFFERED_BYTES = 512 * 1024 * 1024;

const BOM = "\uFEFF";

/** Strips one leading byte-order mark (Req 3.5). */
export function stripBom(text: string): string {
  return text.startsWith(BOM) ? text.slice(1) : text;
}

/** Decodes UTF-8 and strips one leading byte-order mark (Req 3.5). */
export function decodeUtf8(bytes: Uint8Array): string {
  return stripBom(new TextDecoder("utf-8").decode(bytes));
}
