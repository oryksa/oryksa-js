// The phone as the microphone: the TV shows a QR, the phone opens the ORYKSA page and what the person says arrives
// here as text. For TVs that give no microphone to apps. Show it with mountPairingCard(tv, el) or the assistant panel.

import { OryksaError } from "../index.js";

/** Where the phone voice is. */
export const OryksaPhoneVoiceState = Object.freeze({
  idle: "idle", creating: "creating", waiting: "waiting", paired: "paired", listening: "listening",
  phoneLeft: "phone_left", expired: "expired", closed: "closed", error: "error",
});

const ACTIVE = { creating: 1, waiting: 1, paired: 1, listening: 1, phone_left: 1 };

export class OryksaPhoneVoice {
  constructor(tv) {
    this.tv = tv;
    /** How long each events request waits on the server (long-poll), in seconds. */
    this.pollWaitSec = 25;
    /** Pause before asking again after a network error. */
    this.retryPauseMs = 2000;
    /** Called with each text the person said on the phone. */
    this.onText = null;
    this._listeners = [];
    this._textListeners = [];
    this._state = OryksaPhoneVoiceState.idle;
    this._pairing = null;
    this._lastError = null;
    this._lastText = "";
    this._gen = 0;
    this._disposed = false;
    this._expiry = null;
  }

  get state() { return this._state; }
  /** The QR on screen (pairId, code, url, shortUrl, qrPngUrl, expiresAt). */
  get pairing() { return this._pairing; }
  get lastError() { return this._lastError; }
  /** The last thing heard. */
  get lastText() { return this._lastText; }
  /** True from start until stop (or the code expired, or the pairing ended). */
  get isActive() { return !!ACTIVE[this._state]; }

  /** Called on every change. Returns the function that removes it. */
  on(fn) {
    this._listeners.push(fn);
    return () => { const i = this._listeners.indexOf(fn); if (i >= 0) this._listeners.splice(i, 1); };
  }

  /** Called with each text the person said. Returns the function that removes it. */
  onTexts(fn) {
    this._textListeners.push(fn);
    return () => { const i = this._textListeners.indexOf(fn); if (i >= 0) this._textListeners.splice(i, 1); };
  }

  _changed() {
    if (this._disposed) return;
    this._listeners.slice().forEach((fn) => { try { fn(this); } catch (e) { if (typeof console !== "undefined") console.error(e); } });
  }

  _set(s) {
    if (this._disposed || this._state === s) return;
    this._state = s;
    this._changed();
  }

  /** Asks the server for a code and waits for the phone. Does nothing while already active. */
  async start() {
    if (this._disposed || this.isActive) return;
    const my = ++this._gen;
    this._lastError = null;
    this._set(OryksaPhoneVoiceState.creating);
    let p;
    try {
      p = await this.tv.backend.pair(this.tv.locale);
    } catch (e) {
      if (my !== this._gen) return;
      this._lastError = e;
      this._set(OryksaPhoneVoiceState.error);
      return;
    }
    if (my !== this._gen || this._disposed) { this._unpair(p.pairId); return; }
    this._pairing = p;
    this._set(OryksaPhoneVoiceState.waiting);
    this._changed();
    if (this._expiry) clearTimeout(this._expiry);
    this._expiry = setTimeout(() => {
      if (my === this._gen && this._state === OryksaPhoneVoiceState.waiting) this._end(OryksaPhoneVoiceState.expired);
    }, Math.max(0, p.expiresAt - Date.now()));
    this._poll(my, p);
  }

  /** Ends the pairing (the phone page stops sending). */
  async stop() {
    this._gen++;
    if (this._expiry) clearTimeout(this._expiry);
    const p = this._pairing;
    this._pairing = null;
    this._set(OryksaPhoneVoiceState.idle);
    if (p) await this._unpair(p.pairId);
  }

  /** A new code: ends the current pairing and starts another. */
  async restart() {
    await this.stop();
    await this.start();
  }

  async _unpair(id) {
    try { await this.tv.backend.unpair(id); } catch (_) {}
  }

  _end(s) {
    this._gen++;
    if (this._expiry) clearTimeout(this._expiry);
    this._set(s);
  }

  async _poll(my, p) {
    let after = 0;
    while (my === this._gen && !this._disposed) {
      let page;
      try {
        page = await this.tv.backend.phoneEvents(p.pairId, { after, waitSec: this.pollWaitSec });
      } catch (e) {
        if (my !== this._gen) return;
        if (e instanceof OryksaError) {
          if (e.code === "pair_expired" || e.status === 410) return this._end(OryksaPhoneVoiceState.expired);
          if (e.code === "pair_not_found" || e.status === 404) return this._end(OryksaPhoneVoiceState.closed);
        }
        await new Promise((ok) => setTimeout(ok, this.retryPauseMs));
        continue;
      }
      if (my !== this._gen) return;
      after = page.next;
      for (let i = 0; i < page.events.length; i++) {
        if (my !== this._gen) return;
        this._handle(page.events[i]);
      }
      if (my !== this._gen) return;
      if (page.state === "expired") return this._end(OryksaPhoneVoiceState.expired);
      if (page.state === "closed") return this._end(OryksaPhoneVoiceState.closed);
    }
  }

  _handle(e) {
    switch (e.type) {
      case "paired":
        if (this._expiry) clearTimeout(this._expiry);
        this._set(OryksaPhoneVoiceState.paired);
        break;
      case "listening": this._set(OryksaPhoneVoiceState.listening); break;
      case "stopped": this._set(OryksaPhoneVoiceState.paired); break;
      case "text": {
        this._set(OryksaPhoneVoiceState.paired);
        const t = String(e.text || "").trim();
        if (t && e.isFinal) {
          this._lastText = t;
          this._changed();
          if (this.onText) { try { this.onText(t); } catch (_) {} }
          this._textListeners.slice().forEach((fn) => { try { fn(t); } catch (_) {} });
        }
        break;
      }
      case "phone_left": this._set(OryksaPhoneVoiceState.phoneLeft); break;
      case "expired": this._end(OryksaPhoneVoiceState.expired); break;
      case "closed": this._end(OryksaPhoneVoiceState.closed); break;
      default: break;
    }
  }

  dispose() {
    this._disposed = true;
    this._gen++;
    if (this._expiry) clearTimeout(this._expiry);
    const p = this._pairing;
    this._pairing = null;
    if (p) this._unpair(p.pairId);
  }
}
