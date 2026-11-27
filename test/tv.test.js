// ORYKSA TV pieces, offline (no network, no TV): node test/tv.test.js
// The charging contract is tested through the REAL client with the HTTP simulated: every presenter line asks the
// server each time and is shown only when X-ORYKSA-Interactions-Spent >= 1 (owner, 26/11/2026).
import assert from "node:assert/strict";
import {
  OryksaClient, OryksaTv, OryksaTvFakeBackend, parseConfig, sentences, splitForSpeech, subtitleLines,
  normalizeLocale, chatLang, parsePhoneEventsPage, isBackKey, OryksaPhoneVoiceState,
} from "../src/tv.js";

let passed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("ok  " + name); } catch (e) { console.error("FAIL " + name); throw e; }
};

const MP3 = new Uint8Array([0xff, 0xfb, 1, 2, 3, 4, 5, 6]);

/** A player that "plays" for 30 ms and remembers what it was given. */
class FakePlayer {
  constructor() { this.loaded = []; this.plays = 0; this.stops = 0; }
  async load(src) { this.loaded.push(Array.from(src.bytes).join(",")); return 30; }
  play() { this.plays++; return new Promise((ok) => { this._ok = ok; setTimeout(ok, 30); }); }
  stop() { this.stops++; if (this._ok) this._ok(); }
  dispose() {}
}

/** The simulated server: a list of answers for /client/tts, and every request seen. */
function server(answers, opts) {
  const o = opts || {};
  const seen = [];
  let i = 0;
  const fetch = async (url, init) => {
    const path = url.replace("https://api.oryksa.com/v1", "");
    const body = init && init.body ? JSON.parse(init.body) : null;
    seen.push({ path, method: init.method, body, auth: init.headers && init.headers.Authorization });
    if (path === "/public/sessions") return new Response(JSON.stringify({ client_token: "oryk_cs_pub" + seen.length }), { status: 201 });
    if (path.indexOf("/client/agent") === 0) {
      return new Response(JSON.stringify({ name: "ORYKSA", tv: { locale: "pt-BR", voice_rev: "rev1", presenter: { name: "ORYKSA" }, texts: { close: "Fechar" }, rules: { presenter_max_chars: o.max || 600 } } }), { status: 200 });
    }
    if (path === "/client/tts") {
      const a = answers[Math.min(i++, answers.length - 1)];
      if (a === "network") throw new TypeError("Failed to fetch");
      if (typeof a === "function") return a(body);
      return a;
    }
    return new Response("{}", { status: 404 });
  };
  return { fetch, seen, tts: () => seen.filter((s) => s.path === "/client/tts") };
}

const ok200 = (spent) => new Response(MP3, { status: 200, headers: { "Content-Type": "audio/mpeg", "X-ORYKSA-Interactions-Spent": String(spent), "X-ORYKSA-Voice-Rev": "rev1", "X-ORYKSA-Locale": "pt-BR" } });
const ok204 = (status, spent) => {
  const h = { "X-ORYKSA-Voice-Status": status, "X-ORYKSA-Voice-Rev": "rev1", "X-ORYKSA-Locale": "pt-BR" };
  if (spent != null) h["X-ORYKSA-Interactions-Spent"] = String(spent);
  return new Response(null, { status: 204, headers: h });
};
const err = (status, code) => new Response(JSON.stringify({ error: { code, message: code } }), { status });

function tvOn(s, opts) {
  const client = new OryksaClient({ token: "oryk_cs_test", fetch: s.fetch, platform: "webos", getToken: opts && opts.getToken });
  const player = new FakePlayer();
  const tv = new OryksaTv({ client, locale: "pt-BR", audioPlayer: player });
  tv.presenter.readingTimeMs = () => 20;
  const errors = [];
  tv.presenter.onError = (e) => errors.push(e);
  const shown = [];
  tv.presenter.changes.on((st) => { if (st.line && shown[shown.length - 1] !== st.line) shown.push(st.line); });
  return { tv, player, errors, shown };
}

await test("a new line: tts 200 with the voice and Spent 3: shown and played, body as the contract", async () => {
  const s = server([ok200(3)]);
  const { tv, player, errors, shown } = tvOn(s);
  await tv.presenter.say("Olá! Sou a ORYKSA.");
  const t = s.tts();
  assert.equal(t.length, 1);
  assert.deepEqual(t[0].body, { text: "Olá! Sou a ORYKSA.", purpose: "presenter", platform: "webos", locale: "pt-BR" });
  assert.equal(t[0].auth, "Bearer oryk_cs_test");
  assert.equal(player.plays, 1);
  assert.deepEqual(shown, ["Olá!", "Sou a ORYKSA."].slice(0, shown.length));
  assert.ok(shown.length >= 1);
  assert.equal(errors.length, 0);
});

await test("the same line again: asks the server again with cached + voice_rev; 204 cached Spent 3: the kept voice plays", async () => {
  const s = server([ok200(3), ok204("cached", 3)]);
  const { tv, player, errors } = tvOn(s);
  await tv.presenter.say("Boa noite.");
  await tv.presenter.say("Boa noite.");
  const t = s.tts();
  assert.equal(t.length, 2, "every time she says it, it is asked (and charged)");
  assert.equal(t[1].body.cached, true);
  assert.equal(t[1].body.voice_rev, "rev1");
  assert.equal(player.plays, 2);
  assert.equal(player.loaded[1], player.loaded[0], "the kept voice plays the second time");
  assert.equal(errors.length, 0);
});

await test("subtitles only: voice false is sent; 204 captions Spent 1: the subtitle shows, no sound", async () => {
  const s = server([ok204("captions", 1)]);
  const { tv, player, errors, shown } = tvOn(s);
  await tv.presenter.say("Só legendas.", { voice: false });
  const t = s.tts();
  assert.equal(t.length, 1);
  assert.equal(t[0].body.voice, false);
  assert.ok(!("cached" in t[0].body));
  assert.equal(player.plays, 0);
  assert.equal(player.loaded.length, 0);
  assert.deepEqual(shown, ["Só legendas."]);
  assert.equal(errors.length, 0);
});

await test("a 204 WITHOUT the Spent header is not shown: onError not_counted", async () => {
  const s = server([ok204("captions", null)]);
  const { tv, player, errors, shown } = tvOn(s);
  await tv.presenter.say("Não contada.", { voice: false });
  assert.deepEqual(shown, []);
  assert.equal(player.plays, 0);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].code, "not_counted");
});

await test("Spent 0 is not shown either", async () => {
  const s = server([new Response(MP3, { status: 200, headers: { "X-ORYKSA-Interactions-Spent": "0" } })]);
  const { tv, player, errors, shown } = tvOn(s);
  await tv.presenter.say("Zero.");
  assert.deepEqual(shown, []);
  assert.equal(player.plays, 0);
  assert.equal(errors[0].code, "not_counted");
});

await test("402 interactions_exhausted: nothing shown, she stops after the first piece", async () => {
  const s = server([err(402, "interactions_exhausted")], { max: 40 });
  const { tv, player, errors, shown } = tvOn(s);
  await tv.presenter.say("Primeira frase bastante longa aqui. Segunda frase também bastante longa. Terceira frase.");
  assert.equal(s.tts().length, 1);
  assert.deepEqual(shown, []);
  assert.equal(player.plays, 0);
  assert.equal(errors[0].status, 402);
  assert.equal(errors[0].code, "interactions_exhausted");
});

await test("a network error: nothing shown, onError network_error", async () => {
  const s = server(["network"]);
  const { tv, errors, shown } = tvOn(s);
  await tv.presenter.say("Sem rede.");
  assert.deepEqual(shown, []);
  assert.equal(errors[0].code, "network_error");
});

await test("a long text is said in pieces, each one asked (and charged) on its own", async () => {
  const s = server([ok204("captions", 1)], { max: 40 });
  const { tv, shown } = tvOn(s);
  await tv.presenter.say("Primeira frase bastante longa aqui. Segunda frase também bastante longa.", { voice: false });
  assert.equal(s.tts().length, 2);
  assert.equal(shown.length, 2);
});

await test("no voice for the locale (204 unavailable, Spent 1): the subtitles only, never a robot voice", async () => {
  const s = server([ok204("unavailable", 1)]);
  const { tv, player, errors, shown } = tvOn(s);
  await tv.presenter.say("Sem voz.");
  assert.deepEqual(shown, ["Sem voz."]);
  assert.equal(player.plays, 0);
  assert.equal(errors.length, 0);
});

await test("the session token expired (401): a new one is asked and the line is asked again", async () => {
  let n = 0;
  const s = server([err(401, "session_expired"), ok200(3)]);
  const { tv, errors } = tvOn(s, { getToken: async () => "oryk_cs_new" + (++n) });
  await tv.presenter.say("Renovado.");
  const t = s.tts();
  assert.equal(t.length, 2);
  assert.equal(t[1].auth, "Bearer oryk_cs_new" + n);
  assert.equal(errors.length, 0);
});

await test("stop() stops her and the next say() works", async () => {
  const s = server([ok200(3), ok204("cached", 3)]);
  const { tv, player } = tvOn(s);
  const p = tv.presenter.say("Uma frase.");
  await new Promise((ok) => setTimeout(ok, 5));
  await tv.presenter.stop();
  await p;
  assert.equal(tv.presenter.isBusy, false);
  await tv.presenter.say("Uma frase.");
  assert.equal(player.plays >= 1, true);
});

await test("the public session: widget_token, conversation_id, platform and app_id; its token is used", async () => {
  const s = server([ok204("captions", 1)]);
  const client = OryksaClient.public({ chatToken: "pub_test", conversationId: "conv1", platform: "tizen", appId: "com.example.tv", fetch: s.fetch });
  const tv = new OryksaTv({ client, locale: "pt-BR", audioPlayer: new FakePlayer() });
  tv.presenter.readingTimeMs = () => 10;
  await tv.presenter.say("Olá.", { voice: false });
  const pub = s.seen.filter((x) => x.path === "/public/sessions");
  assert.equal(pub.length, 1);
  assert.deepEqual(pub[0].body, { widget_token: "pub_test", conversation_id: "conv1", platform: "tizen", app_id: "com.example.tv" });
  assert.equal(s.tts()[0].auth, "Bearer oryk_cs_pub1");
  assert.equal(s.tts()[0].body.platform, "tizen");
});

await test("the configuration: the tv block, the rules and the English fallback for a missing text", async () => {
  const c = parseConfig({ name: "X", tv: { locale: "pt-PT", voice_rev: "r9", texts: { close: "Fechar" }, suggestions: [" A ", ""], actions: [{ kind: "message", label: "L", message: "M" }, { kind: "message", label: "no message" }, { kind: "zzz", label: "x" }], rules: { presenter_max_chars: 10, speak_replies: false } } }, "pt-PT");
  assert.equal(c.locale, "pt-PT");
  assert.equal(c.voiceRev, "r9");
  assert.equal(c.presenterName, "X");
  assert.deepEqual(c.suggestions, ["A"]);
  assert.equal(c.actions.length, 1);
  assert.equal(c.rules.presenterMaxChars, 600, "below 40 is ignored");
  assert.equal(c.rules.speakReplies, false);
  assert.equal(c.texts.get("close"), "Fechar");
  assert.equal(c.texts.get("pair_step_code", { url: "o.com/tv", code: "K7Q2MZ" }), "Or open o.com/tv and type K7Q2MZ");
  assert.equal(parseConfig({ name: "Y" }, "es-ES").fromServer, false);
});

await test("text: sentences without regex lookbehind, pieces and subtitle lines", async () => {
  assert.deepEqual(sentences("Olá!  Tudo bem? Sim… ok"), ["Olá!", "Tudo bem?", "Sim…", "ok"]);
  assert.deepEqual(splitForSpeech("abc", 600), ["abc"]);
  const long = "Uma frase com várias palavras, e uma vírgula a meio, que é bastante comprida para cortar.";
  subtitleLines(long, 40).forEach((l) => assert.ok(l.length <= 40, l));
  assert.equal(normalizeLocale("pt_br"), "pt-BR");
  assert.equal(normalizeLocale("zh-hant-tw"), "zh-Hant-TW");
  assert.equal(chatLang("pt-BR"), "br");
  assert.equal(chatLang("pt-PT"), "pt");
  assert.equal(chatLang("es-419"), "es");
});

await test("the phone events page: next follows the newest event", async () => {
  const p = parsePhoneEventsPage({ state: "paired", next: 1, events: [{ seq: 3, type: "text", text: "Oi" }, { seq: 2, type: "weird" }], phone: true }, 0);
  assert.equal(p.next, 3);
  assert.equal(p.events[0].type, "text");
  assert.equal(p.events[1].type, "unknown");
  assert.equal(p.phoneConnected, true);
});

await test("the phone voice on the simulated backend: QR, connected, text, the phone leaves, stop ends it", async () => {
  const fake = new OryksaTvFakeBackend();
  const tv = new OryksaTv({ backend: fake, locale: "pt-PT", audioPlayer: new FakePlayer() });
  const pv = tv.phoneVoice;
  pv.pollWaitSec = 1;
  const heard = [];
  pv.onText = (t) => heard.push(t);
  await pv.start();
  assert.equal(pv.state, OryksaPhoneVoiceState.waiting);
  assert.equal(pv.pairing.code, "K7Q2MZ");
  fake.phoneConnects();
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(pv.state, OryksaPhoneVoiceState.paired);
  fake.phoneSays("Como funciona?");
  await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(heard, ["Como funciona?"]);
  assert.equal(pv.lastText, "Como funciona?");
  fake.phoneLeaves();
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(pv.state, OryksaPhoneVoiceState.phoneLeft);
  await pv.stop();
  assert.equal(pv.state, OryksaPhoneVoiceState.idle);
  assert.deepEqual(fake.unpaired, [OryksaTvFakeBackend.pairIdOf(1)]);
});

await test("an expired code ends the wait; restart gives a new code and ends only the old pairing", async () => {
  const fake = new OryksaTvFakeBackend();
  const tv = new OryksaTv({ backend: fake, locale: "pt-PT", audioPlayer: new FakePlayer() });
  const pv = tv.phoneVoice;
  pv.pollWaitSec = 1;
  await pv.start();
  fake.expire();
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(pv.state, OryksaPhoneVoiceState.expired);
  assert.equal(pv.isActive, false);
  await pv.restart();
  assert.equal(pv.state, OryksaPhoneVoiceState.waiting);
  assert.equal(pv.pairing.code, "H4PRWX");
  await new Promise((ok) => setTimeout(ok, 30));
  assert.equal(pv.state, OryksaPhoneVoiceState.waiting, "the end of the old pairing did not close the new one");
  await pv.stop();
  assert.deepEqual(fake.unpaired, [OryksaTvFakeBackend.pairIdOf(1), OryksaTvFakeBackend.pairIdOf(2)]);
});

await test("the remote's Back key on every TV: Tizen 10009, webOS 461, Escape; Backspace only outside a text field", async () => {
  assert.ok(isBackKey({ keyCode: 10009 }));
  assert.ok(isBackKey({ keyCode: 461 }));
  assert.ok(isBackKey({ keyCode: 27 }));
  assert.ok(isBackKey({ keyCode: 8, target: { tagName: "DIV" } }));
  assert.ok(!isBackKey({ keyCode: 8, target: { tagName: "INPUT", type: "text" } }));
  assert.ok(!isBackKey({ keyCode: 13 }));
});

console.log("tv: all " + passed + " tests passed");
