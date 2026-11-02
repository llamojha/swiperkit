// Static file server for an app's exported `out/` folder (Node built-ins only).
// Binds to 127.0.0.1 only. Port 0 asks the OS for a free port.
import { createServer } from "node:http";
import { realpath, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/**
 * Map a request URL to a real file inside `root`, or null. Rejects NUL bytes, bad escapes,
 * `..` traversal and symlinks that leave the root. Directories serve their `index.html`;
 * an extensionless path also tries `<path>.html` (how Next exports routes).
 */
export async function resolveFile(root, rawUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(rawUrl, "http://127.0.0.1").pathname);
  } catch {
    return null;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) return null;

  const candidates = [];
  if (pathname.endsWith("/")) candidates.push(join(pathname, "index.html"));
  else candidates.push(pathname, `${pathname}.html`, join(pathname, "index.html"));

  const realRoot = await realpath(root);
  for (const candidate of candidates) {
    const full = resolve(realRoot, `.${candidate}`);
    if (full !== realRoot && !full.startsWith(realRoot + sep)) return null;
    if (!(await isFile(full))) continue;
    const real = await realpath(full);
    if (real !== realRoot && !real.startsWith(realRoot + sep)) return null;
    return real;
  }
  return null;
}

/**
 * Serve `root` over HTTP on 127.0.0.1.
 * @param {string} root folder to serve (an app's `out/`)
 * @param {{ port?: number }} [options] port 0 (default) picks a free port
 * @returns {Promise<{ url: string, port: number, close: () => Promise<void> }>}
 */
export async function startStaticServer(root, options = {}) {
  const realRoot = await realpath(resolve(root)).catch(() => null);
  if (realRoot === null) throw new Error(`serve: folder not found: ${root} (build the app first)`);

  const server = createServer(async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const file = await resolveFile(realRoot, req.url ?? "/");
    if (file === null) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
      return;
    }
    const size = (await stat(file)).size;
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "Content-Length": size,
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  });

  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("serve: no TCP address");

  return {
    url: `http://127.0.0.1:${address.port}`,
    port: address.port,
    close: () =>
      new Promise((resolveClose) => {
        server.close(() => resolveClose());
        server.closeAllConnections();
      }),
  };
}

// CLI: node e2e/support/serve.mjs <out-dir> [port]
if (import.meta.url === new URL(process.argv[1] ?? "", "file://").href) {
  const [dir, port] = process.argv.slice(2);
  if (dir === undefined) {
    console.error("usage: node e2e/support/serve.mjs <out-dir> [port]");
    process.exit(64);
  }
  const { url } = await startStaticServer(dir, { port: port === undefined ? 0 : Number(port) });
  console.log(`Serving ${dir} at ${url}`);
}
