<p align="center"><img src="https://app.oryksa.com/static/oryksa_logo.png" width="300" alt="ORYKSA"></p>

# @oryksa/sdk

[![English](https://img.shields.io/badge/English-30363d?style=for-the-badge)](README.md) [![Português](https://img.shields.io/badge/Portugu%C3%AAs-30363d?style=for-the-badge)](README.pt.md) [![Español](https://img.shields.io/badge/Espa%C3%B1ol-0891b2?style=for-the-badge)](README.es.md) [![Français](https://img.shields.io/badge/Fran%C3%A7ais-30363d?style=for-the-badge)](README.fr.md)

<p align="center"><a href="https://developer.oryksa.com/es/sdks"><img src="https://developer.oryksa.com/assets/img/sdk/oryksa-sdks-es.gif" width="760" alt="SDKs de ORYKSA: el chat y la voz de la IA en iOS, Android, Flutter, React Native y la web"></a></p>

SDK oficial de JavaScript y TypeScript de **ORYKSA AI Employees**: pon un empleado de IA que ya conoce el negocio dentro de tu app web, tu backend Node o tu app de escritorio Electron. El mismo cerebro de WhatsApp y del chat del sitio web, en texto y voz.

- Documentación: https://developer.oryksa.com
- API: `https://api.oryksa.com/v1`

## Capturas de pantalla

<p align="center"><img src="https://raw.githubusercontent.com/oryksa/oryksa-js/main/docs/screenshots/js_chat_en.png" width="420" alt="Chat"> <img src="https://raw.githubusercontent.com/oryksa/oryksa-js/main/docs/screenshots/js_theme_en.png" width="420" alt="Chat with the README theme"></p>

Una página de tienda con `mountChat`, capturada por el CI en Chrome con una cuenta de prueba de ORYKSA (`test/shots.html`): colores por defecto a la izquierda y, a la derecha, el código de *Colores y tema*, más abajo.

## Instalar

```bash
npm install @oryksa/sdk
```

## Servidor (clave secreta)

```js
import { Oryksa } from "@oryksa/sdk";
const oryksa = new Oryksa(process.env.ORYKSA_API_KEY); // developer.oryksa.com > Keys

const r = await oryksa.chat({ message: "Are you open on Saturday?" });
console.log(r.reply, r.conversation_id);

// Teach the AI employee about your app (e.g. on every release)
await oryksa.learnApp({
  name: "FitTrack",
  description: "Fitness app to log workouts and follow training plans.",
  screens: [{ title: "Workouts", content: "Tap + to log a workout." }],
  faq: [{ question: "How do I cancel Premium?", answer: "Settings > Subscription > Cancel." }],
});
```

## En la app (token de sesión, nunca la clave secreta)

```js
// your server
app.get("/oryksa-token", requireLogin, async (req, res) => {
  const s = await oryksa.createSession({ conversationId: "user-" + req.user.id, customerName: req.user.firstName });
  res.json({ token: s.client_token });
});

// your web app
import { OryksaClient, mountChat } from "@oryksa/sdk";
const client = new OryksaClient({ getToken: async () => (await fetch("/oryksa-token").then(r => r.json())).token });
mountChat({ client, lang: "en" }); // ready-made chat UI
```

## Enlaces con botón Abrir (0.1.5)

Los enlaces que da la IA se pueden pulsar en el chat (direcciones web y e-mails), y cada enlace web tiene una tarjeta debajo de su respuesta con la foto y el título de la página y un botón **Abrir** (las páginas de tu propio sitio, los dominios de tu chat web; otros sitios muestran la dirección). Pasa `onLink` para abrir tus propias páginas, por ejemplo la página del producto: devuelve true cuando tu app lo abrió, false para abrirlo en una pestaña nueva.

```js
mountChat({
  client, lang: "es",
  onLink: (url) => {
    const id = myProductIdOf(url); // tus rutas
    if (!id) return false;
    router.push("/product/" + id);
    return true;
  },
});
```

`client.linkPreview(url)` da el título y la foto de un enlace (`null` cuando no se puede leer); `linksIn(text)` y `withoutLinks(text)` también se exportan.

## Adjuntar una foto o un documento (0.1.5)

El chat de `mountChat` tiene un botón para adjuntar: foto de la galería, cámara (móviles y tabletas) o documento (PDF, Word, texto, CSV). Las fotos se reducen antes de enviarse (hasta 2 MB); documentos hasta 8 MB. La IA ve la foto o lee el documento. Se desactiva con `attachments: false`. Por código: `client.send(texto, { image: { base64, mime } })` o `{ file: { base64, name, mime } }`.

## Tus funciones de IA: `ai` (0.1.5)

Haz que la IA haga lo que tu app o web necesita (leer una foto, extraer datos, clasificar, traducir, escribir) y paga con interacciones ORYKSA, cobradas según la tabla de costes de interacción de ORYKSA: hoy 1 por respuesta en texto y 3 más por cada foto o documento leído; el trabajo pesado suma 1 cada 20 mil tokens. Tu prompt y tu JSON Schema viven en tu código; basta el token de sesión (nunca lleves la clave secreta). No crea una conversación en tu bandeja.

```js
const r = await client.ai({
  instructions: "Read the tyre on the photo: brand, model and size exactly as written on the sidewall. " +
    "If the size is not legible, readable=false and size=null. Never invent.",
  images: [{ base64: photoBase64, mime: "image/jpeg" }], // resized to 1600 px
  schema: {
    type: "object",
    properties: { readable: { type: "boolean" }, brand: { type: ["string", "null"] }, size: { type: ["string", "null"] } },
    required: ["readable", "brand", "size"],
  },
});
if (r.json?.readable) showProducts(r.json.size);
```

`r.text` trae la respuesta en texto, `r.json` el objeto (con schema) y `r.interactionsSpent` las interacciones usadas. Cuando se agotan las interacciones del plan, la llamada falla con `OryksaError` status 402.

## Apps de TV: `@oryksa/sdk/tv` (Samsung, LG, Hisense) (0.2.1)

Lo que la IA hace en cualquier app de TV, solo con el mando (flechas, OK y Atrás), con letra grande y un foco que se ve desde el sofá. DOM sencillo para los motores web de las TV Samsung (Tizen), LG (webOS) y Hisense (VIDAA), sin otra web view. Los textos, las voces, las reglas y los botones vienen de tu cuenta ORYKSA.

* **Presentadora**: la IA habla en pantalla con una voz nativa en el idioma de quien está mirando, con subtítulos grandes. Las frases que ya dijo vuelven a sonar desde el dispositivo, sin generar una voz nueva, y se cobran otra vez cada vez que las dice.
* **Panel de asistente**: una conversación con la IA pensada para el mando.
* **Voz por el móvil**: la mayoría de las TV no da micrófono a las apps. La TV muestra un código QR, el móvil abre la página de ORYKSA y lo que la persona dice llega a tu app como texto.
* **`client.ai`** para tus tareas, por ejemplo moderar o clasificar.

```html
<!-- Copy dist/oryksa-tv.js into your TV app: one classic script (global OryksaTV) that runs on TVs from 2018. -->
<script src="oryksa-tv.js"></script>
<script>
  var client = new OryksaTV.OryksaClient({ getToken: tokenFromYourServer, platform: OryksaTV.detectPlatform() });
  var tv = new OryksaTV.OryksaTv({ client: client, locale: "pt-BR" });

  OryksaTV.mountPresenter(tv); // the presenter over your screen
  tv.presenter.say("Welcome! I am your host tonight.");
  tv.presenter.sayGenerated({ instructions: "Announce the next round in one short sentence.", input: "Round 2" });
  // Subtitles only, no sound (charged at the text price; a spoken line is charged at the voice price).
  tv.presenter.say("The theme tonight: travel.", { voice: false });

  OryksaTV.openAssistant(tv); // Back closes it and the focus goes back where it was
  tv.phoneVoice.onText = function (text) { /* what the viewer said on the phone */ };
</script>
```

Con un bundler: `import { OryksaTv, mountPresenter, openAssistant } from "@oryksa/sdk/tv";`

* **Sin servidor propio**: `OryksaTV.OryksaTv.publicClient({ chatToken: ..., appId: "el.id.de.tu.app" })` abre una sesión pública con el token público del chat de tu negocio, con la plataforma detectada. Cuando tu negocio limita el chat, debe poner tu app en la lista de apps permitidas. `appId` es un filtro, no una seguridad fuerte (se puede imitar): la seguridad fuerte es que el token venga de tu propio servidor (`POST /v1/sessions`).
* **Idiomas**: el servidor de ORYKSA elige la voz y los textos para el locale. Hay voces nativas para pt-BR, pt-PT, es-ES, es-419, fr-FR, de-DE, en-US y en-GB, y los demás idiomas usan la voz de inglés de EE. UU.
* **Interacciones**: cada frase de la presentadora se cobra según la tabla de costes de interacción de ORYKSA cada vez que la dice o la muestra (por cada trozo de hasta 600 caracteres), también la frase repetida y la frase solo con subtítulos: la frase con voz al precio de voz y la frase solo con subtítulos al precio de texto. El número exacto viene en la cabecera `X-ORYKSA-Interactions-Spent`, y una frase que el servidor no contó no aparece. Cada texto oído en el móvil, cada respuesta del chat y cada respuesta de `client.ai` también se cobran.
* **Mientras habla**, OK y Atrás en el mando la callan (`mountPresenter(tv, { remoteSkips: false })` lo desactiva). Usa `tv.presenter.onStart` y `onEnd` para bajar tu música o tu vídeo.
* **Teclas del mando**: Samsung envía Atrás como 10009 (sin registro). LG solo envía Atrás como 461 cuando tu `appinfo.json` tiene `"disableBackHistoryAPI": true`. Hisense no publica sus códigos de teclas: Atrás se trata como Backspace o Escape. En tus propias pantallas usa `OryksaTV.arrowOf(e)`, `isOkKey(e)`, `isBackKey(e)` y `moveFocus(contenedor, dirección)`.
* **Micrófono de la TV**: `OryksaTV.tvMicAvailable()` dice si el dispositivo tiene una entrada de audio. El SDK nunca pide el permiso.
* **TV antiguas**: `dist/oryksa-tv.js` es ES2015 y no usa ninguna API más nueva que Chromium 53 (LG, 2018) y Chromium 56 (Samsung, 2018).
* **Empaquetar**: `examples/tv/` tiene un `appinfo.json` para webOS (`ares-package`) y un `config.xml` para Tizen, con acceso a `api.oryksa.com`.

Para pruebas y demos, `new OryksaTv({ backend: new OryksaTvFakeBackend() })` lo ejecuta todo sin el servidor. Es simulado, así que no prueba nada sobre tu cuenta ORYKSA.

## Colores y tema

`mountChat` acepta tres colores como texto CSS: `accent` (botones, burbujas del visitante, enlaces), `ink` (texto principal) y `soft` (burbujas de la IA). Los que falten mantienen el valor por defecto (`#5B57E0`, `#161B3D` y `#EEEBFB`). `position` (`"left"` o `"right"`) elige el lado de la pantalla.

```js
mountChat({ client, lang: "en", accent: "#0E8A6B", ink: "#10281F", soft: "#E3F5EE" });
```

## Webhooks

```js
import { verifyWebhook } from "@oryksa/sdk";
app.post("/oryksa-webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const event = await verifyWebhook(req.body, req.get("ORYKSA-Signature"), process.env.ORYKSA_WEBHOOK_SECRET);
  if (event.type === "booking.created") { /* save it */ }
  res.sendStatus(200);
});
```

## Errores

Cada llamada que falla lanza `OryksaError` con `status`, `code` (por ejemplo `interaction_limit_reached`, `rate_limited`, `plan_required`) y `message`.

## Sobre el autor

**Weslley Harakawa** - Fundador de ORYKSA AI. En Lisboa, Portugal. Especialidades: inteligencia artificial, desarrollo web y móvil, tokenización en blockchain. Formación: University of the People.

- LinkedIn: https://www.linkedin.com/in/weslleyharakawa/
- ORYKSA AI Employees: https://oryksa.com (X: https://x.com/oryksa, Instagram: https://www.instagram.com/oryksaai, YouTube: https://www.youtube.com/@ORYKSA)

---

MIT License · ORYKSA AI Employees · W8 Atlantic Unipessoal Lda
