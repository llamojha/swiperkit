export function resolveFile(root: string, rawUrl: string): Promise<string | null>;
export function startStaticServer(
  root: string,
  options?: { port?: number },
): Promise<{ url: string; port: number; close: () => Promise<void> }>;
