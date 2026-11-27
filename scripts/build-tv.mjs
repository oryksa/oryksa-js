// Builds dist/oryksa-tv.js: the TV entry as ONE classic script (no ES modules) for TV web engines from 2018 on
// (Samsung Tizen 4.0 = Chromium 56, LG webOS 4.x = Chromium 53, Hisense VIDAA). async/await and the newer syntax
// are compiled down; the code itself uses no API newer than those engines. Usage: npm run build:tv
import { build } from "esbuild";
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const out = "dist/oryksa-tv.js";
await build({
  entryPoints: ["src/tv.js"],
  bundle: true,
  format: "iife",
  globalName: "OryksaTV",
  target: ["chrome53"],
  outfile: out,
  external: ["node:*"],
  legalComments: "none",
  charset: "utf8",
  banner: { js: `/*! @oryksa/sdk ${pkg.version} - ORYKSA for TV apps (global OryksaTV). https://developer.oryksa.com - MIT License */` },
});
const bytes = readFileSync(out);
console.log(out + ": " + statSync(out).size + " bytes, sha256 " + createHash("sha256").update(bytes).digest("hex"));
