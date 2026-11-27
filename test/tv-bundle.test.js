// The TV bundle (dist/oryksa-tv.js) on an engine like the TVs from 2018: node test/tv-bundle.test.js
// 1. Its syntax parses as ES2016 (Chromium 53/56 have ES2015 and the exponent operator; no async, no ?. or ??).
// 2. It runs in a separate context where the APIs those TVs do NOT have are removed (globalThis, Object.entries,
//    Object.values, padStart, Promise.finally, AbortController...), and the presenter still charges every line.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { parse } from "acorn";

const code = readFileSync(new URL("../dist/oryksa-tv.js", import.meta.url), "utf8");

// 1. Syntax, and no compiled helper that needs an API newer than those engines.
parse(code, { ecmaVersion: 2016, sourceType: "script" });
for (const h of ["__spreadProps", "__getOwnPropDescs", "__defProps", "import("]) {
  assert.equal(code.indexOf(h), -1, h + " needs an API Chromium 53 lacks (Object.getOwnPropertyDescriptors / dynamic import)");
}
console.log("ok  the bundle parses as ES2016 and uses no helper newer than Chromium 53 (" + code.length + " characters)");

// 2. An old engine: remove what Chromium 53/56 lack, then load the bundle. Every warning or error of the SDK is
// kept: a single one fails the test (a fallback must never hide a missing API).
const said = [];
const quiet = { log: (...a) => said.push("log " + a.join(" ")), warn: (...a) => said.push("warn " + a.join(" ")), error: (...a) => said.push("error " + a.join(" ")) };
const ctx = vm.createContext({ console: quiet, setTimeout, clearTimeout });
vm.runInContext(`
  delete globalThis.AbortController;
  delete Object.entries; delete Object.values; delete Object.fromEntries; delete Object.getOwnPropertyDescriptors;
  delete String.prototype.padStart; delete String.prototype.padEnd; delete String.prototype.replaceAll;
  delete String.prototype.matchAll; delete String.prototype.trimStart; delete String.prototype.trimEnd;
  delete Array.prototype.flat; delete Array.prototype.flatMap; delete Array.prototype.at;
  delete Promise.prototype.finally; delete Promise.allSettled; delete Promise.any;
  delete globalThis.queueMicrotask; delete globalThis.structuredClone;
  var __self = globalThis;
  delete globalThis.globalThis;
`, ctx);
assert.equal(vm.runInContext("typeof globalThis", ctx), "undefined", "globalThis removed");
assert.equal(vm.runInContext("typeof Object.entries", ctx), "undefined", "Object.entries removed");
vm.runInContext(code, ctx);
const TV = vm.runInContext("OryksaTV", ctx);
for (const name of ["OryksaClient", "OryksaTv", "OryksaTvFakeBackend", "mountPresenter", "openAssistant", "mountPairingCard", "detectPlatform", "isBackKey"]) {
  assert.equal(typeof TV[name], "function", name + " is exported");
}
console.log("ok  the bundle loads without globalThis, Object.entries, padStart, Promise.finally, AbortController...");

// The charging contract through the bundle: a counted line is shown, a line without the header is not.
const MP3 = new Uint8Array([0xff, 0xfb, 1, 2]);
const answers = [
  { status: 200, headers: { "x-oryksa-interactions-spent": "3", "x-oryksa-voice-rev": "r1" }, bytes: MP3 },
  { status: 204, headers: { "x-oryksa-interactions-spent": "1", "x-oryksa-voice-status": "captions" } },
  { status: 204, headers: { "x-oryksa-voice-status": "captions" } },
];
const seen = [];
const fetch = (url, init) => {
  const path = url.replace("https://api.oryksa.com/v1", "");
  seen.push({ path, body: init.body ? JSON.parse(init.body) : null });
  if (path.indexOf("/client/agent") === 0) {
    const body = JSON.stringify({ name: "ORYKSA", tv: { locale: "pt-BR", voice_rev: "r1", rules: {} } });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(body)), headers: { get: () => null } });
  }
  const a = answers.shift();
  return Promise.resolve({
    ok: a.status < 300, status: a.status,
    headers: { get: (n) => (a.headers[String(n).toLowerCase()] === undefined ? null : a.headers[String(n).toLowerCase()]) },
    arrayBuffer: () => Promise.resolve(a.bytes ? a.bytes.buffer.slice(0) : new ArrayBuffer(0)),
    json: () => Promise.resolve({}),
  });
};
const player = { plays: 0, load: () => Promise.resolve(10), play() { this.plays++; return Promise.resolve(); }, stop() {}, dispose() {} };
const client = new TV.OryksaClient({ token: "oryk_cs_test", fetch, platform: "webos" });
const tv = new TV.OryksaTv({ client, locale: "pt-BR", audioPlayer: player });
tv.presenter.readingTimeMs = () => 5;
const errors = [];
tv.presenter.onError = (e) => errors.push(e.code);
const shown = [];
tv.presenter.changes.on((s) => { if (s.line) shown.push(s.line); });
await tv.presenter.say("Olá.");
await tv.presenter.say("Só legendas.", { voice: false });
await tv.presenter.say("Não contada.", { voice: false });
const tts = seen.filter((s) => s.path === "/client/tts");
assert.equal(tts.length, 3);
assert.equal(tts[0].body.platform, "webos");
assert.equal(tts[1].body.voice, false);
assert.equal(player.plays, 1);
assert.deepEqual(shown, ["Olá.", "Só legendas."]);
assert.deepEqual(errors, ["not_counted"]);
assert.equal(tv.currentConfig && tv.currentConfig.fromServer, true, "the configuration came from the server, not from the fallback");
assert.deepEqual(said, [], "no warning or error on the old engine: " + said.join(" | "));
console.log("ok  on the old engine: every line asks the server; a counted line shows, a line without the header does not");
console.log("tv bundle: all 3 checks passed");
