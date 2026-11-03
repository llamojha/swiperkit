// Tests for create-app.mjs (app-generator Req 2.1-2.5). This file is not copied into generated apps.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, nextSteps } from "./create-app.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scratch: string[] = [];

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "create-app-"));
  scratch.push(dir);
  return dir;
}

function snapshot(dir: string, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(out, snapshot(dir, path));
    else out[path] = readFileSync(join(dir, path)).toString("base64");
  }
  return out;
}

afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("create-app", () => {
  it("copies the template twice to identical bytes", () => {
    const a = tempRoot();
    const b = tempRoot();
    createApp({ name: "sample", root: a });
    createApp({ name: "sample", root: b });
    expect(snapshot(join(b, "sample-app"))).toEqual(snapshot(join(a, "sample-app")));
  });

  it("replaces the placeholder id in exactly three files and only the tsconfig path elsewhere", () => {
    const root = tempRoot();
    createApp({ name: "sample-two", root });
    const copy = snapshot(join(root, "sample-two-app"));
    const decode = (path: string) => Buffer.from(copy[path] ?? "", "base64").toString("utf8");
    expect(JSON.parse(decode("package.json")).name).toBe("sample-two-app");
    expect(decode("deck.config.ts")).toContain('id: "sample-two"');
    expect(decode("swiper.config.ts").split('id: "sample-two"')).toHaveLength(3);

    const changed = Object.keys(copy).filter((path) => {
      const original = readFileSync(join(here, path)).toString("base64");
      return original !== copy[path];
    });
    // The id lives in three files; tsconfig.json changes only its relative path (see the next test).
    expect(changed.sort()).toEqual(["deck.config.ts", "package.json", "swiper.config.ts", "tsconfig.json"]);
  });

  it("points the generated tsconfig at the base one level up while the template keeps two", () => {
    const root = tempRoot();
    createApp({ name: "sample-three", root });
    const generated = readFileSync(join(root, "sample-three-app", "tsconfig.json"), "utf8");
    expect(JSON.parse(generated).extends).toBe("../tsconfig.base.json");
    expect(JSON.parse(readFileSync(join(here, "tsconfig.json"), "utf8")).extends).toBe("../../tsconfig.base.json");
    expect(existsSync(join(here, "..", "..", "tsconfig.base.json"))).toBe(true);
  });

  it("leaves out node_modules, .next, out and the script itself", () => {
    const fake = tempRoot();
    const template = join(fake, "template");
    for (const dir of ["node_modules/x", ".next/y", "out/z", "app"]) mkdirSync(join(template, dir), { recursive: true });
    for (const file of ["node_modules/x/a.js", ".next/y/b.js", "out/z/c.html", "app/page.tsx", "create-app.mjs", "create-app.test.ts"]) {
      writeFileSync(join(template, file), "x");
    }
    writeFileSync(join(template, "package.json"), '{ "name": "starter-app" }\n');
    writeFileSync(join(template, "deck.config.ts"), 'export default { id: "starter" };\n');
    writeFileSync(join(template, "swiper.config.ts"), 'a = { id: "starter" }; b = { id: "starter" };\n');
    writeFileSync(join(template, "tsconfig.json"), '{ "extends": "../../tsconfig.base.json" }\n');
    const { files } = createApp({ name: "lean", root: fake, template });
    expect(files).toEqual(["app/page.tsx", "deck.config.ts", "package.json", "swiper.config.ts", "tsconfig.json"]);
    expect(existsSync(join(fake, "lean-app", "node_modules"))).toBe(false);
  });

  it.each(["", "A", "a", "1abc", "has_underscore", "has space", "-lead", "-x", "which-bin-", "which--bin", "x".repeat(32), "../up"])(
    "refuses the name %j and writes nothing",
    (name) => {
      const root = tempRoot();
      expect(() => createApp({ name, root })).toThrow(/Invalid name/);
      expect(readdirSync(root)).toEqual([]);
    },
  );

  it.each(["which-bin", "recycle", "a1", "foodsense", "traveltaste"])("accepts the name %j", (name) => {
    const root = tempRoot();
    expect(createApp({ name, root }).files.length).toBeGreaterThan(0);
    expect(existsSync(join(root, `${name}-app`))).toBe(true);
  });

  it("refuses an existing folder and leaves it untouched", () => {
    const root = tempRoot();
    mkdirSync(join(root, "taken-app"));
    writeFileSync(join(root, "taken-app", "keep.txt"), "keep");
    expect(() => createApp({ name: "taken", root })).toThrow(/already exists/);
    expect(readdirSync(join(root, "taken-app"))).toEqual(["keep.txt"]);
  });

  it("leaves no staging folder behind when the template has drifted", () => {
    const fake = tempRoot();
    const template = join(fake, "template");
    mkdirSync(template);
    writeFileSync(join(template, "package.json"), '{ "name": "other" }\n');
    expect(() => createApp({ name: "drift", root: fake, template })).toThrow();
    expect(readdirSync(fake)).toEqual(["template"]);
  });

  it("prints the three next steps", () => {
    const text: string = nextSteps("sample");
    expect(text).toContain("pnpm install");
    expect(text).toContain("pnpm --filter sample-app deck:build");
    expect(text).toContain("pnpm --filter sample-app test");
    expect(text.indexOf("deck:build")).toBeLessThan(text.indexOf("sample-app test"));
    expect(text).toContain("run this first");
  });

  it("exits non-zero from the command line without a name", () => {
    const result = spawnSync(process.execPath, [join(here, "create-app.mjs")], { encoding: "utf8" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Usage");
  });
});
