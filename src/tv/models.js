// The data of the ORYKSA TV pieces: what the server sends (GET /v1/client/agent?locale=, block `tv`; the phone
// pairing and its events) and the values sent as `platform`. The same model as the Flutter and Android TV SDKs.
// Written for TV web engines from 2018 (Chromium 53/56): no Object.entries, no padStart, no regex lookbehind.

/** The TV the app runs on, sent as `platform` (the business's reports say "in your app (LG TV)"). */
export const OryksaTvPlatform = Object.freeze({
  tizen: "tizen",
  webos: "webos",
  vidaa: "vidaa",
  androidTv: "android_tv",
  fireTv: "fire_tv",
  tvos: "tvos",
  roku: "roku",
  web: "web",
});

/** Normalises a locale (`pt_BR`, `pt-br`, `PT-BR`) to `pt-BR`. Empty stays empty. */
export function normalizeLocale(raw) {
  const p = String(raw == null ? "" : raw).trim().replace(/_/g, "-").split("-").filter((s) => s.length > 0);
  if (!p.length) return "";
  const out = [p[0].toLowerCase()];
  for (let i = 1; i < p.length; i++) {
    const s = p[i];
    out.push(s.length === 4 ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s.toUpperCase());
  }
  return out.join("-");
}

/** The language code the chat endpoint takes: `pt-BR` is `br`, any other Portuguese is `pt`, the rest the language. */
export function chatLang(locale) {
  const l = normalizeLocale(locale);
  if (!l) return "";
  const lang = l.split("-")[0];
  if (lang === "pt") return l === "pt-BR" ? "br" : "pt";
  return lang;
}

/** The locale of the device (navigator.language), normalised; "en-US" when the engine does not say. */
export function deviceLocale() {
  const n = typeof navigator !== "undefined" ? navigator : null;
  const l = n && (n.language || (n.languages && n.languages[0]) || n.userLanguage);
  return normalizeLocale(l || "en-US") || "en-US";
}

/** Short English texts used only when the server does not send a key (older servers). */
export const FALLBACK_TEXTS = Object.freeze({
  assistant_title: "Ask the AI",
  assistant_hint: "Pick a question or talk on your phone",
  you: "You",
  thinking: "Thinking…",
  pair_title: "Talk on your phone",
  pair_step_scan: "Point your phone camera at the code",
  pair_step_code: "Or open {url} and type {code}",
  pair_waiting: "Waiting for the phone…",
  pair_connected: "Phone connected",
  pair_expired: "The code expired",
  listening: "Listening…",
  phone_left: "The phone disconnected",
  open_on_phone: "Open on your phone",
  retry: "Try again",
  close: "Close",
  error: "Something went wrong. Try again.",
  type_message: "Type a message",
  send: "Send",
});

const warned = {};

/** The texts of the TV pieces, from the server, already in the locale the server chose. */
export class OryksaTvTexts {
  constructor(values) {
    this.values = values && typeof values === "object" ? values : {};
  }

  /** The text for `key`, with `{name}` placeholders replaced by `vars`. A missing key uses the English fallback. */
  get(key, vars) {
    let s = this.values[key];
    if (typeof s !== "string" || !s.trim()) {
      if (!warned[key]) {
        warned[key] = true;
        if (typeof console !== "undefined") console.warn('ORYKSA TV: the server sent no text for "' + key + '"; using the English fallback.');
      }
      s = FALLBACK_TEXTS[key] || key;
    }
    if (vars) {
      Object.keys(vars).forEach((k) => {
        s = s.split("{" + k + "}").join(String(vars[k]));
      });
    }
    return s;
  }
}

/** Rules of the TV pieces (`tv.rules`). */
export function parseRules(j) {
  const r = j && typeof j === "object" ? j : {};
  const max = typeof r.presenter_max_chars === "number" ? Math.floor(r.presenter_max_chars) : null;
  return {
    phoneVoice: r.phone_voice !== false,
    tvMic: r.tv_mic === "off" ? "off" : "auto",
    speakReplies: r.speak_replies !== false,
    presenterMaxChars: max != null && max >= 40 ? max : 600,
  };
}

/** A button of the assistant panel (`tv.actions`): { id, kind: "message" | "phone_voice" | "close", label, message }. */
export function parseAction(j) {
  if (!j || typeof j !== "object") return null;
  const label = String(j.label == null ? "" : j.label).trim();
  if (!label) return null;
  const kind = j.kind === "message" || j.kind === "phone_voice" || j.kind === "close" ? j.kind : null;
  if (!kind) return null;
  const message = j.message == null ? null : String(j.message).trim();
  if (kind === "message" && !message) return null;
  return { id: String(j.id == null ? label : j.id), kind, label, message };
}

/** Default photo of the AI when the server sends none. */
export const DEFAULT_AVATAR = "https://oryksa.com/assets/img/avatar_official_oryksa.png";

/** Reads the answer of GET /v1/client/agent?locale=... Without a `tv` block (older servers) fromServer is false. */
export function parseConfig(j, requestedLocale) {
  const a = j && typeof j === "object" ? j : {};
  const tv = a.tv && typeof a.tv === "object" ? a.tv : null;
  const t = tv || {};
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const presenter = t.presenter && typeof t.presenter === "object" ? t.presenter : {};
  const texts = {};
  if (t.texts && typeof t.texts === "object") Object.keys(t.texts).forEach((k) => { texts[k] = String(t.texts[k]); });
  const suggestions = Array.isArray(t.suggestions) ? t.suggestions.map((s) => String(s).trim()).filter((s) => s) : [];
  const actions = Array.isArray(t.actions) ? t.actions.map(parseAction).filter((x) => x) : [];
  if (!tv && typeof console !== "undefined") console.warn('ORYKSA TV: the server sent no "tv" block in /client/agent; using the English fallback.');
  return {
    locale: text(t.locale) || normalizeLocale(requestedLocale),
    voiceRev: text(t.voice_rev),
    presenterName: text(presenter.name) || text(a.name) || "ORYKSA",
    presenterAvatar: text(presenter.avatar) || text(a.avatar) || DEFAULT_AVATAR,
    texts: new OryksaTvTexts(texts),
    suggestions,
    actions,
    rules: parseRules(t.rules),
    fromServer: !!tv,
  };
}

/** The configuration used when the server cannot be reached: the English fallback texts. */
export function fallbackConfig(locale) {
  return {
    locale: normalizeLocale(locale), voiceRev: null, presenterName: "ORYKSA", presenterAvatar: DEFAULT_AVATAR,
    texts: new OryksaTvTexts({}), suggestions: [], actions: [], rules: parseRules(null), fromServer: false,
  };
}

/** Reads the answer of POST /v1/client/tv/pair: { pairId, code, url, shortUrl, qrPngUrl, expiresInMs, expiresAt }. */
export function parsePairing(j, now) {
  const a = j && typeof j === "object" ? j : {};
  const pairId = String(a.pair_id == null ? "" : a.pair_id);
  const code = String(a.code == null ? "" : a.code);
  if (!pairId || !code) throw new Error("The pairing has no pair_id or code.");
  const url = String(a.url == null ? "" : a.url);
  const secs = typeof a.expires_in === "number" ? a.expires_in : 300;
  const created = typeof now === "number" ? now : Date.now();
  return {
    pairId, code, url,
    shortUrl: String(a.short_url == null ? url : a.short_url),
    qrPngUrl: String(a.qr_png_url == null ? "" : a.qr_png_url),
    expiresInMs: secs * 1000,
    expiresAt: created + secs * 1000,
  };
}

const EVENT_TYPES = { paired: 1, listening: 1, stopped: 1, text: 1, phone_left: 1, expired: 1, closed: 1 };

/** One phone event: { seq, type ("paired" | "listening" | "stopped" | "text" | "phone_left" | "expired" | "closed" | "unknown"), text, lang, isFinal }. */
export function parsePhoneEvent(j) {
  const a = j && typeof j === "object" ? j : {};
  const type = EVENT_TYPES[a.type] ? a.type : "unknown";
  return {
    seq: typeof a.seq === "number" ? Math.floor(a.seq) : 0,
    type,
    text: a.text == null ? null : String(a.text),
    lang: a.lang == null ? null : String(a.lang),
    isFinal: a.final !== false,
  };
}

/** One answer of the events long-poll: { state, next, events, phoneConnected }. */
export function parsePhoneEventsPage(j, after) {
  const a = j && typeof j === "object" ? j : {};
  const events = Array.isArray(a.events) ? a.events.filter((e) => e && typeof e === "object").map(parsePhoneEvent) : [];
  let next = typeof a.next === "number" ? Math.floor(a.next) : (after || 0);
  events.forEach((e) => { if (e.seq > next) next = e.seq; });
  return {
    state: String(a.state == null ? "waiting" : a.state),
    next,
    events,
    phoneConnected: typeof a.phone === "boolean" ? a.phone : null,
  };
}
