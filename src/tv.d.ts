// Types of @oryksa/sdk/tv: ORYKSA for TV apps (Samsung Tizen, LG webOS, Hisense VIDAA and other TV web engines).
import { OryksaClient, OryksaError, AiOptions, AiResult } from "./index.js";

export { OryksaClient, OryksaError, VERSION } from "./index.js";

/** Values sent as `platform`. */
export declare const OryksaTvPlatform: {
  readonly tizen: "tizen"; readonly webos: "webos"; readonly vidaa: "vidaa"; readonly androidTv: "android_tv";
  readonly fireTv: "fire_tv"; readonly tvos: "tvos"; readonly roku: "roku"; readonly web: "web";
};

/** The texts of the TV pieces, from the server, in the locale it chose. */
export declare class OryksaTvTexts {
  constructor(values?: Record<string, string>);
  readonly values: Record<string, string>;
  /** The text for key with {name} placeholders replaced; a missing key uses the English fallback. */
  get(key: string, vars?: Record<string, string>): string;
}

export interface OryksaTvRules { phoneVoice: boolean; tvMic: "auto" | "off"; speakReplies: boolean; presenterMaxChars: number }
export interface OryksaTvAction { id: string; kind: "message" | "phone_voice" | "close"; label: string; message: string | null }
/** GET /v1/client/agent?locale=, block `tv`. */
export interface OryksaTvConfig {
  locale: string; voiceRev: string | null; presenterName: string; presenterAvatar: string; texts: OryksaTvTexts;
  suggestions: string[]; actions: OryksaTvAction[]; rules: OryksaTvRules; fromServer: boolean;
}
/** One presenter line from the server: bytes may be empty (subtitles only, or a line the device already has). */
export interface OryksaTvSpeech { bytes: Uint8Array; locale: string; voiceRev: string | null; voiceStatus: string | null; interactionsSpent: number | null }
export interface OryksaPairing { pairId: string; code: string; url: string; shortUrl: string; qrPngUrl: string; expiresInMs: number; expiresAt: number }
export interface OryksaPhoneEvent { seq: number; type: "paired" | "listening" | "stopped" | "text" | "phone_left" | "expired" | "closed" | "unknown"; text: string | null; lang: string | null; isFinal: boolean }
export interface OryksaPhoneEventsPage { state: string; next: number; events: OryksaPhoneEvent[]; phoneConnected: boolean | null }
export interface OryksaChatAnswer { status: string; reply: string | null; speech: string | null; conversationId: string | null }

/** What the TV pieces need from ORYKSA. */
export interface OryksaTvBackend {
  readonly platform: string;
  config(locale: string): Promise<OryksaTvConfig>;
  /** POST /v1/client/tts. Charged each time by the ORYKSA interaction cost table. Null when the server has no voice for it. */
  speak(text: string, opts: { locale: string; whisper?: boolean; voice?: boolean; cachedRev?: string | null }): Promise<OryksaTvSpeech | null>;
  chat(message: string, opts: { locale: string; voice?: boolean; appContext?: Record<string, unknown>; maxWaitMs?: number }): Promise<OryksaChatAnswer>;
  ai(opts: AiOptions): Promise<AiResult>;
  pair(locale: string): Promise<OryksaPairing>;
  phoneEvents(pairId: string, opts?: { after?: number; waitSec?: number }): Promise<OryksaPhoneEventsPage>;
  unpair(pairId: string): Promise<void>;
}

export declare class OryksaTvClientBackend implements OryksaTvBackend {
  constructor(client: OryksaClient);
  readonly client: OryksaClient;
  readonly platform: string;
  config(locale: string): Promise<OryksaTvConfig>;
  speak(text: string, opts: { locale: string; whisper?: boolean; voice?: boolean; cachedRev?: string | null }): Promise<OryksaTvSpeech | null>;
  chat(message: string, opts: { locale: string; voice?: boolean; appContext?: Record<string, unknown>; maxWaitMs?: number }): Promise<OryksaChatAnswer>;
  ai(opts: AiOptions): Promise<AiResult>;
  pair(locale: string): Promise<OryksaPairing>;
  phoneEvents(pairId: string, opts?: { after?: number; waitSec?: number }): Promise<OryksaPhoneEventsPage>;
  unpair(pairId: string): Promise<void>;
}

/** A simulated backend for tests and demos: it proves nothing about the ORYKSA server. */
export declare class OryksaTvFakeBackend implements OryksaTvBackend {
  constructor(opts?: { voice?: (text: string, locale: string) => Uint8Array | null; delayMs?: number; platform?: string; locales?: string[] });
  static pairIdOf(n: number): string;
  readonly platform: string;
  speakCalls: number;
  speakRequests: { text: string; voice: boolean; cachedRev: string | null }[];
  chatCalls: number;
  aiCalls: number;
  unpaired: string[];
  config(locale: string): Promise<OryksaTvConfig>;
  speak(text: string, opts: { locale: string; whisper?: boolean; voice?: boolean; cachedRev?: string | null }): Promise<OryksaTvSpeech | null>;
  chat(message: string, opts: { locale: string; voice?: boolean }): Promise<OryksaChatAnswer>;
  ai(opts: AiOptions): Promise<AiResult>;
  pair(locale: string): Promise<OryksaPairing>;
  phoneEvents(pairId: string, opts?: { after?: number; waitSec?: number }): Promise<OryksaPhoneEventsPage>;
  unpair(pairId: string): Promise<void>;
  phoneConnects(): void;
  phoneSays(text: string): void;
  phoneLeaves(): void;
  expire(): void;
}

/** Plays the presenter's MP3. */
export interface OryksaTvAudioPlayer {
  /** Resolves the length in ms, or null. */
  load(src: { bytes: Uint8Array }): Promise<number | null>;
  /** Resolves when she ends or is stopped. */
  play(): Promise<void>;
  stop(): void;
  dispose(): void;
}
export declare class OryksaTvHtmlAudioPlayer implements OryksaTvAudioPlayer {
  load(src: { bytes: Uint8Array }): Promise<number | null>;
  play(): Promise<void>;
  stop(): void;
  dispose(): void;
}
/** Where the voices of the lines already said are kept. */
export interface OryksaTvVoiceCache { get(key: string): Promise<Uint8Array | null>; put(key: string, bytes: Uint8Array): Promise<void> }
export declare class OryksaTvMemoryCache implements OryksaTvVoiceCache { constructor(max?: number); get(key: string): Promise<Uint8Array | null>; put(key: string, bytes: Uint8Array): Promise<void> }
export declare class OryksaTvDeviceCache implements OryksaTvVoiceCache { constructor(opts?: { memory?: number; max?: number }); get(key: string): Promise<Uint8Array | null>; put(key: string, bytes: Uint8Array): Promise<void> }

export declare class Emitter<T> { on(fn: (value: T) => void): () => void; emit(value: T): void }

export declare const OryksaPresenterPhase: { readonly idle: "idle"; readonly preparing: "preparing"; readonly speaking: "speaking" };
export type OryksaPresenterState = { phase: "idle" | "preparing" | "speaking"; line: string; text: string };

/**
 * The presenter. Every line she says, or only shows, is charged each time by the ORYKSA interaction cost table: a
 * spoken line at the voice price, a subtitles-only line at the text price; a line the server did not count is not shown.
 */
export declare class OryksaPresenter {
  readonly tv: OryksaTv;
  readonly changes: Emitter<OryksaPresenterState>;
  onStart: (() => void) | null;
  onEnd: (() => void) | null;
  /** Errors: network, no interactions left (402), a line the server did not count (code "not_counted"). */
  onError: ((error: OryksaError | Error) => void) | null;
  readingTimeMs: (line: string) => number;
  readonly phase: "idle" | "preparing" | "speaking";
  readonly isBusy: boolean;
  readonly line: string;
  readonly text: string;
  /** Says text with subtitles; voice false: subtitles only (charged at the text price). Never rejects. */
  say(text: string, opts?: { whisper?: boolean; voice?: boolean }): Promise<void>;
  /** Asks the AI to write a line (as in client.ai) and says it. Resolves the text. */
  sayGenerated(opts: { instructions: string; input?: string; whisper?: boolean; voice?: boolean }): Promise<string>;
  stop(): Promise<void>;
  dispose(): void;
}

export declare const OryksaPhoneVoiceState: {
  readonly idle: "idle"; readonly creating: "creating"; readonly waiting: "waiting"; readonly paired: "paired"; readonly listening: "listening";
  readonly phoneLeft: "phone_left"; readonly expired: "expired"; readonly closed: "closed"; readonly error: "error";
};

/** The phone as the microphone (QR). */
export declare class OryksaPhoneVoice {
  readonly tv: OryksaTv;
  pollWaitSec: number;
  retryPauseMs: number;
  onText: ((text: string) => void) | null;
  readonly state: string;
  readonly pairing: OryksaPairing | null;
  readonly lastError: unknown;
  readonly lastText: string;
  readonly isActive: boolean;
  on(fn: (pv: OryksaPhoneVoice) => void): () => void;
  onTexts(fn: (text: string) => void): () => void;
  start(): Promise<void>;
  stop(): Promise<void>;
  restart(): Promise<void>;
  dispose(): void;
}

/** The ORYKSA TV pieces of one app. */
export declare class OryksaTv {
  constructor(opts: { client?: OryksaClient; backend?: OryksaTvBackend; locale?: string; audioPlayer?: OryksaTvAudioPlayer; cache?: OryksaTvVoiceCache });
  /** A client on the business's PUBLIC chat token, with the platform detected when not given. */
  static publicClient(opts: { chatToken: string; conversationId?: string; customerName?: string; platform?: string; appId?: string; baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }): OryksaClient;
  readonly backend: OryksaTvBackend;
  readonly presenter: OryksaPresenter;
  readonly phoneVoice: OryksaPhoneVoice;
  readonly changes: Emitter<{ type: "locale"; locale: string } | { type: "config"; config: OryksaTvConfig }>;
  configTtlMs: number;
  readonly locale: string;
  setLocale(locale: string): void;
  readonly currentConfig: OryksaTvConfig | null;
  config(opts?: { refresh?: boolean }): Promise<OryksaTvConfig>;
  markConfigStale(): void;
  configOrFallback(): Promise<OryksaTvConfig>;
  dispose(): void;
}

export declare const FALLBACK_TEXTS: Readonly<Record<string, string>>;
export declare const DEFAULT_AVATAR: string;
export declare function normalizeLocale(raw: string): string;
export declare function chatLang(locale: string): string;
export declare function deviceLocale(): string;
export declare function parseConfig(json: unknown, requestedLocale: string): OryksaTvConfig;
export declare function parseRules(json: unknown): OryksaTvRules;
export declare function parseAction(json: unknown): OryksaTvAction | null;
export declare function parsePairing(json: unknown, now?: number): OryksaPairing;
export declare function parsePhoneEvent(json: unknown): OryksaPhoneEvent;
export declare function parsePhoneEventsPage(json: unknown, after?: number): OryksaPhoneEventsPage;
export declare function fallbackConfig(locale: string): OryksaTvConfig;
export declare function sentences(text: string): string[];
export declare function splitForSpeech(text: string, max: number): string[];
export declare function subtitleLines(text: string, max?: number): string[];
export declare function readingTimeMs(line: string): number;

/** "tizen", "webos", "vidaa" or "web". */
export declare function detectPlatform(): "tizen" | "webos" | "vidaa" | "web";
export declare function isBackKey(e: KeyboardEvent | { keyCode?: number; key?: string; target?: unknown }): boolean;
export declare function isOkKey(e: KeyboardEvent | { keyCode?: number; key?: string }): boolean;
export declare function arrowOf(e: KeyboardEvent | { keyCode?: number; key?: string }): "left" | "up" | "right" | "down" | null;
export declare function isTextField(el: unknown): boolean;
export declare function tvMicAvailable(): Promise<boolean>;

/** The presenter over your screen. remoteSkips (default true): OK and Back stop her. */
export declare function mountPresenter(tv: OryksaTv, opts?: { container?: HTMLElement; remoteSkips?: boolean }): { element: HTMLElement; destroy(): void };
/** The QR card; it starts the pairing when shown. */
export declare function mountPairingCard(tv: OryksaTv, container: HTMLElement, opts?: { focusRetry?: boolean }): { element: HTMLElement; destroy(): void };
/** The assistant panel for the remote. */
export declare function openAssistant(tv: OryksaTv, opts?: { container?: HTMLElement; onClose?: () => void; appContext?: () => Record<string, unknown>; returnFocusTo?: HTMLElement }): { element: HTMLElement; close(): void };
/** A dialog to type a message with the TV keyboard: only Send sends. Resolves the text or null. */
export declare function typeMessage(tv: OryksaTv, opts?: { container?: HTMLElement }): Promise<string | null>;
export declare function moveFocus(root: HTMLElement, direction: "left" | "up" | "right" | "down"): boolean;
export declare function focusables(root: HTMLElement): HTMLElement[];
