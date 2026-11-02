// Minimal ambient types for the Node built-ins this package uses. The workspace has no
// `@types/node` (root dependencies go through the Producer). Delete this file once it is added.
declare module "node:fs/promises" {
  export function readFile(path: string): Promise<Uint8Array>;
  export function realpath(path: string): Promise<string>;
  export function stat(path: string): Promise<{ size: number; isFile(): boolean }>;
}

declare module "node:fs" {
  export function createReadStream(
    path: string,
    options?: { highWaterMark?: number },
  ): AsyncIterable<Uint8Array> & { destroy(): void };
}

declare module "node:path" {
  export function resolve(...segments: string[]): string;
  export function relative(from: string, to: string): string;
  export function isAbsolute(path: string): boolean;
  export const sep: string;
}
