import { appendMoqiSpeechLog } from '@/src/features/voice-assistant/voiceMoqiLog';
import {
  DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE,
  getAssistantTtsPreset,
  getAssistantVoiceNameHints,
  type KioskAssistantVoiceProfileId,
} from '@/src/features/voice-assistant/local-tts/voiceProfiles';

/** Motor TTS del navegador (Web Speech API `speechSynthesis`), sin dependencias de React. */

const assistantTtsSpeakingListeners = new Set<(speaking: boolean) => void>();
let kioskAssistantTtsSpeakingActive = false;

/** Lectura síncrona (p. ej. evitar bloquear envío automático si el ref de «pausado por TTS» quedó obsoleto). */
export function isKioskAssistantTtsSpeaking(): boolean {
  return kioskAssistantTtsSpeakingActive;
}

function setKioskAssistantTtsSpeaking(next: boolean): void {
  if (kioskAssistantTtsSpeakingActive === next) return;
  kioskAssistantTtsSpeakingActive = next;
  for (const fn of assistantTtsSpeakingListeners) {
    try {
      fn(next);
    } catch {
      /* */
    }
  }
}

/**
 * Notifica cuando el TTS del asistente (cola Moqi) está sonando o ya terminó.
 * Sirve para pausar el reconocimiento de voz y no transcribir el eco del altavoz.
 */
export function subscribeKioskAssistantTtsSpeaking(
  fn: (speaking: boolean) => void
): () => void {
  assistantTtsSpeakingListeners.add(fn);
  fn(kioskAssistantTtsSpeakingActive);
  return () => {
    assistantTtsSpeakingListeners.delete(fn);
  };
}

/** Parámetros pensados para sonar menos «metálicos» que los valores por defecto del navegador. */
export type KioskTtsSpeakOptions = {
  rate?: number;
  pitch?: number;
};

const DEFAULT_TTS_ES: KioskTtsSpeakOptions = { rate: 1.35, pitch: 1.08 };
const DEFAULT_TTS_EN: KioskTtsSpeakOptions = { rate: 1.36, pitch: 1.08 };

function defaultPresetForLang(lang: string): KioskTtsSpeakOptions {
  const primary = lang.replace('_', '-').trim().toLowerCase().split('-')[0] ?? 'es';
  return primary === 'en' ? DEFAULT_TTS_EN : DEFAULT_TTS_ES;
}


function normalizeLang(lang: string): string {
  return lang.replace('_', '-').trim().toLowerCase();
}

function envVoiceNameIncludes(): string | null {
  const raw = import.meta.env.VITE_KIOSK_TTS_VOICE_NAME_INCLUDES?.trim();
  if (!raw) return null;
  return raw.toLowerCase();
}

/**
 * Heurística por nombre de voz del SO (Chrome/Windows/macOS). Evita caer en la primera es-PE masculina.
 * Usa límites de palabra para no confundir «Juana» con «Juan».
 */
function isLikelyMaleVoiceName(nameLower: string): boolean {
  if (/\b(male|masculin|hombre|masculino)\b/i.test(nameLower)) return true;
  return /\b(diego|jorge|juan|pablo|carlos|antonio|roberto|miguel|david|daniel|manuel|pedro|alberto|jose|josé|eduardo|gustavo|andres|andrés|felipe|sebastian|sebastián|mario|julio|vicente|fernando|ricardo|sergio|rodrigo|gonzalo|ignacio|javier|lucas|marcus|mark|thomas|fred|george|enrique|oscar|óscar|ruben|rubén|esteban|ivan|iván|nicolas|nicolás|samuel|simon|simón)\b/i.test(
    nameLower
  );
}

function spanishVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices.filter(v => {
    const L = normalizeLang(v.lang);
    return L === 'es' || L.startsWith('es-');
  });
}


const SPANISH_VOICE_TAG_ORDER = ['es-pe', 'es-mx'] as const;

function pickVoiceByNameHints(
  voices: SpeechSynthesisVoice[],
  hints: readonly string[]
): SpeechSynthesisVoice | null {
  for (const hint of hints) {
    const matched = voices.find(voice => {
      const nl = voice.name.toLowerCase();
      return nl.includes(hint) && !isLikelyMaleVoiceName(nl);
    });
    if (matched) return matched;
  }
  return null;
}

function pickSpanishVoice(
  voices: SpeechSynthesisVoice[],
  preferredLang: string,
  profileId: KioskAssistantVoiceProfileId
): SpeechSynthesisVoice | null {
  let es = spanishVoices(voices);
  const forced = envVoiceNameIncludes();
  if (forced) {
    const matched = es.filter(v => v.name.toLowerCase().includes(forced));
    if (matched.length > 0) es = matched;
  }
  if (es.length === 0) return null;

  const pref = normalizeLang(preferredLang);
  const hints = getAssistantVoiceNameHints(profileId, preferredLang);
  const sameLocaleHinted = pickVoiceByNameHints(
    es.filter(v => normalizeLang(v.lang) === pref),
    hints
  );
  if (sameLocaleHinted) return sameLocaleHinted;

  const sameLocaleCandidates = es.filter(v => normalizeLang(v.lang) === pref);
  const sameLocale =
    sameLocaleCandidates.find(v => !isLikelyMaleVoiceName(v.name.toLowerCase())) ??
    sameLocaleCandidates[0];
  if (sameLocale) return sameLocale;

  const region = pref.includes('-') ? pref.split('-')[1] : '';
  if (region) {
    const tag = `es-${region}`;
    const regionalHinted = pickVoiceByNameHints(
      es.filter(v => normalizeLang(v.lang) === tag),
      hints
    );
    if (regionalHinted) return regionalHinted;
    const regionalList = es.filter(v => normalizeLang(v.lang) === tag);
    const regional =
      regionalList.find(v => !isLikelyMaleVoiceName(v.name.toLowerCase())) ?? regionalList[0];
    if (regional) return regional;
  }

  const hinted = pickVoiceByNameHints(es, hints);
  if (hinted) return hinted;

  for (const tag of SPANISH_VOICE_TAG_ORDER) {
    const tagList = es.filter(x => normalizeLang(x.lang) === tag);
    const v = tagList.find(x => !isLikelyMaleVoiceName(x.name.toLowerCase())) ?? tagList[0];
    if (v) return v;
  }
  return es.find(v => !isLikelyMaleVoiceName(v.name.toLowerCase())) ?? es[0] ?? null;
}

function pickEnglishVoice(
  voices: SpeechSynthesisVoice[],
  preferredLang: string,
  profileId: KioskAssistantVoiceProfileId
): SpeechSynthesisVoice | null {
  let en = voices.filter(v => {
    const L = normalizeLang(v.lang);
    return L === 'en' || L.startsWith('en-');
  });
  const forced = envVoiceNameIncludes();
  if (forced) {
    const matched = en.filter(v => v.name.toLowerCase().includes(forced));
    if (matched.length > 0) en = matched;
  }
  if (en.length === 0) return null;

  const pref = normalizeLang(preferredLang);
  const hints = getAssistantVoiceNameHints(profileId, preferredLang);
  const sameLocaleHinted = pickVoiceByNameHints(
    en.filter(v => normalizeLang(v.lang) === pref),
    hints
  );
  if (sameLocaleHinted) return sameLocaleHinted;

  const sameLocaleList = en.filter(v => normalizeLang(v.lang) === pref);
  const sameLocale =
    sameLocaleList.find(v => !isLikelyMaleVoiceName(v.name.toLowerCase())) ?? sameLocaleList[0];
  if (sameLocale) return sameLocale;

  const hinted = pickVoiceByNameHints(en, hints);
  if (hinted) return hinted;

  const usList = en.filter(v => normalizeLang(v.lang) === 'en-us');
  const us = usList.find(v => !isLikelyMaleVoiceName(v.name.toLowerCase())) ?? usList[0];
  if (us) return us;
  return en.find(v => !isLikelyMaleVoiceName(v.name.toLowerCase())) ?? en[0] ?? null;
}

function pickVoice(
  preferredLang: string,
  profileId: KioskAssistantVoiceProfileId = DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE
): SpeechSynthesisVoice | null {
  const voices = typeof window !== 'undefined' ? window.speechSynthesis.getVoices() : [];
  if (voices.length === 0) return null;

  const primary = normalizeLang(preferredLang).split('-')[0] ?? 'es';
  if (primary === 'es') {
    return pickSpanishVoice(voices, preferredLang, profileId);
  }
  if (primary === 'en') {
    return pickEnglishVoice(voices, preferredLang, profileId);
  }
  const subset = voices.filter(v => normalizeLang(v.lang).startsWith(primary));
  if (subset.length === 0) return null;
  const forced = envVoiceNameIncludes();
  if (forced) {
    const m = subset.filter(v => v.name.toLowerCase().includes(forced));
    if (m.length > 0) return m[0] ?? null;
  }
  const pref = normalizeLang(preferredLang);
  return subset.find(v => normalizeLang(v.lang) === pref) ?? subset[0] ?? null;
}

/** Primera voz elegida para el asistente: se reutiliza en todo el kiosco (evita cambiar de voz al cargar el catálogo). */
let kioskAssistantVoiceLocked: SpeechSynthesisVoice | null = null;
let kioskAssistantVoiceProfileLocked: KioskAssistantVoiceProfileId =
  DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;

function resolveVoiceForAssistant(
  lang: string,
  pin: boolean,
  profileId: KioskAssistantVoiceProfileId
): SpeechSynthesisVoice | null {
  if (pin && kioskAssistantVoiceLocked && kioskAssistantVoiceProfileLocked === profileId) {
    return kioskAssistantVoiceLocked;
  }
  const v = pickVoice(lang, profileId);
  if (pin && v) {
    kioskAssistantVoiceLocked = v;
    kioskAssistantVoiceProfileLocked = profileId;
  }
  return v;
}

type SpeakWhenReadyOptions = KioskTtsSpeakOptions & {
  pinAssistantVoice?: boolean;
  assistantProfileId?: KioskAssistantVoiceProfileId;
};

function createConfiguredUtterance(text: string, lang: string, options?: SpeakWhenReadyOptions): SpeechSynthesisUtterance {
  const pin = options?.pinAssistantVoice === true;
  const profileId = options?.assistantProfileId ?? DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;
  const base = defaultPresetForLang(lang);
  const rate = options?.rate ?? base.rate ?? 1.05;
  const pitch = options?.pitch ?? base.pitch ?? 1.08;
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = resolveVoiceForAssistant(lang, pin, profileId);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = lang;
  }
  utterance.volume = 1;
  utterance.rate = rate;
  utterance.pitch = pitch;
  return utterance;
}

/** Cola del asistente: evita `cancel()` entre mensajes (antes cada nueva locución cortaba la anterior). */
const MAX_ASSISTANT_SPEECH_QUEUE = 3;

type AssistantSpeechQueueItem = {
  text: string;
  lang: string;
  options: SpeakWhenReadyOptions;
};

let assistantSpeechQueue: AssistantSpeechQueueItem[] = [];

/** Tests o cambio de idioma del kiosco: vuelve a elegir voz en la próxima locución. */
export function resetKioskAssistantVoiceLock(): void {
  kioskAssistantVoiceLocked = null;
  kioskAssistantVoiceProfileLocked = DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;
  assistantSpeechQueue.length = 0;
}

/** Descarta locuciones en cola sin cortar la que está sonando (evita acumular pistas de pantallas anteriores). */
export function flushPendingAssistantSpeech(): void {
  assistantSpeechQueue.length = 0;
}

function trimAssistantQueue(): void {
  while (assistantSpeechQueue.length > MAX_ASSISTANT_SPEECH_QUEUE) {
    assistantSpeechQueue.shift();
  }
}

/**
 * Encadena locuciones del asistente sin interrumpir la que suena.
 * Si llegan muchas a la vez, se descartan las más antiguas en cola (no la que está sonando).
 */
function enqueueAssistantSpeech(text: string, lang: string, options: SpeakWhenReadyOptions): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  assistantSpeechQueue.push({ text, lang, options });
  trimAssistantQueue();
  drainAssistantSpeechQueue();
}

function drainAssistantSpeechQueue(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) return;
  if (assistantSpeechQueue.length === 0) return;

  const speakNext = (): void => {
    if (assistantSpeechQueue.length === 0) return;

    const run = (): void => {
      const item = assistantSpeechQueue.shift();
      if (!item) return;
      try {
        synth.resume();
      } catch {
        /* algunos navegadores lanzan si no estaba pausado */
      }
      const utterance = createConfiguredUtterance(item.text, item.lang, item.options);
      utterance.onstart = () => {
        setKioskAssistantTtsSpeaking(true);
      };
      utterance.onend = () => {
        drainAssistantSpeechQueue();
        queueMicrotask(() => {
          if (typeof window === 'undefined') return;
          const s = window.speechSynthesis;
          if (assistantSpeechQueue.length === 0 && !s.speaking && !s.pending) {
            setKioskAssistantTtsSpeaking(false);
          }
        });
      };
      utterance.onerror = () => {
        drainAssistantSpeechQueue();
        queueMicrotask(() => {
          if (typeof window === 'undefined') return;
          const s = window.speechSynthesis;
          if (assistantSpeechQueue.length === 0 && !s.speaking && !s.pending) {
            setKioskAssistantTtsSpeaking(false);
          }
        });
      };
      setKioskAssistantTtsSpeaking(true);
      synth.speak(utterance);
    };

    synth.getVoices();
    if (synth.getVoices().length > 0) {
      run();
      return;
    }

    const onVoices = (): void => {
      if (synth.getVoices().length === 0) return;
      synth.removeEventListener('voiceschanged', onVoices);
      window.clearTimeout(fallbackTimer);
      drainAssistantSpeechQueue();
    };
    synth.addEventListener('voiceschanged', onVoices);
    const fallbackTimer = window.setTimeout(() => {
      synth.removeEventListener('voiceschanged', onVoices);
      if (synth.getVoices().length > 0) {
        drainAssistantSpeechQueue();
      }
    }, 1500);
  };

  speakNext();
}

function speakWhenVoicesReady(text: string, lang: string, options?: SpeakWhenReadyOptions): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;

  const synth = window.speechSynthesis;

  const run = (): void => {
    try {
      synth.resume();
    } catch {
      /* algunos navegadores lanzan si no estaba pausado */
    }
    synth.cancel();
    const utterance = createConfiguredUtterance(text, lang, options);
    synth.speak(utterance);
  };

  /** Chrome a veces devuelve 0 voces hasta `voiceschanged`; no hablar hasta tener lista (evita voz por defecto distinta). */
  synth.getVoices();

  if (synth.getVoices().length > 0) {
    run();
    return;
  }

  const onVoices = (): void => {
    if (synth.getVoices().length === 0) return;
    synth.removeEventListener('voiceschanged', onVoices);
    window.clearTimeout(fallbackTimer);
    run();
  };
  synth.addEventListener('voiceschanged', onVoices);
  const fallbackTimer = window.setTimeout(() => {
    synth.removeEventListener('voiceschanged', onVoices);
    if (synth.getVoices().length > 0) {
      run();
    }
  }, 1500);
}

/** Idioma BCP-47 (p. ej. es-PE, en-US). */
export function speakLocalTts(text: string, lang = 'es-PE', options?: KioskTtsSpeakOptions): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  speakWhenVoicesReady(trimmed, lang, options);
}

/**
 * Locución del asistente del kiosco: ritmo y tono algo más naturales + misma selección de voz.
 * Usar para mensajes generados por IA o textos fijos del asistente.
 */
export function speakKioskAssistantTts(
  text: string,
  lang = 'es-PE',
  profileId: KioskAssistantVoiceProfileId = DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE
): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  appendMoqiSpeechLog(trimmed, lang);
  const preset = getAssistantTtsPreset(profileId, lang);
  enqueueAssistantSpeech(trimmed, lang, {
    ...preset,
    pinAssistantVoice: true,
    assistantProfileId: profileId,
  });
}

/** Precarga voces tras un gesto del usuario (mejora primera locución en Chrome). */
export function primeLocalTts(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  try {
    synth.resume();
  } catch {
    /* */
  }
  synth.getVoices();
}

export function cancelLocalTts(): void {
  assistantSpeechQueue.length = 0;
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  setKioskAssistantTtsSpeaking(false);
}

export function isLocalTtsAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
}
