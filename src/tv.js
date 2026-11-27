/*!
 * @oryksa/sdk/tv - ORYKSA for TV apps (Samsung Tizen, LG webOS, Hisense VIDAA and other TV web engines).
 * What the AI does for every TV app, driven only by the remote: the presenter (the AI speaks with the server's
 * voice and big subtitles), the assistant panel and the phone as the microphone (QR). Every presenter line is
 * charged by the ORYKSA interaction cost table and appears only once the server has counted it.
 * Docs: https://developer.oryksa.com   License: MIT
 */

export { OryksaClient, OryksaError, VERSION } from "./index.js";
export { OryksaTv, OryksaPresenter, OryksaPresenterPhase, OryksaTvMemoryCache, OryksaTvDeviceCache, OryksaTvHtmlAudioPlayer, Emitter } from "./tv/core.js";
export { OryksaTvClientBackend, OryksaTvFakeBackend } from "./tv/backend.js";
export { OryksaPhoneVoice, OryksaPhoneVoiceState } from "./tv/phone.js";
export {
  OryksaTvPlatform, OryksaTvTexts, FALLBACK_TEXTS, DEFAULT_AVATAR, normalizeLocale, chatLang, deviceLocale,
  parseConfig, parseRules, parseAction, parsePairing, parsePhoneEvent, parsePhoneEventsPage, fallbackConfig,
} from "./tv/models.js";
export { sentences, splitForSpeech, subtitleLines, readingTimeMs } from "./tv/text.js";
export { detectPlatform, isBackKey, isOkKey, arrowOf, isTextField, tvMicAvailable } from "./tv/platform.js";
export { mountPresenter, mountPairingCard, openAssistant, typeMessage, moveFocus, focusables } from "./tv/ui.js";
