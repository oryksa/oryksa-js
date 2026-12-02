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
  // The languages "Change the language" goes through (the same 8 as the Apple TV demo). es-MX shows the server's
  // rule: it answers with es-419.
  var LOCALES = ["pt-BR", "pt-PT", "es-MX", "es-ES", "fr-FR", "de-DE", "en-US", "en-GB"];
  var locale = params.locale || T.deviceLocale();

  // The demo's own texts, in each language (the SDK pieces take theirs from the ORYKSA server). A word of one
  // variant never goes in the other: celular/telemóvel, controle/comando, celular/móvil. French puts a space
  // before the colon.
  var STRINGS = {
    "pt-BR": { colon: ": ", title: "Demonstração da ORYKSA para TV", simulated: "Demonstração simulada: não usa o servidor da ORYKSA", language: "Idioma", language_name: "Português (Brasil)", mic: "Microfone da TV", mic_yes: "sim", mic_no: "não, use o celular pelo QR", phone_last: "Último texto do celular", presenter: "Ouvir a apresentadora", assistant: "Abrir o assistente", phone: "Falar pelo celular", change_language: "Mudar o idioma", captions: "Só legendas", captions_line: "Esta frase aparece só com legendas, sem som.", welcome: "Olá! Eu sou a ORYKSA, sua apresentadora. Use as setas do controle e aperte OK." },
    "pt-PT": { colon: ": ", title: "Demonstração da ORYKSA para TV", simulated: "Demonstração simulada: não usa o servidor da ORYKSA", language: "Língua", language_name: "Português (Portugal)", mic: "Microfone da TV", mic_yes: "sim", mic_no: "não, usa o telemóvel pelo QR", phone_last: "Último texto do telemóvel", presenter: "Ouvir a apresentadora", assistant: "Abrir o assistente", phone: "Falar pelo telemóvel", change_language: "Mudar a língua", captions: "Só legendas", captions_line: "Esta frase aparece só com legendas, sem som.", welcome: "Olá! Sou a ORYKSA, a tua apresentadora. Usa as setas do comando e carrega em OK." },
    "es-419": { colon: ": ", title: "Demostración de ORYKSA para TV", simulated: "Demostración simulada: no usa el servidor de ORYKSA", language: "Idioma", language_name: "Español (Latinoamérica)", mic: "Micrófono de la TV", mic_yes: "sí", mic_no: "no, usa el celular con el QR", phone_last: "Último texto del celular", presenter: "Escuchar a la presentadora", assistant: "Abrir el asistente", phone: "Hablar por el celular", change_language: "Cambiar el idioma", captions: "Solo subtítulos", captions_line: "Esta frase aparece solo con subtítulos, sin sonido.", welcome: "¡Hola! Soy ORYKSA, tu presentadora. Usa las flechas del control remoto y presiona OK." },
    "es-ES": { colon: ": ", title: "Demostración de ORYKSA para TV", simulated: "Demostración simulada: no usa el servidor de ORYKSA", language: "Idioma", language_name: "Español (España)", mic: "Micrófono de la TV", mic_yes: "sí", mic_no: "no, usa el móvil con el QR", phone_last: "Último texto del móvil", presenter: "Escuchar a la presentadora", assistant: "Abrir el asistente", phone: "Hablar por el móvil", change_language: "Cambiar el idioma", captions: "Solo subtítulos", captions_line: "Esta frase aparece solo con subtítulos, sin sonido.", welcome: "¡Hola! Soy ORYKSA, tu presentadora. Usa las flechas del mando y pulsa OK." },
    "fr-FR": { colon: " : ", title: "Démo ORYKSA pour la TV", simulated: "Démo simulée : elle n'utilise pas le serveur ORYKSA", language: "Langue", language_name: "Français", mic: "Micro de la TV", mic_yes: "oui", mic_no: "non, utilisez votre téléphone avec le QR code", phone_last: "Dernier texte du téléphone", presenter: "Écouter la présentatrice", assistant: "Ouvrir l'assistant", phone: "Parler avec le téléphone", change_language: "Changer de langue", captions: "Sous-titres seulement", captions_line: "Cette phrase s'affiche seulement en sous-titres, sans son.", welcome: "Bonjour ! Je suis ORYKSA, votre présentatrice. Utilisez les flèches de la télécommande et appuyez sur OK." },
    "de-DE": { colon: ": ", title: "ORYKSA-Demo für TV", simulated: "Simulierte Demo: sie nutzt nicht den ORYKSA-Server", language: "Sprache", language_name: "Deutsch", mic: "TV-Mikrofon", mic_yes: "ja", mic_no: "nein, nutze dein Handy mit dem QR-Code", phone_last: "Letzter Text vom Handy", presenter: "Moderatorin anhören", assistant: "Assistent öffnen", phone: "Mit dem Handy sprechen", change_language: "Sprache ändern", captions: "Nur Untertitel", captions_line: "Dieser Satz erscheint nur als Untertitel, ohne Ton.", welcome: "Hallo! Ich bin ORYKSA, deine Moderatorin. Nutze die Pfeiltasten der Fernbedienung und drücke OK." },
    "en-US": { colon: ": ", title: "ORYKSA for TV demo", simulated: "Simulated demo: it does not use the ORYKSA server", language: "Language", language_name: "English (US)", mic: "TV microphone", mic_yes: "yes", mic_no: "no, use your phone with the QR code", phone_last: "Last text from the phone", presenter: "Hear the host", assistant: "Open the assistant", phone: "Talk on your phone", change_language: "Change the language", captions: "Subtitles only", captions_line: "This line shows as subtitles only, with no sound.", welcome: "Hi! I am ORYKSA, your host. Use the arrows on the remote and press OK." },
    "en-GB": { colon: ": ", title: "ORYKSA for TV demo", simulated: "Simulated demo: it does not use the ORYKSA server", language: "Language", language_name: "English (UK)", mic: "TV microphone", mic_yes: "yes", mic_no: "no, use your phone with the QR code", phone_last: "Last text from the phone", presenter: "Hear the host", assistant: "Open the assistant", phone: "Talk on your phone", change_language: "Change the language", captions: "Subtitles only", captions_line: "This line shows as subtitles only, with no sound.", welcome: "Hello! I am ORYKSA, your host. Use the arrows on the remote and press OK." }
  };
  // The table for a locale, with the server's choice: pt-PT or else pt-BR, es-ES or else es-419, en-GB or else
  // en-US, French, German; any other language gets English (US).
  function table(tag) {
    var t = String(tag || "").replace("_", "-");
    var lang = t.split("-")[0].toLowerCase();
    var region = (t.split("-")[1] || "").toUpperCase();
    if (lang === "pt") return STRINGS[region === "PT" ? "pt-PT" : "pt-BR"];
    if (lang === "es") return STRINGS[region === "ES" ? "es-ES" : "es-419"];
    if (lang === "fr") return STRINGS["fr-FR"];
    if (lang === "de") return STRINGS["de-DE"];
    if (lang === "en" && region === "GB") return STRINGS["en-GB"];
    return STRINGS["en-US"];
  }
  function text(key) { return table(tv.locale)[key]; }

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
  var micYes = null;
  var labels = [];
  // Every text of the screen in the language now (called again when the language changes).
  function paint() {
    document.documentElement.lang = tv.locale;
    document.title = text("title");
    document.getElementById("title").textContent = text("title");
    document.getElementById("sim").textContent = text("simulated");
    document.getElementById("lang").textContent = text("language") + text("colon") + text("language_name");
    document.getElementById("mic").textContent = micYes === null ? "" : text("mic") + text("colon") + (micYes ? text("mic_yes") : text("mic_no"));
    var last = tv.phoneVoice.lastText;
    document.getElementById("phone").textContent = last ? text("phone_last") + text("colon") + "“" + last + "”" : "";
    labels.forEach(function (l) { l.button.textContent = text(l.key); });
  }
  T.tvMicAvailable().then(function (yes) {
    micYes = !!yes;
    paint();
  });
  tv.phoneVoice.on(paint);
  tv.config().then(function (c) { log("config locale=" + c.locale + " from_server=" + c.fromServer + " voice_rev=" + c.voiceRev); }, function (e) { log("config error=" + (e && (e.code || e.message))); });

  var row = document.getElementById("buttons");
  function button(key, fn) {
    var b = document.createElement("button");
    b.className = "oryksa-tv-btn";
    b.type = "button";
    b.setAttribute("data-demo", key);
    b.addEventListener("click", fn);
    row.appendChild(b);
    labels.push({ button: b, key: key });
    return b;
  }
  var first = button("presenter", function () { tv.presenter.say(text("welcome")); });
  button("assistant", function () { T.openAssistant(tv, { onClose: function () { log("assistant closed"); } }); });
  button("phone", function () { T.openAssistant(tv); });
  button("change_language", function () {
    var i = (LOCALES.indexOf(tv.locale) + 1) % LOCALES.length;
    tv.setLocale(LOCALES[i]);
    log("locale=" + tv.locale);
    paint();
    tv.config().then(function (c) { log("config locale=" + c.locale + " from_server=" + c.fromServer + " voice_rev=" + c.voiceRev); }, function () {});
  });
  button("captions", function () { tv.presenter.say(text("captions_line"), { voice: false }); });
  paint();
  first.focus();

  // The remote on the main screen: arrows move the focus, OK presses. (The SDK's own pieces handle their keys.)
  window.addEventListener("keydown", function (e) {
    if (document.querySelector('[data-oryksa-tv="assistant"], [data-oryksa-tv="type"]')) return;
    var dir = T.arrowOf(e);
    if (dir) { e.preventDefault(); T.moveFocus(row, dir); return; }
    if (T.isOkKey(e) && !e.repeat && document.activeElement && row.contains(document.activeElement)) { e.preventDefault(); document.activeElement.click(); }
  });
})();
