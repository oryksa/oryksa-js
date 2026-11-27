// What the TV pieces need from ORYKSA. The real backend is OryksaTvClientBackend (the ORYKSA API through an
// OryksaClient); tests and demos use OryksaTvFakeBackend. Your app never changes when one is swapped for the other.
// A backend has: platform, config(locale), speak(text, opts), chat(message, opts), ai(opts), pair(locale),
// phoneEvents(pairId, opts), unpair(pairId).

import { OryksaError } from "../index.js";
import { normalizeLocale, chatLang, parseConfig, parsePairing, parsePhoneEventsPage } from "./models.js";

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** The ORYKSA API through an OryksaClient (its session token, its `platform`). */
export class OryksaTvClientBackend {
  constructor(client) {
    if (!client) throw new Error("OryksaTvClientBackend needs an OryksaClient.");
    this.client = client;
  }

  get platform() { return this.client.platform || "web"; }

  /** GET /v1/client/agent?locale=: the TV configuration (block `tv`), in the locale the server chose. */
  async config(locale) {
    const l = normalizeLocale(locale);
    const j = await this.client.request("GET", "/client/agent" + (l ? "?locale=" + encodeURIComponent(l) : ""));
    return parseConfig(j, l);
  }

  /**
   * POST /v1/client/tts: the presenter's line, charged each time by the ORYKSA interaction cost table (a spoken line
   * at the voice price, a subtitles-only line at the text price; the exact number comes in the
   * X-ORYKSA-Interactions-Spent header). opts: { locale, whisper, voice (false: subtitles only), cachedRev (the device
   * already has this line with that voice revision: the server only charges it and sends no voice) }.
   * Resolves { bytes, locale, voiceRev, voiceStatus, interactionsSpent } (bytes may be empty), or null when the server
   * has no voice for it (voice_unavailable). Throws on other errors.
   */
  async speak(text, opts) {
    const o = opts || {};
    const l = normalizeLocale(o.locale);
    const body = { text: String(text), purpose: "presenter", platform: this.platform };
    if (l) body.locale = l;
    if (o.whisper) body.whisper = true;
    // Subtitles only: the server charges the line and sends no voice.
    if (o.voice === false) body.voice = false;
    // The device has this line with this voice: the server charges it and need not make the voice again.
    if (o.voice !== false && o.cachedRev) { body.cached = true; body.voice_rev = String(o.cachedRev); }
    let a;
    try {
      a = await this.client.requestAudio("/client/tts", body);
    } catch (e) {
      if (e instanceof OryksaError && e.code === "voice_unavailable") return null;
      throw e;
    }
    const spent = parseInt(a.header("x-oryksa-interactions-spent") || "", 10);
    return {
      bytes: a.bytes,
      locale: a.header("x-oryksa-locale") || l,
      voiceRev: a.header("x-oryksa-voice-rev") || null,
      voiceStatus: a.header("x-oryksa-voice-status") || null,
      interactionsSpent: isNaN(spent) ? null : spent,
    };
  }

  /**
   * Sends a message to the AI and waits for the reply (the assistant panel). opts: { locale, voice, appContext,
   * maxWaitMs }. Resolves { status, reply, speech, conversationId }.
   */
  async chat(message, opts) {
    const o = opts || {};
    const lang = chatLang(o.locale);
    const r = (await this.client.send(message, { lang: lang || undefined, voice: !!o.voice, appContext: o.appContext })) || {};
    const out = { status: r.status || "replied", reply: r.reply == null ? null : String(r.reply), speech: r.speech == null ? null : String(r.speech), conversationId: r.conversation_id || null };
    if (out.status !== "pending") return out;
    const end = Date.now() + (o.maxWaitMs || 40000);
    while (Date.now() < end) {
      await sleep(500);
      const h = await this.client.messages();
      const list = (h && (h.data || h.messages)) || (Array.isArray(h) ? h : []);
      const last = list.length ? list[list.length - 1] : null;
      if (last && last.role === "assistant") return { status: "replied", reply: String(last.content || ""), speech: null, conversationId: out.conversationId };
    }
    return out;
  }

  /** An AI task of your app (client.ai), counted as ORYKSA interactions. */
  ai(opts) { return this.client.ai(opts); }

  /** POST /v1/client/tv/pair: the QR and the code to show. */
  async pair(locale) {
    const l = normalizeLocale(locale);
    const body = { platform: this.platform };
    if (l) body.locale = l;
    return parsePairing(await this.client.request("POST", "/client/tv/pair", body));
  }

  /** GET /v1/client/tv/pair/{id}/events: waits up to waitSec (1 to 30) for events newer than `after` (long-poll). */
  async phoneEvents(pairId, opts) {
    const o = opts || {};
    const after = o.after || 0;
    let secs = o.waitSec == null ? 25 : o.waitSec;
    // The server holds the request for up to `wait`: keep it well under the client's time limit too.
    const limit = Math.floor((this.client._timeout || 60000) / 1000) - 5;
    if (secs > limit) secs = limit;
    if (secs > 30) secs = 30;
    if (secs < 1) secs = 1;
    const j = await this.client.request("GET", "/client/tv/pair/" + encodeURIComponent(pairId) + "/events?after=" + after + "&wait=" + secs);
    return parsePhoneEventsPage(j, after);
  }

  /** DELETE /v1/client/tv/pair/{id}: ends the pairing. */
  async unpair(pairId) {
    await this.client.request("DELETE", "/client/tv/pair/" + encodeURIComponent(pairId));
  }
}

const CODES = ["K7Q2MZ", "H4PRWX", "T9GBNE", "D3VJSL"];

// The simulated texts (as the server sends them): pt-PT and pt-BR with no word of the other variant.
const SAMPLE_TEXTS = {
  en: { assistant_title: "(simulated) Talk to ORYKSA" },
  "pt-PT": {
    assistant_title: "(simulado) Fala com a ORYKSA", assistant_hint: "Escolhe uma pergunta ou fala pelo telemóvel", you: "Tu",
    thinking: "A pensar…", pair_title: "Fala pelo telemóvel", pair_step_scan: "Aponta a câmara do telemóvel para o código",
    pair_step_code: "Ou abre {url} e escreve {code}", pair_waiting: "À espera do telemóvel…", pair_connected: "Telemóvel ligado",
    pair_expired: "O código expirou", listening: "A ouvir…", phone_left: "O telemóvel desligou-se", open_on_phone: "Abre no telemóvel",
    retry: "Tentar de novo", close: "Fechar", error: "Não deu. Tenta de novo.", type_message: "Escreve uma mensagem", send: "Enviar",
  },
  "pt-BR": {
    assistant_title: "(simulado) Fale com a ORYKSA", assistant_hint: "Escolha uma pergunta ou fale pelo celular", you: "Você",
    thinking: "Pensando…", pair_title: "Fale pelo celular", pair_step_scan: "Aponte a câmera do celular para o código",
    pair_step_code: "Ou abra {url} e digite {code}", pair_waiting: "Esperando o celular…", pair_connected: "Celular conectado",
    pair_expired: "O código expirou", listening: "Ouvindo…", phone_left: "O celular desconectou", open_on_phone: "Abra no celular",
    retry: "Tentar de novo", close: "Fechar", error: "Não deu certo. Tente de novo.", type_message: "Digitar uma mensagem", send: "Enviar",
  },
};

/**
 * A simulated backend for tests and demos: nothing it shows proves the ORYKSA server. opts: { voice (a function
 * (text, locale) => Uint8Array of MP3, or null for subtitles only), delayMs, locales }.
 */
export class OryksaTvFakeBackend {
  constructor(opts) {
    const o = opts || {};
    this.voice = typeof o.voice === "function" ? o.voice : null;
    this.delayMs = o.delayMs || 0;
    this.platform = o.platform || "web";
    this.locales = o.locales || ["pt-BR", "pt-PT", "es-ES", "es-419", "fr-FR", "de-DE", "en-US", "en-GB"];
    /** Calls to speak (each one is charged on the real server). */
    this.speakCalls = 0;
    /** Each speak request: { text, voice, cachedRev }. */
    this.speakRequests = [];
    this.chatCalls = 0;
    this.aiCalls = 0;
    /** Pairings ended with unpair. */
    this.unpaired = [];
    this._pairs = 0;
    this._pairId = null;
    this._seq = 0;
    this._state = "waiting";
    this._phone = false;
    this._events = [];
    this._wake = [];
  }

  static pairIdOf(n) { return "tvp_" + (0x5e1000000000 + n).toString(16); }

  _wait() { return this.delayMs ? sleep(this.delayMs) : Promise.resolve(); }

  resolveLocale(locale) {
    const l = normalizeLocale(locale);
    if (this.locales.indexOf(l) >= 0) return l;
    const lang = l.split("-")[0];
    for (let i = 0; i < this.locales.length; i++) if (this.locales[i].split("-")[0] === lang) return this.locales[i];
    return "en-US";
  }

  async config(locale) {
    await this._wait();
    const l = this.resolveLocale(locale);
    const sugg = l === "pt-BR" ? ["Como funciona?", "O que você pode fazer?"]
      : l === "pt-PT" ? ["Como funciona?", "O que podes fazer?"]
      : ["How does it work?", "What can you do?"];
    const phone = l === "pt-BR" ? "Falar pelo celular" : l === "pt-PT" ? "Falar pelo telemóvel" : "Talk on the phone";
    return parseConfig({
      name: "ORYKSA",
      tv: {
        locale: l, voice_rev: "sim-1",
        presenter: { name: "ORYKSA" },
        texts: SAMPLE_TEXTS[l] || SAMPLE_TEXTS.en,
        suggestions: sugg,
        actions: [{ id: "phone", kind: "phone_voice", label: phone }],
        rules: { phone_voice: true, speak_replies: true, presenter_max_chars: 600 },
      },
    }, l);
  }

  async speak(text, opts) {
    const o = opts || {};
    this.speakCalls++;
    this.speakRequests.push({ text: String(text), voice: o.voice !== false, cachedRev: o.cachedRev || null });
    await this._wait();
    const l = this.resolveLocale(o.locale);
    // As the server should: every line is charged (1 here); with no voice wanted, a line the device already has
    // (same revision) or no voice for the locale, it only charges it and sends no voice.
    const none = { bytes: new Uint8Array(0), locale: l, voiceRev: "sim-1", voiceStatus: "captions", interactionsSpent: 1 };
    if (o.voice === false) return none;
    if (o.cachedRev === "sim-1") return { bytes: new Uint8Array(0), locale: l, voiceRev: "sim-1", voiceStatus: "cached", interactionsSpent: 1 };
    const b = this.voice ? this.voice(String(text), l) : null;
    if (!b || !b.length) return { bytes: new Uint8Array(0), locale: l, voiceRev: "sim-1", voiceStatus: "unavailable", interactionsSpent: 1 };
    return { bytes: b, locale: l, voiceRev: "sim-1", voiceStatus: null, interactionsSpent: 1 };
  }

  async chat(message) {
    this.chatCalls++;
    await this._wait();
    return { status: "replied", reply: "(simulated) " + message, speech: "(simulated) " + message, conversationId: "sim" };
  }

  async ai(opts) {
    this.aiCalls++;
    await this._wait();
    const o = opts || {};
    return { text: ("(simulated) " + (o.input || o.instructions || "")).trim(), json: null, interactionsSpent: 1, interactionsRemaining: null };
  }

  async pair() {
    await this._wait();
    this._pairs++;
    this._pairId = OryksaTvFakeBackend.pairIdOf(this._pairs);
    this._seq = 0;
    this._state = "waiting";
    this._phone = false;
    this._events = [];
    const code = CODES[(this._pairs - 1) % CODES.length];
    return parsePairing({ pair_id: this._pairId, code, url: "https://oryksa.com/tv?c=" + code, short_url: "oryksa.com/tv", qr_png_url: "", expires_in: 300 });
  }

  _push(type, text, newState) {
    this._events.push({ seq: ++this._seq, type, text: text == null ? undefined : text, lang: text == null ? undefined : "pt-PT" });
    if (newState) this._state = newState;
    if (type === "paired") this._phone = true;
    if (type === "phone_left" || type === "closed") this._phone = false;
    const w = this._wake;
    this._wake = [];
    w.forEach((f) => f());
  }

  /** The phone opened the page. */
  phoneConnects() { this._push("paired", null, "paired"); }
  /** The person said `text` on the phone (a `listening` then a `text` event). */
  phoneSays(text) { this._push("listening"); this._push("text", text); }
  /** The phone closed the page. */
  phoneLeaves() { this._push("phone_left"); }
  /** The code expired. */
  expire() { this._push("expired", null, "expired"); }

  async phoneEvents(pairId, opts) {
    const o = opts || {};
    const after = o.after || 0;
    if (pairId !== this._pairId) return parsePhoneEventsPage({ state: "closed", next: after }, after);
    const ended = this._state === "expired" || this._state === "closed";
    if (ended && after >= this._seq) throw new OryksaError(410, "pair_expired", "The pairing has ended.");
    const page = () => {
      const fresh = this._events.filter((e) => e.seq > after);
      return parsePhoneEventsPage({ state: this._state, next: fresh.length ? fresh[fresh.length - 1].seq : after, events: fresh, phone: this._phone }, after);
    };
    if (this._events.some((e) => e.seq > after) || ended) return page();
    const waitMs = Math.max(0, Math.min(30, o.waitSec == null ? 25 : o.waitSec)) * 1000;
    await new Promise((ok) => {
      const t = setTimeout(ok, waitMs);
      this._wake.push(() => { clearTimeout(t); ok(); });
    });
    return page();
  }

  async unpair(pairId) {
    this.unpaired.push(pairId);
    // Only the pairing it names (a new one made meanwhile is never closed).
    if (pairId === this._pairId) this._push("closed", null, "closed");
  }
}
