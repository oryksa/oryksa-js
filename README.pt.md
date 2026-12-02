<p align="center"><img src="https://app.oryksa.com/static/oryksa_logo.png" width="300" alt="ORYKSA"></p>

# @oryksa/sdk

[![English](https://img.shields.io/badge/English-30363d?style=for-the-badge)](README.md) [![Português](https://img.shields.io/badge/Portugu%C3%AAs-0891b2?style=for-the-badge)](README.pt.md) [![Español](https://img.shields.io/badge/Espa%C3%B1ol-30363d?style=for-the-badge)](README.es.md) [![Français](https://img.shields.io/badge/Fran%C3%A7ais-30363d?style=for-the-badge)](README.fr.md)

<p align="center"><a href="https://developer.oryksa.com/pt/sdks"><img src="https://developer.oryksa.com/assets/img/sdk/oryksa-sdks-pt.gif" width="760" alt="SDKs ORYKSA: o chat e a voz da IA no iOS, Android, Flutter, React Native e na web"></a></p>

SDK oficial de JavaScript e TypeScript da **ORYKSA AI Employees**: põe um colaborador de IA que já conhece o negócio dentro da tua app web, do teu backend Node ou da tua app de secretária Electron. O mesmo cérebro do WhatsApp e do chat do site, em texto e voz.

- Documentação: https://developer.oryksa.com
- API: `https://api.oryksa.com/v1`

## Capturas de ecrã

<p align="center"><img src="https://raw.githubusercontent.com/oryksa/oryksa-js/main/docs/screenshots/js_chat_pt.png" width="420" alt="Chat"> <img src="https://raw.githubusercontent.com/oryksa/oryksa-js/main/docs/screenshots/js_theme_pt.png" width="420" alt="Chat com o tema do README"></p>

Uma página de loja com `mountChat`, captada pelo CI no Chrome com uma conta de teste da ORYKSA (`test/shots.html`): cores de origem à esquerda e, à direita, o código de *Cores e tema*, mais abaixo.

## Instalar

```bash
npm install @oryksa/sdk
```

## Servidor (chave secreta)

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

## Na app (token de sessão, nunca a chave secreta)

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

## Links com botão Abrir (0.1.5)

Os links que a IA dá ficam clicáveis no chat (endereços web e e-mails), e cada link web ganha um cartão por baixo da resposta com a foto e o título da página e um botão **Abrir** (as páginas do teu próprio site, os domínios do teu chat do site; outros sites mostram o endereço). Passa `onLink` para abrir as tuas próprias páginas, por exemplo a página do produto: devolve true quando a tua app o abriu, false para o abrir num separador novo.

```js
mountChat({
  client, lang: "pt",
  onLink: (url) => {
    const id = myProductIdOf(url); // as tuas rotas
    if (!id) return false;
    router.push("/product/" + id);
    return true;
  },
});
```

`client.linkPreview(url)` dá o título e a foto de um link (`null` quando não se consegue ler); `linksIn(text)` e `withoutLinks(text)` também são exportados.

## Anexar uma foto ou um documento (0.1.5)

O chat do `mountChat` tem um botão de anexar: foto da galeria, câmara (telemóveis e tablets) ou documento (PDF, Word, texto, CSV). As fotos são reduzidas antes de seguir (até 2 MB); documentos até 8 MB. A IA vê a foto ou lê o documento. Desliga com `attachments: false`. Por código: `client.send(texto, { image: { base64, mime } })` ou `{ file: { base64, name, mime } }`.

## As tuas funções de IA: `ai` (0.1.5)

Põe a IA a fazer o que a tua app ou site precisa (ler uma foto, extrair dados, classificar, traduzir, escrever) e paga com interações ORYKSA, cobradas pela tabela de custos de interação da ORYKSA: hoje 1 por resposta em texto e mais 3 por cada foto ou documento lido; o trabalho pesado soma 1 a cada 20 mil tokens. O teu prompt e o teu JSON Schema ficam no teu código; basta o token de sessão (nunca leves a chave secreta). Não cria conversa na tua caixa.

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

`r.text` tem a resposta em texto, `r.json` o objeto (com schema) e `r.interactionsSpent` as interações gastas. Quando as interações do plano acabam, a chamada falha com `OryksaError` status 402.

## Apps de TV: `@oryksa/sdk/tv` (Samsung, LG, Hisense) (0.2.1)

O que a IA faz em qualquer app de TV, só com o comando (setas, OK e Voltar), com letra grande e um foco que se vê do sofá. DOM simples para os motores web das TVs Samsung (Tizen), LG (webOS) e Hisense (VIDAA), sem outra web view. Os textos, as vozes, as regras e os botões vêm da tua conta ORYKSA.

* **Apresentadora**: a IA fala no ecrã com uma voz nativa na língua de quem está a ver, com legendas grandes. As falas que ela já disse voltam a tocar a partir do aparelho, sem gerar voz nova, e são cobradas outra vez sempre que ela as diz.
* **Painel de assistente**: uma conversa com a IA feita para o comando.
* **Voz pelo telemóvel**: a maioria das TVs não dá microfone às apps. A TV mostra um código QR, o telemóvel abre a página da ORYKSA e o que a pessoa diz chega à tua app como texto.
* **`client.ai`** para as tuas tarefas, por exemplo moderar ou classificar.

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

Com um bundler: `import { OryksaTv, mountPresenter, openAssistant } from "@oryksa/sdk/tv";`

* **Sem servidor próprio**: `OryksaTV.OryksaTv.publicClient({ chatToken: ..., appId: "o.id.da.tua.app" })` abre uma sessão pública com o token público do chat do teu negócio, com a plataforma detetada. Quando o teu negócio limita o chat, tem de pôr a tua app na lista de apps permitidas. O `appId` é um filtro, não é segurança forte (pode ser imitado): a segurança forte é o token vir do teu próprio servidor (`POST /v1/sessions`).
* **Línguas**: o servidor da ORYKSA escolhe a voz e os textos para o locale. Há vozes nativas para pt-BR, pt-PT, es-ES, es-419, fr-FR, de-DE, en-US e en-GB, e as outras línguas usam a voz de inglês dos EUA.
* **Interações**: cada fala da apresentadora é cobrada pela tabela de custos de interação da ORYKSA sempre que ela a diz ou a mostra (por cada pedaço de até 600 caracteres), também a fala repetida e a fala só com legendas: a fala com voz ao preço de voz e a fala só com legendas ao preço de texto. O número exato vem no cabeçalho `X-ORYKSA-Interactions-Spent`, e uma fala que o servidor não contou não aparece. Cada texto ouvido no telemóvel, cada resposta do chat e cada resposta do `client.ai` também são cobrados.
* **Enquanto ela fala**, o OK e o Voltar do comando calam-na (`mountPresenter(tv, { remoteSkips: false })` desliga isso). Usa `tv.presenter.onStart` e `onEnd` para baixar a tua música ou o teu vídeo.
* **Teclas do comando**: a Samsung manda o Voltar como 10009 (sem registo). A LG só manda o Voltar como 461 quando o teu `appinfo.json` tem `"disableBackHistoryAPI": true`. A Hisense não publica os códigos das teclas: o Voltar é tratado como Backspace ou Escape. Nos teus próprios ecrãs usa `OryksaTV.arrowOf(e)`, `isOkKey(e)`, `isBackKey(e)` e `moveFocus(contentor, direção)`.
* **Microfone da TV**: `OryksaTV.tvMicAvailable()` diz se o aparelho tem uma entrada de áudio. O SDK nunca pede a permissão.
* **TVs antigas**: o `dist/oryksa-tv.js` é ES2015 e não usa nenhuma API mais nova que o Chromium 53 (LG, 2018) e o Chromium 56 (Samsung, 2018).
* **Empacotar**: o `examples/tv/` tem um `appinfo.json` para o webOS (`ares-package`) e um `config.xml` para o Tizen, com acesso a `api.oryksa.com`.

Para testes e demos, `new OryksaTv({ backend: new OryksaTvFakeBackend() })` corre tudo sem o servidor. É simulado, por isso não prova nada sobre a tua conta ORYKSA.

## Cores e tema

O `mountChat` aceita três cores como texto CSS: `accent` (botões, balões do visitante, ligações), `ink` (texto principal) e `soft` (balões da IA). As que faltarem mantêm o valor por omissão (`#5B57E0`, `#161B3D` e `#EEEBFB`). O `position` (`"left"` ou `"right"`) escolhe o lado do ecrã.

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

## Erros

Cada chamada falhada lança `OryksaError` com `status`, `code` (por exemplo `interaction_limit_reached`, `rate_limited`, `plan_required`) e `message`.

## Sobre o autor

**Weslley Harakawa** - Fundador da ORYKSA AI. Em Lisboa, Portugal. Especialidades: inteligência artificial, desenvolvimento web e mobile, tokenização em blockchain. Formação: University of the People.

- LinkedIn: https://www.linkedin.com/in/weslleyharakawa/
- ORYKSA AI Employees: https://oryksa.com (X: https://x.com/oryksa, Instagram: https://www.instagram.com/oryksaai, YouTube: https://www.youtube.com/@ORYKSA)

---

MIT License · ORYKSA AI Employees · W8 Atlantic Unipessoal Lda
