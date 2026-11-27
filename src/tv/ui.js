// The TV pieces on screen, in plain DOM for TV web engines (Samsung Tizen, LG webOS, Hisense VIDAA): the presenter's
// subtitles, the assistant panel and the QR card. Driven only by the remote: arrows move the focus, OK presses, Back
// goes back. Big letters and a focus you can see from the sofa. Texts, buttons and rules come from the server.

import { isBackKey, isOkKey, arrowOf, isTextField } from "./platform.js";
import { OryksaPhoneVoiceState } from "./phone.js";

const CSS = `
.oryksa-tv-presenter{position:fixed;left:5vw;right:5vw;bottom:4.5vh;display:flex;align-items:center;gap:2.6vh;z-index:2147483000;font-family:Roboto,"Noto Sans",Arial,sans-serif;pointer-events:none}
.oryksa-tv-presenter[hidden]{display:none}
.oryksa-tv-avatar{width:13vh;height:13vh;border-radius:50%;object-fit:cover;flex:none;background:#2a2346;box-shadow:0 0 0 .5vh #6d4aff}
.oryksa-tv-presenter.speaking .oryksa-tv-avatar{box-shadow:0 0 0 .5vh #6d4aff,0 0 3vh .6vh rgba(109,74,255,.7)}
.oryksa-tv-bubble{flex:1;background:rgba(0,0,0,.88);border-radius:2.2vh;padding:2.2vh 3.4vh;color:#fff}
.oryksa-tv-name{color:#8b6dff;font-weight:800;font-size:2.4vh;letter-spacing:.08em;text-transform:uppercase;margin-bottom:.6vh}
.oryksa-tv-line{font-size:4vh;line-height:1.25;font-weight:700}
.oryksa-tv-overlay{position:fixed;inset:0;top:0;left:0;right:0;bottom:0;background:rgba(8,6,18,.78);z-index:2147482000;display:flex;align-items:flex-start;justify-content:center;padding-top:3vh;box-sizing:border-box;font-family:Roboto,"Noto Sans",Arial,sans-serif}
.oryksa-tv-panel{width:84vw;max-height:76vh;overflow:hidden;background:#151127;border-radius:3vh;padding:4vh 4.5vh;color:#fff;display:flex;flex-direction:column;box-sizing:border-box}
.oryksa-tv-head{display:flex;align-items:center;gap:2.4vh;margin-bottom:2.4vh}
.oryksa-tv-head .oryksa-tv-avatar{width:9vh;height:9vh}
.oryksa-tv-title{font-size:4.2vh;font-weight:800}
.oryksa-tv-hint{font-size:2.5vh;color:#b9b2d6;margin-top:.4vh}
.oryksa-tv-msgs{flex:1;min-height:10vh;max-height:30vh;overflow-y:auto;border-radius:2vh;padding:1vh 1.4vh;outline:none;border:.4vh solid transparent}
.oryksa-tv-msgs:focus{border-color:#fff}
.oryksa-tv-msg{margin:1.2vh 0;font-size:3vh;line-height:1.3}
.oryksa-tv-msg b{display:block;font-size:2.2vh;color:#8b6dff;margin-bottom:.3vh}
.oryksa-tv-msg.mine b{color:#b9b2d6}
.oryksa-tv-status{font-size:2.6vh;color:#b9b2d6;min-height:3.2vh;margin:1vh 0}
.oryksa-tv-buttons{display:flex;flex-wrap:wrap;gap:1.8vh;margin-top:1.4vh}
.oryksa-tv-btn{font:inherit;font-size:3vh;font-weight:700;color:#fff;background:#2a2346;border:.45vh solid transparent;border-radius:1.8vh;padding:1.6vh 2.8vh;outline:none;cursor:pointer}
.oryksa-tv-btn:focus{background:#6d4aff;border-color:#fff;box-shadow:0 0 2.4vh rgba(109,74,255,.8)}
.oryksa-tv-pair{display:flex;gap:4vh;align-items:center;background:#1e1838;border-radius:2.4vh;padding:3vh;margin:1.4vh 0}
.oryksa-tv-pair[hidden]{display:none}
.oryksa-tv-qr{width:22vh;height:22vh;background:#fff;border-radius:1.6vh;padding:1.2vh;box-sizing:border-box;flex:none}
.oryksa-tv-pair h2{font-size:3.6vh;margin:0 0 1.4vh}
.oryksa-tv-pair p{font-size:2.8vh;margin:.8vh 0;color:#e6e1fb}
.oryksa-tv-code{font-size:5vh;font-weight:800;letter-spacing:.2em;color:#fff}
.oryksa-tv-dialog{background:#151127;border-radius:3vh;padding:4vh;width:70vw;color:#fff;box-sizing:border-box}
.oryksa-tv-input{width:100%;box-sizing:border-box;font:inherit;font-size:3.4vh;padding:1.8vh 2.2vh;border-radius:1.6vh;border:.45vh solid #6d4aff;background:#0e0b1a;color:#fff;outline:none}
.oryksa-tv-input:focus{border-color:#fff}
`;

let styled = false;
function injectStyles() {
  if (styled || typeof document === "undefined") return;
  styled = true;
  const s = document.createElement("style");
  s.setAttribute("data-oryksa-tv", "styles");
  s.appendChild(document.createTextNode(CSS));
  (document.head || document.documentElement).appendChild(s);
}

function h(tag, attrs, children) {
  const el = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach((k) => {
    const v = attrs[k];
    if (v == null || v === false) return;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.indexOf("on") === 0 && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  });
  (children || []).forEach((c) => { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
  return el;
}

function stopAll(e) {
  if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  e.stopPropagation();
}

function visible(el) {
  if (!el || el.disabled) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** The elements the remote can focus inside root. */
export function focusables(root) {
  const list = root.querySelectorAll("button, input, textarea, [tabindex]");
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.getAttribute("tabindex") === "-1") continue;
    if (visible(el)) out.push(el);
  }
  return out;
}

/** Moves the focus to the nearest element in the direction of the arrow (spatial navigation). True when it moved. */
export function moveFocus(root, dir) {
  const all = focusables(root);
  if (!all.length) return false;
  const cur = document.activeElement && root.contains(document.activeElement) ? document.activeElement : null;
  if (!cur) { all[0].focus(); return true; }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best = null;
  let bestScore = Infinity;
  all.forEach((el) => {
    if (el === cur) return;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2;
    const by = b.top + b.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    let main;
    let cross;
    if (dir === "left") { if (b.right > a.left + 1) return; main = -dx; cross = Math.abs(dy); }
    else if (dir === "right") { if (b.left < a.right - 1) return; main = dx; cross = Math.abs(dy); }
    else if (dir === "up") { if (b.bottom > a.top + 1) return; main = -dy; cross = Math.abs(dx); }
    else { if (b.top < a.bottom - 1) return; main = dy; cross = Math.abs(dx); }
    const score = main + cross * 2;
    if (score < bestScore) { bestScore = score; best = el; }
  });
  if (best) { best.focus(); return true; }
  return false;
}

/* ------------------------------------------------------------------ Presenter */

/**
 * Shows the presenter (the AI's photo, name and big subtitles) over your screen while she speaks.
 * opts: { container (default document.body), remoteSkips (default true: OK and Back stop her) }.
 * Returns { element, destroy() }.
 */
export function mountPresenter(tv, opts) {
  injectStyles();
  const o = opts || {};
  const container = o.container || document.body;
  const avatar = h("img", { class: "oryksa-tv-avatar", alt: "" });
  const name = h("div", { class: "oryksa-tv-name" });
  const line = h("div", { class: "oryksa-tv-line", "aria-live": "polite" });
  const el = h("div", { class: "oryksa-tv-presenter", hidden: true, "data-oryksa-tv": "presenter" }, [avatar, h("div", { class: "oryksa-tv-bubble" }, [name, line])]);
  container.appendChild(el);
  const p = tv.presenter;
  const paintConfig = () => {
    const c = tv.currentConfig;
    avatar.src = (c && c.presenterAvatar) || "https://oryksa.com/assets/img/avatar_official_oryksa.png";
    name.textContent = (c && c.presenterName) || "ORYKSA";
  };
  const paint = () => {
    const show = p.isBusy && !!p.line;
    if (show) { el.removeAttribute("hidden"); line.textContent = p.line; } else el.setAttribute("hidden", "");
    if (p.phase === "speaking") el.classList.add("speaking"); else el.classList.remove("speaking");
  };
  paintConfig();
  const off1 = p.changes.on(paint);
  const off2 = tv.changes.on(paintConfig);
  tv.configOrFallback().then(paintConfig, () => {});
  const onKey = (e) => {
    if (o.remoteSkips === false || !p.isBusy) return;
    // On window, in the capture phase: she gets the keys before the SDK's dialogs (they listen on document) and, with
    // stopImmediatePropagation, before the other listeners on window too. The first OK or Back only stops her.
    if (e.repeat) { e.preventDefault(); stopAll(e); return; }
    if (isOkKey(e) || isBackKey(e)) {
      e.preventDefault();
      stopAll(e);
      p.stop();
    }
  };
  window.addEventListener("keydown", onKey, true);
  return {
    element: el,
    destroy() { off1(); off2(); window.removeEventListener("keydown", onKey, true); if (el.parentNode) el.parentNode.removeChild(el); },
  };
}

/* ------------------------------------------------------------------ QR card */

/**
 * The QR to talk on the phone, with the code and where the phone stands. It starts the pairing when shown.
 * Returns { element, destroy() }.
 */
export function mountPairingCard(tv, container, opts) {
  injectStyles();
  const o = opts || {};
  const pv = tv.phoneVoice;
  const qr = h("img", { class: "oryksa-tv-qr", alt: "" });
  const title = h("h2");
  const scan = h("p");
  const code = h("p");
  const big = h("div", { class: "oryksa-tv-code" });
  const status = h("p");
  const retry = h("button", { class: "oryksa-tv-btn", type: "button", onclick: () => pv.restart() });
  const el = h("div", { class: "oryksa-tv-pair", "data-oryksa-tv": "pairing" }, [qr, h("div", null, [title, scan, code, big, status, retry])]);
  container.appendChild(el);
  let texts = null;
  const paint = () => {
    const t = texts;
    if (!t) return;
    const p = pv.pairing;
    title.textContent = t.get("pair_title");
    scan.textContent = t.get("pair_step_scan");
    code.textContent = p ? t.get("pair_step_code", { url: p.shortUrl || p.url, code: p.code }) : "";
    big.textContent = p ? p.code : "";
    if (p && p.qrPngUrl) { qr.src = p.qrPngUrl; qr.style.display = ""; } else qr.style.display = "none";
    const s = pv.state;
    status.textContent =
      s === OryksaPhoneVoiceState.paired ? t.get("pair_connected")
      : s === OryksaPhoneVoiceState.listening ? t.get("listening")
      : s === OryksaPhoneVoiceState.phoneLeft ? t.get("phone_left")
      : s === OryksaPhoneVoiceState.expired ? t.get("pair_expired")
      : s === OryksaPhoneVoiceState.error || s === OryksaPhoneVoiceState.closed ? t.get("error")
      : t.get("pair_waiting");
    const ended = s === OryksaPhoneVoiceState.expired || s === OryksaPhoneVoiceState.error || s === OryksaPhoneVoiceState.closed;
    retry.textContent = t.get("retry");
    retry.style.display = ended ? "" : "none";
    if (ended && o.focusRetry !== false && document.activeElement && el.contains(document.activeElement) === false && el.offsetParent) retry.focus();
  };
  const off = pv.on(paint);
  tv.configOrFallback().then((c) => { texts = c.texts; paint(); }, () => {});
  if (!pv.isActive) pv.start();
  return { element: el, destroy() { off(); if (el.parentNode) el.parentNode.removeChild(el); } };
}

/* ------------------------------------------------------------------ Typing */

/** A small dialog to type a message with the TV keyboard. Only the Send button sends. Resolves the text or null. */
export function typeMessage(tv, opts) {
  injectStyles();
  const o = opts || {};
  return tv.configOrFallback().then((c) => new Promise((ok) => {
    const t = c.texts;
    const prev = document.activeElement;
    const input = h("input", { class: "oryksa-tv-input", type: "text", placeholder: t.get("type_message"), "aria-label": t.get("type_message") });
    let done = false;
    const close = (v) => {
      if (done) return;
      done = true;
      document.removeEventListener("keydown", onKey, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (prev && prev.focus) { try { prev.focus(); } catch (_) {} }
      ok(v);
    };
    const send = h("button", { class: "oryksa-tv-btn", type: "button", text: t.get("send"), onclick: () => close(input.value.trim() || null) });
    const cancel = h("button", { class: "oryksa-tv-btn", type: "button", text: t.get("close"), onclick: () => close(null) });
    const dialog = h("div", { class: "oryksa-tv-dialog", role: "dialog", "aria-label": t.get("type_message") }, [input, h("div", { class: "oryksa-tv-buttons" }, [send, cancel])]);
    const overlay = h("div", { class: "oryksa-tv-overlay", "data-oryksa-tv": "type" }, [dialog]);
    (o.container || document.body).appendChild(overlay);
    const onKey = (e) => {
      if (isBackKey(e)) { e.preventDefault(); e.stopPropagation(); close(null); return; }
      if (isTextField(e.target)) {
        // OK on the field closes the TV keyboard and goes to Send: it never sends by itself.
        if (isOkKey(e)) { e.preventDefault(); e.stopPropagation(); send.focus(); }
        else if (arrowOf(e) === "down") { e.preventDefault(); e.stopPropagation(); send.focus(); }
        return;
      }
      const dir = arrowOf(e);
      if (dir) { e.preventDefault(); e.stopPropagation(); moveFocus(dialog, dir); return; }
      if (isOkKey(e) && !e.repeat && document.activeElement && dialog.contains(document.activeElement)) {
        e.preventDefault(); e.stopPropagation(); document.activeElement.click();
      }
    };
    document.addEventListener("keydown", onKey, true);
    input.focus();
  }));
}

/* ------------------------------------------------------------------ Assistant panel */

/**
 * Opens the assistant panel: a conversation with the AI for the remote. Questions, buttons, texts and rules come from
 * the server (GET /v1/client/agent?locale=, block `tv`); the replies are read by the presenter when the rules say so.
 * opts: { container, onClose, appContext (a function returning the screen the customer is on), returnFocusTo }.
 * Returns { element, close() }.
 */
export function openAssistant(tv, opts) {
  injectStyles();
  const o = opts || {};
  const container = o.container || document.body;
  const returnTo = o.returnFocusTo || document.activeElement;
  const avatar = h("img", { class: "oryksa-tv-avatar", alt: "" });
  const title = h("div", { class: "oryksa-tv-title" });
  const hint = h("div", { class: "oryksa-tv-hint" });
  const msgs = h("div", { class: "oryksa-tv-msgs", tabindex: "0", role: "log" });
  const status = h("div", { class: "oryksa-tv-status", "aria-live": "polite" });
  const pairBox = h("div", { hidden: true });
  const buttons = h("div", { class: "oryksa-tv-buttons" });
  const panel = h("div", { class: "oryksa-tv-panel", role: "dialog" }, [
    h("div", { class: "oryksa-tv-head" }, [avatar, h("div", null, [title, hint])]), msgs, status, pairBox, buttons,
  ]);
  const overlay = h("div", { class: "oryksa-tv-overlay", "data-oryksa-tv": "assistant" }, [panel]);
  container.appendChild(overlay);

  let cfg = null;
  let busy = false;
  let spoke = false;
  let closed = false;
  let pairing = null;
  const queue = [];
  const pv = tv.phoneVoice;

  const phoneStatus = () => {
    if (!cfg) return "";
    const s = pv.state;
    if (s === OryksaPhoneVoiceState.paired) return cfg.texts.get("pair_connected");
    if (s === OryksaPhoneVoiceState.listening) return cfg.texts.get("listening");
    if (s === OryksaPhoneVoiceState.phoneLeft) return cfg.texts.get("phone_left");
    return "";
  };
  const paintStatus = () => {
    status.textContent = busy && cfg ? cfg.texts.get("thinking") : (pairing ? "" : phoneStatus());
  };
  const addMsg = (mine, text) => {
    const m = h("div", { class: "oryksa-tv-msg" + (mine ? " mine" : "") }, [h("b", { text: mine ? cfg.texts.get("you") : cfg.presenterName }), text]);
    msgs.appendChild(m);
    msgs.scrollTop = msgs.scrollHeight;
  };

  const send = async (text) => {
    const t = String(text || "").trim();
    if (!t || closed) return;
    if (busy) { queue.push(t); return; }
    if (!cfg) cfg = await tv.configOrFallback();
    addMsg(true, t);
    busy = true;
    paintStatus();
    const speak = cfg.rules.speakReplies;
    let reply = "";
    let speech = null;
    let ok = false;
    try {
      const r = await tv.backend.chat(t, { locale: tv.locale, voice: speak, appContext: o.appContext ? o.appContext() : undefined });
      reply = String((r && r.reply) || "").trim();
      speech = r && r.speech ? String(r.speech).trim() : null;
      ok = !!reply;
    } catch (_) { ok = false; }
    if (closed) return;
    busy = false;
    addMsg(false, ok ? reply : cfg.texts.get("error"));
    paintStatus();
    if (ok && speak) { spoke = true; tv.presenter.say(speech || reply); }
    if (queue.length) send(queue.shift());
  };

  const togglePairing = () => {
    if (pairing) { pairing.destroy(); pairing = null; pairBox.setAttribute("hidden", ""); paintStatus(); return; }
    pairBox.removeAttribute("hidden");
    pairing = mountPairingCard(tv, pairBox);
    paintStatus();
  };

  const close = () => {
    if (closed) return;
    closed = true;
    if (spoke && tv.presenter.isBusy) tv.presenter.stop();
    document.removeEventListener("keydown", onKey, true);
    offPhone();
    offTexts();
    if (pairing) pairing.destroy();
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    if (returnTo && returnTo.focus) { try { returnTo.focus(); } catch (_) {} }
    if (o.onClose) o.onClose();
  };

  const button = (label, fn) => h("button", { class: "oryksa-tv-btn", type: "button", text: label, onclick: fn });
  const render = (c) => {
    cfg = c;
    avatar.src = c.presenterAvatar;
    title.textContent = c.texts.get("assistant_title");
    hint.textContent = c.texts.get("assistant_hint");
    while (buttons.firstChild) buttons.removeChild(buttons.firstChild);
    c.suggestions.forEach((s) => buttons.appendChild(button(s, () => send(s))));
    c.actions.forEach((a) => {
      if (a.kind === "phone_voice" && !c.rules.phoneVoice) return;
      if (a.kind === "message") buttons.appendChild(button(a.label, () => send(a.message || a.label)));
      else if (a.kind === "phone_voice") buttons.appendChild(button(a.label, togglePairing));
      else if (a.kind === "close") buttons.appendChild(button(a.label, close));
    });
    buttons.appendChild(button(c.texts.get("type_message"), () => {
      const back = document.activeElement;
      typeMessage(tv, { container }).then((text) => { if (back && back.focus) back.focus(); if (text) send(text); });
    }));
    if (!c.actions.some((a) => a.kind === "close")) buttons.appendChild(button(c.texts.get("close"), close));
    const first = focusables(buttons)[0];
    if (first) first.focus();
    paintStatus();
  };

  const offPhone = pv.on(paintStatus);
  const offTexts = pv.onTexts((t) => send(t));

  const onKey = (e) => {
    if (closed) return;
    if (document.querySelector('[data-oryksa-tv="type"]')) return; // the typing dialog has the keys
    if (isBackKey(e)) {
      e.preventDefault(); e.stopPropagation();
      if (pairing) togglePairing(); else close();
      return;
    }
    const dir = arrowOf(e);
    if (dir) {
      // Up and down scroll the messages while they have the focus.
      if (document.activeElement === msgs && (dir === "up" || dir === "down")) {
        const before = msgs.scrollTop;
        msgs.scrollTop += dir === "down" ? msgs.clientHeight * 0.6 : -msgs.clientHeight * 0.6;
        if (msgs.scrollTop !== before) { e.preventDefault(); e.stopPropagation(); return; }
      }
      e.preventDefault(); e.stopPropagation();
      moveFocus(panel, dir);
      return;
    }
    if (isOkKey(e)) {
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      const a = document.activeElement;
      if (a && panel.contains(a) && a.tagName === "BUTTON") a.click();
    }
  };
  document.addEventListener("keydown", onKey, true);
  tv.configOrFallback().then((c) => { if (!closed) render(c); }, () => {});
  return { element: overlay, close };
}
