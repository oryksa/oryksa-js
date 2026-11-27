// The ORYKSA TV pieces of one app: the configuration from the server, the presenter and the phone voice.
// The presenter: the AI speaks on screen with the voice of the locale (from the server, never in the code) and big
// subtitles. Every line she says, or only shows, is charged each time by the ORYKSA interaction cost table (per piece
// of up to 600 characters), a repeated line too: a spoken line at the voice price, a subtitles-only line at the text
// price; the exact number comes in the X-ORYKSA-Interactions-Spent header. The line appears only once the server
// has counted it. Lines already said are kept on the device, so the server does not have to make the voice again.

import { OryksaError, OryksaClient } from "../index.js";
import { OryksaTvClientBackend } from "./backend.js";
import { normalizeLocale, deviceLocale, fallbackConfig } from "./models.js";
import { splitForSpeech, subtitleLines, readingTimeMs } from "./text.js";
import { OryksaPhoneVoice } from "./phone.js";
import { detectPlatform } from "./platform.js";

/** A tiny listener list: on(fn) returns the function that removes it. */
export class Emitter {
  constructor() { this._fns = []; }
  on(fn) {
    this._fns.push(fn);
    return () => { const i = this._fns.indexOf(fn); if (i >= 0) this._fns.splice(i, 1); };
  }
  emit(v) {
    this._fns.slice().forEach((fn) => {
      try { fn(v); } catch (e) { if (typeof console !== "undefined") console.error(e); }
    });
  }
}

/* ------------------------------------------------------------------ Voice cache */

/** Keeps the voices in memory (the last 30). */
export class OryksaTvMemoryCache {
  constructor(max) { this.max = max || 30; this._map = new Map(); }
  async get(key) { return this._map.has(key) ? this._map.get(key) : null; }
  async put(key, bytes) {
    if (this._map.has(key)) this._map.delete(key);
    while (this._map.size >= this.max) this._map.delete(this._map.keys().next().value);
    this._map.set(key, bytes);
  }
}

/**
 * Keeps the voices on the device (IndexedDB), and in memory when IndexedDB is missing or fails: lines already said
 * play again from the device. Never throws.
 */
export class OryksaTvDeviceCache {
  constructor(opts) {
    const o = opts || {};
    this._mem = new OryksaTvMemoryCache(o.memory || 30);
    this._max = o.max || 200;
    this._db = null;
    this._opening = null;
  }

  _open() {
    if (this._opening) return this._opening;
    const idb = typeof indexedDB !== "undefined" ? indexedDB : null;
    if (!idb) { this._opening = Promise.resolve(null); return this._opening; }
    this._opening = new Promise((ok) => {
      try {
        const req = idb.open("oryksa_tv_voice", 1);
        req.onupgradeneeded = () => { try { req.result.createObjectStore("voice"); } catch (_) {} };
        req.onsuccess = () => ok(req.result);
        req.onerror = () => ok(null);
        req.onblocked = () => ok(null);
      } catch (_) { ok(null); }
    });
    return this._opening;
  }

  async get(key) {
    const m = await this._mem.get(key);
    if (m) return m;
    const db = await this._open();
    if (!db) return null;
    return new Promise((ok) => {
      try {
        const r = db.transaction("voice", "readonly").objectStore("voice").get(key);
        r.onsuccess = () => {
          const v = r.result;
          ok(v && v.bytes ? new Uint8Array(v.bytes) : null);
        };
        r.onerror = () => ok(null);
      } catch (_) { ok(null); }
    });
  }

  async put(key, bytes) {
    await this._mem.put(key, bytes);
    const db = await this._open();
    if (!db) return;
    await new Promise((ok) => {
      try {
        const tx = db.transaction("voice", "readwrite");
        const st = tx.objectStore("voice");
        st.put({ bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), at: Date.now() }, key);
        // Keeps the newest lines only.
        const c = st.count();
        c.onsuccess = () => {
          if (c.result <= this._max) return;
          const cur = st.openCursor();
          let left = c.result - this._max;
          cur.onsuccess = () => {
            const k = cur.result;
            if (!k || left <= 0) return;
            k.delete(); left--; k.continue();
          };
        };
        tx.oncomplete = () => ok();
        tx.onerror = () => ok();
        tx.onabort = () => ok();
      } catch (_) { ok(); }
    });
  }
}

/* ------------------------------------------------------------------ Audio */

/**
 * Plays the presenter's MP3 with ONE <audio> element (LG asks for one per app). load({ bytes }) resolves the length
 * in ms (or null), play() resolves when she ends or is stopped, stop() stops now.
 */
export class OryksaTvHtmlAudioPlayer {
  constructor() {
    this._el = null;
    this._url = null;
    this._done = null;
  }

  _audio() {
    if (!this._el) {
      this._el = document.createElement("audio");
      this._el.preload = "auto";
      this._el.setAttribute("data-oryksa-tv", "voice");
      // In the page but hidden: one element for the whole app, easy to find when debugging on a TV.
      this._el.style.display = "none";
      (document.body || document.documentElement).appendChild(this._el);
    }
    return this._el;
  }

  load(src) {
    const a = this._audio();
    this._release();
    const blob = new Blob([src.bytes], { type: "audio/mpeg" });
    this._url = URL.createObjectURL(blob);
    return new Promise((ok, fail) => {
      let settled = false;
      const end = (v, err) => {
        if (settled) return;
        settled = true;
        a.removeEventListener("loadedmetadata", onMeta);
        a.removeEventListener("error", onErr);
        clearTimeout(t);
        if (err) fail(err); else ok(v);
      };
      const onMeta = () => end(isFinite(a.duration) && a.duration > 0 ? Math.round(a.duration * 1000) : null);
      const onErr = () => end(null, new Error("The voice could not be loaded."));
      const t = setTimeout(() => end(null), 4000);
      a.addEventListener("loadedmetadata", onMeta);
      a.addEventListener("error", onErr);
      a.src = this._url;
      a.load();
    });
  }

  play() {
    const a = this._audio();
    return new Promise((ok, fail) => {
      const finish = (err) => {
        a.removeEventListener("ended", onEnd);
        a.removeEventListener("error", onErr);
        this._done = null;
        if (err) fail(err); else ok();
      };
      const onEnd = () => finish();
      const onErr = () => finish(new Error("The voice could not be played."));
      this._done = () => finish();
      a.addEventListener("ended", onEnd);
      a.addEventListener("error", onErr);
      let p;
      try { p = a.play(); } catch (e) { finish(e); return; }
      if (p && typeof p.then === "function") p.then(null, (e) => finish(e));
    });
  }

  stop() {
    if (this._el) { try { this._el.pause(); } catch (_) {} }
    if (this._done) this._done();
  }

  _release() {
    if (this._url) { try { URL.revokeObjectURL(this._url); } catch (_) {} this._url = null; }
  }

  dispose() {
    this.stop();
    this._release();
    if (this._el) {
      this._el.removeAttribute("src");
      if (this._el.parentNode) this._el.parentNode.removeChild(this._el);
      this._el = null;
    }
  }
}

/* ------------------------------------------------------------------ OryksaTv */

/**
 * The ORYKSA TV pieces of one app. Create one and keep it while the app runs.
 * opts: { client (an OryksaClient) or backend, locale (BCP-47, default the device's), audioPlayer, cache }.
 */
export class OryksaTv {
  constructor(opts) {
    const o = opts || {};
    if (!o.backend && !o.client) throw new Error("OryksaTv needs { client } (an OryksaClient) or { backend }.");
    this.backend = o.backend || new OryksaTvClientBackend(o.client);
    this._locale = normalizeLocale(o.locale || deviceLocale());
    this._config = null;
    this._configFor = null;
    this._configAt = 0;
    this._current = null;
    this._disposed = false;
    this.changes = new Emitter();
    /** How long the configuration is kept before it is read again (10 minutes). */
    this.configTtlMs = 10 * 60 * 1000;
    this.presenter = new OryksaPresenter(this, { player: o.audioPlayer, cache: o.cache });
    this.phoneVoice = new OryksaPhoneVoice(this);
  }

  /**
   * A client on the business's PUBLIC chat token, for TV apps without a server of their own. platform: detected
   * (tizen, webos, vidaa) when not given. appId: your app's id, sent as `app_id`.
   */
  static publicClient(opts) {
    const o = opts || {};
    return OryksaClient.public({
      chatToken: o.chatToken, conversationId: o.conversationId, customerName: o.customerName,
      platform: o.platform || detectPlatform(), appId: o.appId, baseUrl: o.baseUrl, fetch: o.fetch, timeoutMs: o.timeoutMs,
    });
  }

  /** The language of the app screen (BCP-47). */
  get locale() { return this._locale; }

  /** Changes the language: the configuration is read again in the new one. */
  setLocale(value) {
    const l = normalizeLocale(value);
    if (l === this._locale) return;
    this._locale = l;
    this._config = null;
    this._current = null;
    if (!this._disposed) this.changes.emit({ type: "locale", locale: l });
  }

  /** The last configuration read from the server, or null before the first one. */
  get currentConfig() { return this._current; }

  /** The TV configuration for the locale, kept for 10 minutes (refresh: read it again now). */
  config(opts) {
    const l = this._locale;
    const fresh = Date.now() - this._configAt < this.configTtlMs;
    if (!(opts && opts.refresh) && fresh && this._config && this._configFor === l) return this._config;
    this._configFor = l;
    this._configAt = Date.now();
    this._config = this._load(l);
    return this._config;
  }

  /** The configuration is read again on the next use. */
  markConfigStale() { this._configAt = 0; }

  async _load(l) {
    try {
      const c = await this.backend.config(l);
      if (this._configFor === l && !this._disposed) {
        this._current = c;
        this.changes.emit({ type: "config", config: c });
      }
      return c;
    } catch (e) {
      if (this._configFor === l) this._config = null;
      throw e;
    }
  }

  /** Like config(), but when the server cannot be reached returns the English fallback (the pieces keep working). */
  async configOrFallback() {
    try {
      return await this.config();
    } catch (e) {
      if (typeof console !== "undefined") console.warn("ORYKSA TV: could not read the configuration (" + ((e && e.message) || e) + "); using the fallback.");
      return fallbackConfig(this._locale);
    }
  }

  dispose() {
    this._disposed = true;
    this.presenter.dispose();
    this.phoneVoice.dispose();
  }
}

/* ------------------------------------------------------------------ Presenter */

/** The presenter's phases. */
export const OryksaPresenterPhase = Object.freeze({ idle: "idle", preparing: "preparing", speaking: "speaking" });

/** The presenter. Get it from tv.presenter and show it with mountPresenter(tv). */
export class OryksaPresenter {
  constructor(tv, opts) {
    const o = opts || {};
    this.tv = tv;
    this._player = o.player || null;
    this._cache = o.cache || new OryksaTvDeviceCache();
    this.changes = new Emitter();
    /** Called when she starts speaking (lower your music or video). */
    this.onStart = null;
    /** Called when she stops speaking. */
    this.onEnd = null;
    /** Called with errors (network, no interactions left, a line the server did not count: it is not shown). */
    this.onError = null;
    /** How long a subtitle stays on screen with no voice. */
    this.readingTimeMs = readingTimeMs;
    this._phase = OryksaPresenterPhase.idle;
    this._line = "";
    this._text = "";
    this._turn = 0;
    this._disposed = false;
    this._sleeps = [];
    this._timers = [];
    // The voice revision the server sent for each locale (X-ORYKSA-Voice-Rev), for the cache when the configuration
    // has none.
    this._revByLocale = {};
  }

  get phase() { return this._phase; }
  /** True while she speaks or prepares to. */
  get isBusy() { return this._phase !== OryksaPresenterPhase.idle; }
  /** The subtitle on screen now. */
  get line() { return this._line; }
  /** The whole text she is saying. */
  get text() { return this._text; }

  _playerOrDefault() {
    if (!this._player) this._player = new OryksaTvHtmlAudioPlayer();
    return this._player;
  }

  _notify() { if (!this._disposed) this.changes.emit({ phase: this._phase, line: this._line, text: this._text }); }

  _error(e) {
    if (this.onError) { try { this.onError(e); } catch (_) {} }
  }

  /**
   * Says `text` (written by your app) in the locale of the TV pieces, with subtitles. Resolves when she finishes, is
   * stopped or is given another text. Never rejects: errors go to onError. Each piece is charged each time, even a
   * line said before (at the voice price); a piece the server did not count is not shown, and she stops there.
   * opts.voice false: the subtitles only, at reading speed, with no sound (charged at the text price).
   */
  async say(text, opts) {
    const o = opts || {};
    const whisper = !!o.whisper;
    const voice = o.voice !== false;
    const my = ++this._turn;
    await this._halt();
    const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (my !== this._turn) return;
    if (!t) { if (this.isBusy) this._toIdle(); return; }
    const wasIdle = !this.isBusy;
    this._text = t;
    this._line = "";
    this._phase = OryksaPresenterPhase.preparing;
    this._notify();
    if (wasIdle && this.onStart) { try { this.onStart(); } catch (_) {} }
    try {
      const cfg = await this.tv.configOrFallback();
      const pieces = splitForSpeech(t, cfg.rules.presenterMaxChars);
      for (let i = 0; i < pieces.length; i++) {
        if (my !== this._turn) return;
        if (!(await this._speakPiece(pieces[i], cfg, whisper, voice, my))) return;
      }
    } catch (e) {
      this._error(e);
    } finally {
      if (my === this._turn) this._toIdle();
    }
  }

  /**
   * Asks the AI to write a line ({ instructions, input }, as in client.ai) in the locale and says it. Resolves the
   * text. Charges the ORYKSA interactions of the AI answer and of the line, as in say() (voice false: subtitles only).
   */
  async sayGenerated(opts) {
    const o = opts || {};
    const cfg = await this.tv.configOrFallback();
    const r = await this.tv.backend.ai({
      instructions: String(o.instructions || "") + "\n\nWrite the answer in the language of the locale " + cfg.locale +
        ", as plain text to be spoken aloud (no markdown, no lists, no emojis), at most " + cfg.rules.presenterMaxChars + " characters.",
      input: o.input,
    });
    const text = String((r && r.text) || "").trim();
    if (text) await this.say(text, { whisper: o.whisper, voice: o.voice });
    return text;
  }

  /** Stops speaking now. */
  async stop() {
    this._turn++;
    await this._halt();
    if (this.isBusy) this._toIdle();
  }

  _toIdle() {
    this._phase = OryksaPresenterPhase.idle;
    this._line = "";
    this._text = "";
    this._notify();
    if (!this._disposed && this.onEnd) { try { this.onEnd(); } catch (_) {} }
  }

  async _halt() {
    this._sleeps.slice().forEach((f) => f());
    this._sleeps = [];
    this._timers.forEach((t) => clearTimeout(t));
    this._timers = [];
    if (this._player) { try { await this._player.stop(); } catch (_) {} }
  }

  _sleep(ms) {
    return new Promise((ok) => {
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        const i = this._sleeps.indexOf(fin);
        if (i >= 0) this._sleeps.splice(i, 1);
        ok();
      };
      const t = setTimeout(fin, ms);
      this._sleeps.push(fin);
    });
  }

  _show(line) {
    this._line = line;
    this._phase = OryksaPresenterPhase.speaking;
    this._notify();
  }

  async _readOnly(lines, my) {
    for (let i = 0; i < lines.length; i++) {
      if (my !== this._turn) return;
      this._show(lines[i]);
      await this._sleep(this.readingTimeMs(lines[i]));
    }
  }

  /** Says one piece. False when the server did not count it: then nothing is shown and she stops. */
  async _speakPiece(piece, cfg, whisper, voice, my) {
    const key = (rev) => (rev || "-") + "|" + cfg.locale + "|" + (whisper ? 1 : 0) + "|" + piece;
    const rev0 = cfg.voiceRev || this._revByLocale[cfg.locale] || null;
    let k = key(rev0);
    let bytes = null;
    if (voice) bytes = await this._cache.get(k);
    const kept = !!(bytes && bytes.length);
    // Every piece is asked of the server each time, even one the device already has: each time she says it, it is
    // charged (owner, 26/11/2026). For a kept line the server only charges it, with no new voice.
    let sp;
    try {
      sp = await this.tv.backend.speak(piece, { locale: cfg.locale, whisper, voice, cachedRev: kept ? rev0 : null });
    } catch (e) {
      if (my === this._turn) this._error(e);
      return false;
    }
    if (my !== this._turn) return false;
    if (!sp || !(sp.interactionsSpent >= 1)) {
      this._error(new OryksaError(0, "not_counted", "The server did not count this line, so it is not shown."));
      return false;
    }
    if (voice && sp.bytes && sp.bytes.length) {
      const rev = sp.voiceRev;
      if (rev) this._revByLocale[cfg.locale] = rev;
      // The server speaks with another voice than the configuration says: the business changed it, so the
      // configuration is read again and the old kept lines stop being used.
      if (rev && cfg.voiceRev && rev !== cfg.voiceRev) this.tv.markConfigStale();
      k = key(sp.voiceRev || cfg.voiceRev);
      bytes = sp.bytes;
      try { await this._cache.put(k, sp.bytes); } catch (_) {}
    } else if (!voice) {
      bytes = null;
    }
    if (my !== this._turn) return false;
    const lines = subtitleLines(piece);
    if (!lines.length) return true;

    if (!bytes || !bytes.length) {
      // Counted, with no voice (asked for none, or none for this locale): the subtitles only, at reading speed.
      // Never a robot voice.
      await this._readOnly(lines, my);
      return true;
    }

    const player = this._playerOrDefault();
    let len = null;
    try {
      len = await player.load({ bytes });
    } catch (e) {
      this._error(e);
      await this._readOnly(lines, my);
      return true;
    }
    if (my !== this._turn) return false;

    // Each subtitle line gets its share of the audio by length (or the reading time when the length is not known).
    let total = 0;
    lines.forEach((l) => { total += l.length; });
    const offsets = [];
    let acc = 0;
    let readAcc = 0;
    lines.forEach((l) => {
      offsets.push(len && len > 0 ? Math.round((len * acc) / total) : readAcc);
      acc += l.length;
      readAcc += this.readingTimeMs(l);
    });
    this._show(lines[0]);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      this._timers.push(setTimeout(() => { if (my === this._turn) this._show(line); }, offsets[i]));
    }
    try {
      await player.play();
    } catch (e) {
      this._error(e);
    } finally {
      this._timers.forEach((t) => clearTimeout(t));
      this._timers = [];
    }
    return true;
  }

  dispose() {
    this._disposed = true;
    this._turn++;
    this._sleeps.slice().forEach((f) => f());
    this._sleeps = [];
    this._timers.forEach((t) => clearTimeout(t));
    this._timers = [];
    if (this._player) { try { this._player.dispose(); } catch (_) {} }
  }
}
