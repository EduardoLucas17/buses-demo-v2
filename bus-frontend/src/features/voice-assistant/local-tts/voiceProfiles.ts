export type KioskAssistantVoiceProfileId = 'seller-pe';

export const DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE: KioskAssistantVoiceProfileId =
  'seller-pe';

export const KIOSK_ASSISTANT_VOICE_PROFILE_STORAGE_KEY = 'moqi.voiceProfile';

type VoiceProfileDefinition = {
  id: KioskAssistantVoiceProfileId;
  labelEs: string;
  labelEn: string;
  plannerStyle: string;
  speechRateEs: number;
  speechPitchEs: number;
  speechRateEn: number;
  speechPitchEn: number;
  speechLocaleEs: 'es-PE';
  spanishVoiceNameHints: readonly string[];
  englishVoiceNameHints: readonly string[];
};

const VOICE_PROFILES: readonly VoiceProfileDefinition[] = [
  {
    id: 'seller-pe',
    labelEs: 'Perú',
    labelEn: 'Peru',
    plannerStyle:
      'Modo seller-pe: vendedora de mostrador de terminal en Perú — profesional, servicial, con ganas de cerrar la venta del pasaje; cercana pero sin apilar interjecciones («muy bien / listo / claro» seguidas) ni tono de animadora. Español natural peruano solo si suma. Breve para altavoz; prioriza el dato y el siguiente paso.',
    speechRateEs: 1.38,
    speechPitchEs: 1.22,
    speechRateEn: 1.05,
    speechPitchEn: 1.12,
    speechLocaleEs: 'es-PE',
    spanishVoiceNameHints: ['helena', 'monica', 'paulina', 'sabina', 'laura', 'esmeralda', 'soledad'],
    englishVoiceNameHints: ['samantha', 'aria', 'zira', 'google us english'],
  },
] as const;

function normalizeLang(lang: string): string {
  return lang.replace('_', '-').trim().toLowerCase();
}

function normalizeProfileId(raw?: string | null): string {
  return (raw ?? '').trim().toLowerCase();
}


/** Normaliza un solo párrafo; los saltos de párrafo se preservan en `normalizeSpeechBase`. */
function normalizeSpeechBaseParagraph(text: string): string {
  let t = text.trim();
  t = t.replace(/^dale,\s*/i, '');
  t = t.replace(/^un segundito[,.]?\s*/i, '');
  t = t.replace(/^listo[,.]?\s*/i, '');
  t = t.replace(/^perfecto[,.]?\s*/i, '');
  t = t.replace(/\bpon\b/gi, 'ingresa');
  t = t.replace(/\bpor favor\b/gi, '');
  t = t.replace(/\bquer[eé]s\b/gi, 'quieres');
  t = t.replace(/\bdecime\b/gi, 'dime');
  t = t.replace(/\bdec[ií]\b/gi, 'di');
  t = t.replace(/\bdecila\b/gi, 'dila');
  t = t.replace(/\bcontame\b/gi, 'cuéntame');
  t = t.replace(/\bten[eé]s\b/gi, 'tienes');
  t = t.replace(/\bpod[eé]s\b/gi, 'puedes');
  t = t.replace(/\bnecesit[aá]s\b/gi, 'necesitas');
  t = t.replace(/\beleg[ií]\b/gi, 'elige');
  t = t.replace(/\belegila\b/gi, 'elígela');
  t = t.replace(/toc[áa]/gi, 'toca');
  t = t.replace(/busc[áa]/gi, 'busca');
  t = t.replace(/prob[áa]/gi, 'prueba');
  t = t.replace(/revis[áa]/gi, 'revisa');
  t = t.replace(/intent[áa]/gi, 'intenta');
  // Solo imperativo voseo "abrí" → "abre"; con \b al final para no tocar
  // "abril" ni otras palabras que arrancan con "abri".
  t = t.replace(/\babr[íi]\b/gi, 'abre');
  t = t.replace(/cambi[áa]/gi, 'cambia');
  t = t.replace(/\bprefer[ií]s\b/gi, 'prefieres');
  t = t.replace(/empez[áa]/gi, 'empieza');
  t = t.replace(/escane[áa]/gi, 'escanea');
  t = t.replace(/\bvos\b/gi, 'tú');
  t = t.replace(/,\s*\./g, '.');
  t = t.replace(/\s+([,.;:!?])/g, '$1');
  t = t.replace(/([,.;:!?])([^\s])/g, '$1 $2');
  t = t.replace(/\s+/g, ' ');
  t = t.replace(/^[,.\s]+/, '');
  t = t.replace(/\s+[.]/g, '.');
  return t.trim();
}

function normalizeSpeechBase(raw: string): string {
  const paragraphs = raw
    .trim()
    .split(/\n\n+/)
    .map(p => normalizeSpeechBaseParagraph(p))
    .filter(Boolean);
  if (paragraphs.length === 0) return '';
  let text = paragraphs.join('\n\n');
  if (text) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  return text.trim();
}

/**
 * El modelo a veces encadena «¡muy bien! ¡listo! …» al inicio; para TTS suena redundante.
 * Si hay **dos o más** bloques ¡…! seguidos al inicio, se quitan todos y queda el mensaje útil.
 */
function collapseLeadingInterjections(text: string): string {
  const t = text.trim();
  const segment = /^(\s*¡[^¡!]+!\s*)+/;
  const m = t.match(segment);
  if (!m) return text;
  const full = m[0];
  const bursts = full.match(/¡[^¡!]+!/g) ?? [];
  if (bursts.length <= 1) return text;
  const rest = t.slice(full.length).trim();
  if (!rest) return bursts[0] ?? '';
  return `${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
}

function commercialSellerFinish(text: string): string {
  if (!text) return '';
  const collapsed = collapseLeadingInterjections(text);
  if (!collapsed) return '';
  return collapsed.charAt(0).toUpperCase() + collapsed.slice(1);
}

export function resolveKioskAssistantVoiceProfileId(
  raw?: string | null
): KioskAssistantVoiceProfileId {
  const normalized = normalizeProfileId(raw);
  if (normalized === 'ticket-seller' || normalized === 'assistant-clean') {
    return DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;
  }
  /** Compat: kioscos que guardaron `seller-co` u otros ids pasan a Perú. */
  if (normalized === 'seller-co' || normalized === 'colombia') {
    return DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;
  }
  return VOICE_PROFILES.find(profile => profile.id === normalized)?.id
    ?? DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;
}

export function nextKioskAssistantVoiceProfileId(
  _current: KioskAssistantVoiceProfileId
): KioskAssistantVoiceProfileId {
  return DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE;
}

export function getKioskAssistantVoiceProfiles(lang = 'es-PE'): Array<{
  id: KioskAssistantVoiceProfileId;
  label: string;
}> {
  const primary = normalizeLang(lang).split('-')[0] ?? 'es';
  const useEnglish = primary === 'en';
  return VOICE_PROFILES.map(profile => ({
    id: profile.id,
    label: useEnglish ? profile.labelEn : profile.labelEs,
  }));
}

export function getAssistantVoiceLocale(
  _profileId: KioskAssistantVoiceProfileId,
  uiLang: string
): string {
  const primary = normalizeLang(uiLang).split('-')[0] ?? 'es';
  if (primary === 'en') return 'en-US';
  return VOICE_PROFILES[0].speechLocaleEs;
}

export function stylizeAssistantSpeechForProfile(
  raw: string,
  _profileId: KioskAssistantVoiceProfileId
): string {
  const normalized = normalizeSpeechBase(raw);
  if (!normalized) return '';
  return commercialSellerFinish(normalized);
}

export function getAssistantPlannerStyle(
  profileId: KioskAssistantVoiceProfileId
): string {
  return (
    VOICE_PROFILES.find(profile => profile.id === profileId)?.plannerStyle
    ?? VOICE_PROFILES[0].plannerStyle
  );
}

export function getAssistantTtsPreset(
  profileId: KioskAssistantVoiceProfileId,
  lang: string
): { rate: number; pitch: number } {
  const profile =
    VOICE_PROFILES.find(item => item.id === profileId) ?? VOICE_PROFILES[0];
  const primary = normalizeLang(lang).split('-')[0] ?? 'es';
  if (primary === 'en') {
    return {
      rate: profile.speechRateEn,
      pitch: profile.speechPitchEn,
    };
  }
  return {
    rate: profile.speechRateEs,
    pitch: profile.speechPitchEs,
  };
}

export function getAssistantVoiceNameHints(
  profileId: KioskAssistantVoiceProfileId,
  lang: string
): readonly string[] {
  const profile =
    VOICE_PROFILES.find(item => item.id === profileId) ?? VOICE_PROFILES[0];
  const primary = normalizeLang(lang).split('-')[0] ?? 'es';
  return primary === 'en' ? profile.englishVoiceNameHints : profile.spanishVoiceNameHints;
}
