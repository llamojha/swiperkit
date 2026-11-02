import { realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { err, ok } from "@swiperkit/core";
import type { Result } from "@swiperkit/core";
import type { DataError } from "../errors.js";

export type ResolvedInput = { realPath: string; size: number };

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/**
 * Resolves a configured input path against the app folder (Req 3.1). The real path, after
 * following symlinks, must stay inside the app folder (Req 3.2). Messages name the configured
 * path, never the absolute one (Req 3.3, 19.3).
 */
export async function resolveInsideApp(
  appDir: string,
  configuredPath: string,
): Promise<Result<ResolvedInput, DataError>> {
  const notFound = (): Result<ResolvedInput, DataError> =>
    err({ code: "input-not-found", message: `Input file "${configuredPath}" does not exist or cannot be read.` });
  const outside = (): Result<ResolvedInput, DataError> =>
    err({ code: "input-outside-app", message: `Input path "${configuredPath}" is outside the app folder.` });

  let root: string;
  try {
    root = await realpath(appDir);
  } catch {
    return notFound();
  }
  const lexical = resolve(root, configuredPath);
  if (!isInside(root, lexical)) return outside();

  try {
    const realPath = await realpath(lexical);
    if (!isInside(root, realPath)) return outside();
    const info = await stat(realPath);
    if (!info.isFile()) return notFound();
    return ok({ realPath, size: info.size });
  } catch {
    return notFound();
  }
}
