// How the presenter cuts a text: pieces the server speaks in one go (up to the server's maximum) and subtitle lines.
// The same rules as the Flutter and Android TV SDKs, without regex lookbehind (TV engines from 2018 lack it).

const ENDS = ".!?…";

function clean(text) {
  return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
}

/** The sentences of a text: a sentence ends with . ! ? or … followed by a space. */
export function sentences(text) {
  const t = clean(text);
  if (!t) return [];
  const out = [];
  let start = 0;
  for (let i = 0; i < t.length; i++) {
    if (ENDS.indexOf(t.charAt(i)) >= 0 && t.charAt(i + 1) === " " && ENDS.indexOf(t.charAt(i + 1)) < 0) {
      const s = t.slice(start, i + 1).trim();
      if (s) out.push(s);
      start = i + 2;
    }
  }
  const last = t.slice(start).trim();
  if (last) out.push(last);
  return out;
}

/** Cuts one sentence in pieces of at most `max` characters: at a comma when it is not too early, else at a space. */
function cut(s, max) {
  if (s.length <= max) return [s];
  const out = [];
  let rest = s;
  while (rest.length > max) {
    let at = rest.lastIndexOf(", ", max);
    if (at > Math.floor(max / 3)) {
      at += 1; // the comma stays on the first piece
    } else {
      at = rest.lastIndexOf(" ", max);
      if (at <= 0) at = max;
    }
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** The pieces the server speaks in one go: whole sentences joined while they fit in `max` characters. */
export function splitForSpeech(text, max) {
  const t = clean(text);
  if (!t) return [];
  if (t.length <= max) return [t];
  const out = [];
  let cur = "";
  sentences(t).forEach((s) => {
    cut(s, max).forEach((piece) => {
      if (!cur) cur = piece;
      else if (cur.length + 1 + piece.length <= max) cur = cur + " " + piece;
      else { out.push(cur); cur = piece; }
    });
  });
  if (cur) out.push(cur);
  return out;
}

/** The subtitle lines of a piece: its sentences, each cut to at most `max` (90) characters. */
export function subtitleLines(text, max) {
  const m = max || 90;
  const out = [];
  sentences(text).forEach((s) => { cut(s, m).forEach((p) => out.push(p)); });
  return out;
}

/** How long a subtitle stays on screen with no voice: 14 characters a second, at least 1.8 s. */
export function readingTimeMs(line) {
  const ms = Math.round((String(line).length / 14) * 1000);
  return ms < 1800 ? 1800 : ms;
}
