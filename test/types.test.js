// The type files (.d.ts) work in every TypeScript project (node16, nodenext, bundler, node10), offline:
// node test/types.test.js
// A relative import in a .d.ts needs its ".js" extension, or a project with "moduleResolution": "node16" or
// "nodenext" fails with TS2835 (found on 02/12/2026 in a clean project with the 0.2.0 package: src/tv.d.ts had
// `from "./index"`). With the extension it also works with "bundler" and "node10".
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".d.ts")) files.push(p);
  }
})(join(root, "src"));
assert.ok(files.length >= 2, "the .d.ts files are found: " + files.length);

const bad = [];
let count = 0;
for (const f of files) {
  const text = readFileSync(f, "utf8");
  for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']*)["']/g)) {
    count++;
    if (!m[1].endsWith(".js")) bad.push(relative(root, f) + ": " + m[1]);
  }
}
assert.deepEqual(bad, [], "relative imports without .js in the type files");
console.log("  ok  " + count + " relative imports in " + files.length + " type files, all with .js");

// Projects with "moduleResolution": "node10" (the old "node") do not read "exports": each subpath with types
// needs the same file in "typesVersions" (found on 02/12/2026: `@oryksa/sdk/tv` gave TS2307 there).
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const mapped = (pkg.typesVersions && pkg.typesVersions["*"]) || {};
const missing = [];
for (const [sub, target] of Object.entries(pkg.exports || {})) {
  if (sub === "." || !target || typeof target !== "object" || !target.types) continue;
  const key = sub.replace(/^\.\//, "");
  const want = target.types.replace(/^\.\//, "");
  if (!(mapped[key] || []).includes(want)) missing.push(sub + " -> " + want);
}
assert.deepEqual(missing, [], "subpaths with types missing from typesVersions");
console.log("  ok  every subpath with types is in typesVersions (node10)");
console.log("types: all passed");
