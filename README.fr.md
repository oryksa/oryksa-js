<p align="center"><img src="https://app.oryksa.com/static/oryksa_logo.png" width="300" alt="ORYKSA"></p>

# @oryksa/sdk

[![English](https://img.shields.io/badge/English-30363d?style=for-the-badge)](README.md) [![Português](https://img.shields.io/badge/Portugu%C3%AAs-30363d?style=for-the-badge)](README.pt.md) [![Español](https://img.shields.io/badge/Espa%C3%B1ol-30363d?style=for-the-badge)](README.es.md) [![Français](https://img.shields.io/badge/Fran%C3%A7ais-0891b2?style=for-the-badge)](README.fr.md)

<p align="center"><a href="https://developer.oryksa.com/fr/sdks"><img src="https://developer.oryksa.com/assets/img/sdk/oryksa-sdks-fr.gif" width="760" alt="SDK ORYKSA : le chat et la voix de l'IA sur iOS, Android, Flutter, React Native et le web"></a></p>

SDK officiel JavaScript et TypeScript d'**ORYKSA AI Employees** : placez un employé IA qui connaît déjà l'entreprise dans votre app web, votre backend Node ou votre app de bureau Electron. Le même cerveau que WhatsApp et le chat du site web, en texte et en voix.

- Documentation : https://developer.oryksa.com
- API : `https://api.oryksa.com/v1`

## Captures d'écran

<p align="center"><img src="https://raw.githubusercontent.com/oryksa/oryksa-js/main/docs/screenshots/js_chat_en.png" width="420" alt="Chat"> <img src="https://raw.githubusercontent.com/oryksa/oryksa-js/main/docs/screenshots/js_theme_en.png" width="420" alt="Chat with the README theme"></p>

Une page de boutique avec `mountChat`, capturée par la CI dans Chrome avec un compte de test ORYKSA (`test/shots.html`) : couleurs par défaut à gauche et, à droite, le code de *Couleurs et thème*, plus bas.

## Installer

```bash
npm install @oryksa/sdk
```

## Serveur (clé secrète)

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

## Dans l'app (jeton de session, jamais la clé secrète)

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

## Liens avec un bouton pour les ouvrir (0.1.5)

Les liens que donne l'IA se cliquent dans le chat (adresses web et e-mails), et chaque lien web a une carte sous sa réponse avec la photo et le titre de la page et un bouton pour l'ouvrir (les pages de votre propre site, les domaines de votre chat web ; les autres sites montrent l'adresse). Passez `onLink` pour ouvrir vos propres pages, par exemple la page du produit : renvoyez true quand votre app l'a ouvert, false pour l'ouvrir dans un nouvel onglet.

```js
mountChat({
  client, lang: "en",
  onLink: (url) => {
    const id = myProductIdOf(url); // vos routes
    if (!id) return false;
    router.push("/product/" + id);
    return true;
  },
});
```

`client.linkPreview(url)` donne le titre et la photo d'un lien (`null` quand il ne peut pas être lu) ; `linksIn(text)` et `withoutLinks(text)` sont aussi exportés.

## Joindre une photo ou un document (0.1.5)

Le chat de `mountChat` a un bouton pour joindre : photo de la galerie, appareil photo (téléphones et tablettes) ou document (PDF, Word, texte, CSV). Les photos sont réduites avant l'envoi (jusqu'à 2 Mo) ; documents jusqu'à 8 Mo. L'IA regarde la photo ou lit le document. À désactiver avec `attachments: false`. Par code : `client.send(texte, { image: { base64, mime } })` ou `{ file: { base64, name, mime } }`.

## Vos propres fonctions d'IA : `ai` (0.1.5)

Faites faire à l'IA ce dont votre app ou site a besoin (lire une photo, extraire des données, classer, traduire, rédiger) et payez en interactions ORYKSA, facturées selon la grille des coûts d'interaction ORYKSA : aujourd'hui 1 par réponse en texte et 3 de plus pour chaque photo ou document lu ; le travail lourd ajoute 1 tous les 20 000 tokens. Votre prompt et votre JSON Schema restent dans votre code ; le jeton de session suffit (n'embarquez jamais la clé secrète). Aucune conversation n'est créée dans votre boîte.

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

`r.text` contient la réponse en texte, `r.json` l'objet (avec un schema) et `r.interactionsSpent` les interactions utilisées. Quand les interactions du forfait sont épuisées, l'appel échoue avec `OryksaError` status 402.

## Apps TV : `@oryksa/sdk/tv` (Samsung, LG, Hisense) (0.2.0)

Ce que l'IA fait dans n'importe quelle app TV, uniquement avec la télécommande (flèches, OK et Retour), avec de gros caractères et un focus visible depuis le canapé. Du DOM simple pour les moteurs web des TV Samsung (Tizen), LG (webOS) et Hisense (VIDAA), sans autre web view. Les textes, les voix, les règles et les boutons viennent de votre compte ORYKSA.

* **Présentatrice** : l'IA parle à l'écran avec une voix native dans la langue du spectateur, avec de grands sous-titres. Les phrases déjà dites sont rejouées depuis l'appareil, sans nouvelle voix, et sont facturées à nouveau chaque fois qu'elle les dit.
* **Panneau d'assistant** : une conversation avec l'IA pensée pour la télécommande.
* **Voix par le téléphone** : la plupart des TV ne donnent pas de micro aux apps. La TV affiche un QR code, le téléphone ouvre la page ORYKSA et ce que la personne dit arrive dans votre app sous forme de texte.
* **`client.ai`** pour vos propres tâches, par exemple modérer ou classer.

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

Avec un bundler : `import { OryksaTv, mountPresenter, openAssistant } from "@oryksa/sdk/tv";`

* **Sans serveur à vous** : `OryksaTV.OryksaTv.publicClient({ chatToken: ..., appId: "l.id.de.votre.app" })` ouvre une session publique avec le token public du chat de votre entreprise, avec la plateforme détectée. Quand votre entreprise limite son chat, elle doit mettre votre app dans la liste des apps autorisées. `appId` est un filtre, pas une sécurité forte (il peut être imité) : la sécurité forte, c'est un token qui vient de votre propre serveur (`POST /v1/sessions`).
* **Langues** : le serveur ORYKSA choisit la voix et les textes pour la locale. Il y a des voix natives pour pt-BR, pt-PT, es-ES, es-419, fr-FR, de-DE, en-US et en-GB, et les autres langues utilisent la voix anglaise des États-Unis.
* **Interactions** : chaque phrase de la présentatrice est facturée selon la grille des coûts d'interaction ORYKSA chaque fois qu'elle la dit ou l'affiche (par morceau de 600 caractères au plus), la phrase répétée et la phrase en sous-titres seuls aussi : la phrase avec voix au prix de la voix, la phrase en sous-titres seuls au prix du texte. Le nombre exact arrive dans l'en-tête `X-ORYKSA-Interactions-Spent`, et une phrase que le serveur n'a pas comptée n'apparaît pas. Chaque texte entendu sur le téléphone, chaque réponse du chat et chaque réponse de `client.ai` sont aussi facturés.
* **Pendant qu'elle parle**, OK et Retour sur la télécommande la font taire (`mountPresenter(tv, { remoteSkips: false })` désactive cela). Utilisez `tv.presenter.onStart` et `onEnd` pour baisser votre musique ou votre vidéo.
* **Touches de la télécommande** : Samsung envoie Retour en 10009 (sans enregistrement). LG n'envoie Retour en 461 que si votre `appinfo.json` contient `"disableBackHistoryAPI": true`. Hisense ne publie pas ses codes de touches : Retour est traité comme Backspace ou Escape. Pour vos propres écrans, utilisez `OryksaTV.arrowOf(e)`, `isOkKey(e)`, `isBackKey(e)` et `moveFocus(conteneur, direction)`.
* **Micro de la TV** : `OryksaTV.tvMicAvailable()` indique si l'appareil a une entrée audio. Le SDK ne demande jamais l'autorisation.
* **TV anciennes** : `dist/oryksa-tv.js` est en ES2015 et n'utilise aucune API plus récente que Chromium 53 (LG, 2018) et Chromium 56 (Samsung, 2018).
* **Empaqueter** : `examples/tv/` contient un `appinfo.json` pour webOS (`ares-package`) et un `config.xml` pour Tizen, avec l'accès à `api.oryksa.com`.

Pour les tests et les démos, `new OryksaTv({ backend: new OryksaTvFakeBackend() })` fait tout tourner sans le serveur. C'est simulé, donc cela ne prouve rien sur votre compte ORYKSA.

## Couleurs et thème

`mountChat` accepte trois couleurs en texte CSS : `accent` (boutons, bulles du visiteur, liens), `ink` (texte principal) et `soft` (bulles de l'IA). Celles qui manquent gardent la valeur par défaut (`#5B57E0`, `#161B3D` et `#EEEBFB`). `position` (`"left"` ou `"right"`) choisit le côté de l'écran.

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

## Erreurs

Chaque appel qui échoue lève `OryksaError` avec `status`, `code` (par exemple `interaction_limit_reached`, `rate_limited`, `plan_required`) et `message`.

## À propos de l'auteur

**Weslley Harakawa** - Fondateur d'ORYKSA AI. À Lisbonne, Portugal. Spécialités : intelligence artificielle, développement web et mobile, tokenisation blockchain. Formation : University of the People.

- LinkedIn: https://www.linkedin.com/in/weslleyharakawa/
- ORYKSA AI Employees: https://oryksa.com (X: https://x.com/oryksa, Instagram: https://www.instagram.com/oryksaai, YouTube: https://www.youtube.com/@ORYKSA)

---

MIT License · ORYKSA AI Employees · W8 Atlantic Unipessoal Lda
