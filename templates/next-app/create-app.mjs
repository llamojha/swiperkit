#!/usr/bin/env node
// Copies templates/next-app/ to <name>-app/ at the repository root.
// Usage: node templates/next-app/create-app.mjs <name>
// Node built-ins only. No network, no install. Same template and name give the same bytes.
import { existsSync, readdirSync, readFileSync, renameSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const NAME_PATTERN = /^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$/;
export const EXCLUDED = new Set(["node_modules", ".next", "out", "create-app.mjs", "create-app.test.ts"]);

/**
 * The placeholder id appears in exactly three files and nowhere else (Req 2.2).
 * `count` is how many times the quoted form must occur, so template drift fails loudly.
 */
const ID_REPLACEMENTS = [
  { file: "package.json", from: '"name": "starter-app"', to: (name) => `"name": "${name}-app"`, count: 1 },
  { file: "deck.config.ts", from: 'id: "starter"', to: (name) => `id: "${name}"`, count: 1 },
  { file: "swiper.config.ts", from: 'id: "starter"', to: (name) => `id: "${name}"`, count: 2 },
];

/**
 * Not an id replacement (Req 2.2 stays at three files): the template sits two levels below the repository root and a
 * generated app sits one, so its tsconfig must extend one level up. The template itself keeps `../../`.
 */
const PATH_REPLACEMENTS = [
  { file: "tsconfig.json", from: '"extends": "../../tsconfig.base.json"', to: () => '"extends": "../tsconfig.base.json"', count: 1 },
];

const templateDir = dirname(fileURLToPath(import.meta.url));

/** Every file under `dir`, as sorted POSIX-style relative paths, skipping excluded names at any depth. */
function listFiles(dir, prefix = "") {
  const names = readdirSync(join(dir, prefix), { withFileTypes: true })
    .filter((entry) => !EXCLUDED.has(entry.name))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return names.flatMap((entry) => {
    const path = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) return listFiles(dir, path);
    return entry.isFile() ? [path] : [];
  });
}

/**
 * Creates `<root>/<name>-app/` from the template. Throws an Error with a plain message and writes nothing
 * when the name is invalid, the folder exists or a placeholder is missing from the template.
 * Returns the target folder and the copied paths.
 */
export function createApp({ name, root = join(templateDir, "..", ".."), template = templateDir }) {
  if (typeof name !== "string" || !NAME_PATTERN.test(name)) {
    throw new Error(`Invalid name "${name}". Use ${NAME_PATTERN}: lowercase letters, digits and single hyphens between them, starting with a letter and ending with a letter or digit, 2 to 31 characters.`);
  }
  const target = join(root, `${name}-app`);
  if (existsSync(target)) throw new Error(`${relative(root, target) || target} already exists. Choose another name or remove the folder.`);

  // Read and rewrite everything in memory first, so a failure leaves nothing behind.
  const files = listFiles(template).map((path) => ({ path, bytes: readFileSync(join(template, ...path.split("/"))) }));
  for (const rule of [...ID_REPLACEMENTS, ...PATH_REPLACEMENTS]) {
    const file = files.find((f) => f.path === rule.file);
    if (file === undefined) throw new Error(`The template has no ${rule.file}.`);
    const text = file.bytes.toString("utf8");
    const found = text.split(rule.from).length - 1;
    if (found !== rule.count) throw new Error(`${rule.file} has ${found} occurrences of ${rule.from}, expected ${rule.count}.`);
    file.bytes = Buffer.from(text.split(rule.from).join(rule.to(name)), "utf8");
  }

  // Write into a staging folder beside the target, then rename, so the target never appears half-written.
  const staging = join(root, `.${name}-app.creating`);
  rmSync(staging, { recursive: true, force: true });
  try {
    for (const file of files) {
      const out = join(staging, ...file.path.split("/"));
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, file.bytes);
    }
    renameSync(staging, target);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  return { target, files: files.map((f) => f.path) };
}

export function nextSteps(name) {
  return [
    `Created ${name}-app/ (${name}). Next steps:`,
    "  pnpm install",
    `  pnpm --filter ${name}-app deck:build   (run this first: deck.json still carries the template id until it is rebuilt)`,
    `  pnpm --filter ${name}-app test`,
  ].join("\n");
}

function main(argv) {
  const [name, ...extra] = argv;
  if (name === undefined || extra.length > 0) {
    console.error("Usage: node templates/next-app/create-app.mjs <name>");
    return 2;
  }
  try {
    const { files, target } = createApp({ name });
    console.log(`${nextSteps(name)}\n\n${files.length} files written to ${relative(process.cwd(), target) || target}.`);
    return 0;
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
