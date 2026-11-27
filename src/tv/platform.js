// The TV the app runs on and its remote keys. Samsung (Tizen): Enter 13, Back 10009, arrows 37-40. LG (webOS): OK
// 13, Back 461 (the app's appinfo.json needs "disableBackHistoryAPI": true to receive it), arrows 37-40. Hisense
// (VIDAA): its key codes are not public; Back is taken as 8 or 27 (Backspace or Escape), as in a browser.

/** The platform from the engine: "tizen", "webos", "vidaa" or "web". */
export function detectPlatform() {
  const w = typeof window !== "undefined" ? window : {};
  const ua = typeof navigator !== "undefined" && navigator.userAgent ? navigator.userAgent : "";
  if (w.tizen || /Tizen/i.test(ua)) return "tizen";
  if (w.webOS || w.PalmSystem || w.webOSSystem || /Web0S|webOS/i.test(ua)) return "webos";
  if (/VIDAA|Hisense|HiBrowser/i.test(ua)) return "vidaa";
  return "web";
}

const BACK_CODES = { 10009: 1, 461: 1, 27: 1 };

/** True for the Back key of any TV remote (and Escape on a computer). Backspace counts outside a text field only. */
export function isBackKey(e) {
  if (!e) return false;
  const k = e.keyCode || e.which || 0;
  if (BACK_CODES[k]) return true;
  if (e.key === "GoBack" || e.key === "BrowserBack" || e.key === "Escape" || e.key === "Back") return true;
  if (k === 8 || e.key === "Backspace") return !isTextField(e.target);
  return false;
}

/** True for OK / Enter. */
export function isOkKey(e) {
  if (!e) return false;
  return e.keyCode === 13 || e.which === 13 || e.key === "Enter";
}

/** The arrow of a key: "left", "up", "right", "down" or null. */
export function arrowOf(e) {
  if (!e) return null;
  const k = e.keyCode || e.which || 0;
  if (k === 37 || e.key === "ArrowLeft") return "left";
  if (k === 38 || e.key === "ArrowUp") return "up";
  if (k === 39 || e.key === "ArrowRight") return "right";
  if (k === 40 || e.key === "ArrowDown") return "down";
  return null;
}

/** True when the element takes typed text. */
export function isTextField(el) {
  if (!el || !el.tagName) return false;
  const tag = String(el.tagName).toLowerCase();
  return tag === "textarea" || (tag === "input" && !/^(button|submit|checkbox|radio)$/i.test(el.type || "")) || el.isContentEditable === true;
}

/**
 * Whether the device lists an audio input the app may use. It never asks for the permission. On most TVs this is
 * false: then the phone is the microphone (QR).
 */
export async function tvMicAvailable() {
  try {
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (!md || !md.enumerateDevices) return false;
    const list = await md.enumerateDevices();
    return list.some((d) => d.kind === "audioinput");
  } catch (_) {
    return false;
  }
}
