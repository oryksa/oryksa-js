// ORYKSA TV SDK demo for Samsung (Tizen), LG (webOS) and Hisense (VIDAA): a TEST app. Without a chat token it runs
// on the SIMULATED backend: nothing it shows proves the ORYKSA server. With window.ORYKSA_TV_CHAT_TOKEN (the public
// chat token of a TEST account, given by config.js, never in the code) it uses the real ORYKSA API.
// Plain ES5 + the global OryksaTV, so it runs on TVs from 2018.
(function () {
  "use strict";
  var T = window.OryksaTV;
  // A session token from YOUR server (the strong protection), or the public chat token of a TEST account.
  var session = window.ORYKSA_TV_SESSION_TOKEN || "";
  var token = session || window.ORYKSA_TV_CHAT_TOKEN || "";
  var params = {};
  (location.search || "").replace(/^\?/, "").split("&").forEach(function (kv) {
    var p = kv.split("=");
    if (p[0]) params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || "");
  });
  var platform = params.platform || T.detectPlatform();
  var LOCALES = ["pt-BR", "pt-PT", "es-ES", "en-US", "fr-FR", "de-DE"];
  var locale = params.locale || T.deviceLocale();

  function log(m) { console.log("ORYKSA_TV_DEMO " + m); }

  // ?simvoice=1: the simulated backend speaks with a test tone (sim-voice.mp3), to see the <audio> player work
  // without the server. It is not a voice of ORYKSA.
  var simVoice = null;
  if (params.simvoice && !window.ORYKSA_TV_SESSION_TOKEN && !window.ORYKSA_TV_CHAT_TOKEN) {
    var x = new XMLHttpRequest();
    x.open("GET", "sim-voice.mp3", false);
    x.overrideMimeType("text/plain; charset=x-user-defined");
    x.send();
    var raw = x.responseText;
    simVoice = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) simVoice[i] = raw.charCodeAt(i) & 0xff;
  }

  var backend = session
    ? new T.OryksaTvClientBackend(new T.OryksaClient({ token: session, platform: platform }))
    : token
      ? new T.OryksaTvClientBackend(T.OryksaTv.publicClient({ chatToken: token, platform: platform, appId: "com.oryksa.tvdemo" }))
      : new T.OryksaTvFakeBackend({ platform: platform, voice: params.simvoice ? function () { return simVoice; } : null });

  // Writes what the server answered for each presenter line, for the proof. Never the token.
  var speak = backend.speak.bind(backend);
  backend.speak = function (text, opts) {
    var o = opts || {};
    return speak(text, o).then(function (s) {
      log("speak requested=" + o.locale + " voice=" + (o.voice !== false) + " cached_rev=" + (o.cachedRev || "-") +
        " server_locale=" + (s && s.locale) + " voice_rev=" + (s && s.voiceRev) + " voice_status=" + (s && s.voiceStatus) +
        " interactions_spent=" + (s && s.interactionsSpent) + " mp3_bytes=" + (s ? s.bytes.length : 0) + " chars=" + String(text).length);
      return s;
    }, function (e) {
      log("speak requested=" + o.locale + " error=" + (e && (e.code || e.message)));
      throw e;
    });
  };

  var tv = new T.OryksaTv({ backend: backend, locale: locale });
  tv.presenter.onError = function (e) { log("presenter error: " + (e && (e.code || e.message))); };
  tv.presenter.changes.on(function (s) { log("presenter phase=" + s.phase + (s.line ? " line=\"" + s.line + "\"" : "")); });
  T.mountPresenter(tv);
  log("start mode=" + (token ? (session ? "REAL (session token from a server)" : "REAL (public session)") : "SIMULATED") + " platform=" + platform + " locale=" + tv.locale);

  document.getElementById("sim").hidden = !!token;
  function paint() {
    document.getElementById("lang").textContent = "Language: " + tv.locale;
    var last = tv.phoneVoice.lastText;
    document.getElementById("phone").textContent = last ? "From the phone: “" + last + "”" : "";
  }
  T.tvMicAvailable().then(function (yes) {
    document.getElementById("mic").textContent = yes ? "TV microphone: yes" : "TV microphone: no, use your phone with the QR code";
  });
  tv.phoneVoice.on(paint);
  tv.config().then(function (c) { log("config locale=" + c.locale + " from_server=" + c.fromServer + " voice_rev=" + c.voiceRev); }, function (e) { log("config error=" + (e && (e.code || e.message))); });
  paint();

  var row = document.getElementById("buttons");
  function button(label, fn) {
    var b = document.createElement("button");
    b.className = "oryksa-tv-btn";
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", fn);
    row.appendChild(b);
    return b;
  }
  var first = button("Hear the host", function () { tv.presenter.say("Hi! I am ORYKSA, your host. Use the arrows on the remote and press OK."); });
  button("Open the assistant", function () { T.openAssistant(tv, { onClose: function () { log("assistant closed"); } }); });
  button("Talk through your phone", function () { T.openAssistant(tv); });
  button("Change the language", function () {
    var i = (LOCALES.indexOf(tv.locale) + 1) % LOCALES.length;
    tv.setLocale(LOCALES[i]);
    log("locale=" + tv.locale);
    paint();
  });
  button("Só legendas", function () { tv.presenter.say("Só legendas, sem som: prova do SDK de TV em JS.", { voice: false }); });
  first.focus();

  // The remote on the main screen: arrows move the focus, OK presses. (The SDK's own pieces handle their keys.)
  window.addEventListener("keydown", function (e) {
    if (document.querySelector('[data-oryksa-tv="assistant"], [data-oryksa-tv="type"]')) return;
    var dir = T.arrowOf(e);
    if (dir) { e.preventDefault(); T.moveFocus(row, dir); return; }
    if (T.isOkKey(e) && !e.repeat && document.activeElement && row.contains(document.activeElement)) { e.preventDefault(); document.activeElement.click(); }
  });
})();
