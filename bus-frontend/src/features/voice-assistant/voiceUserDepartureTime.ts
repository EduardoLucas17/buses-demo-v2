import type { DateInfo } from '@/src/domain/booking/types';
import { dateInfoToDate } from '@/src/domain/booking/dateInfo';

/**
 * Instantáneo UTC equivalente a `hour24:minute` en pared de Perú (America/Lima, UTC−5 sin DST)
 * para el día calendario de `dateInfo` (año 2026 como en el resto del kiosco).
 */
function dateInfoAtLimaWallClockToUtcMs(
  dateInfo: DateInfo,
  hour24: number,
  minute: number
): number {
  const base = dateInfoToDate(dateInfo, 2026);
  const y = base.getFullYear();
  const mon = base.getMonth();
  const day = base.getDate();
  return Date.UTC(y, mon, day, hour24 + 5, minute, 0, 0);
}

/**
 * Hora 1–11 sin am/pm: dos lecturas (mañana d, tarde/noche d+12). Orden según reloj Perú vs esa hora «tarde» en el día del viaje:
 * - Si aún no pasó esa hora en el día del viaje → primero la tarde (ej. 9 → 21:00).
 * - Si ya pasó → primero la mañana (ej. 9 → 09:00).
 */
function orderAmbiguousHour12Candidates(
  d12: number,
  travelDate: DateInfo
): [{ hour24: number; minute: number }, { hour24: number; minute: number }] | null {
  if (d12 < 1 || d12 > 11) return null;
  const morning = { hour24: d12, minute: 0 };
  const evening = { hour24: d12 + 12, minute: 0 };
  const eveningMs = dateInfoAtLimaWallClockToUtcMs(travelDate, evening.hour24, 0);
  const nowMs = Date.now();
  if (nowMs < eveningMs) {
    return [evening, morning];
  }
  return [morning, evening];
}

/**
 * Interpreta hora de salida en texto/mic (es + notación tipo 9 pm).
 * No intenta cubrir todos los casos; prioriza lo que el kiosco oye seguido.
 */

const SPANISH_HOUR_WORD_TO_1_12: Record<string, number> = {
  una: 1,
  un: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
};

function spanishHourWordTo12(word: string): number | null {
  const d = SPANISH_HOUR_WORD_TO_1_12[word.toLowerCase()];
  return d === undefined ? null : d;
}

/**
 * «a las 9» / «las nueve» sin de la noche / pm / am — solo dígito o palabra 1–11.
 */
function parseBareHour12FromUserText(raw: string): number | null {
  const s = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const mDig = /\b(?:a\s+)?las\s+(\d{1,2})\b(?!\s*de\s+la\b)/i.exec(s);
  if (mDig) {
    const d = parseInt(mDig[1]!, 10);
    if (d >= 1 && d <= 11) return d;
    return null;
  }

  const mWord =
    /\b(?:a\s+)?las\s+(una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once)\b(?!\s*de\s+la\b)/i.exec(
      s
    );
  if (mWord) {
    const d = spanishHourWordTo12(mWord[1]!);
    if (d != null && d >= 1 && d <= 11) return d;
  }
  return null;
}

export function parseDepartureTimeHintFromUserText(raw: string): { hour24: number; minute: number } | null {
  const s = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Hora 24 h explícita (13–23:xx o 00:xx con contexto poco fiable → solo 13–23)
  const m24 = /\b(2[0-3]|1[3-9])\s*[:h]\s*(\d{2})\b/i.exec(s);
  if (m24) {
    return { hour24: parseInt(m24[1], 10), minute: parseInt(m24[2], 10) };
  }

  // 12:30 pm / 9:00 pm
  const m12colon = /\b([1-9]|1[0-2])\s*:\s*(\d{2})\s*(p\.?\s*m\.?|pm|a\.?\s*m\.?|am)\b/i.exec(s);
  if (m12colon) {
    const h12 = parseInt(m12colon[1], 10);
    const min = parseInt(m12colon[2], 10);
    const isPm = /^p|pm$/i.test(m12colon[3].replace(/\s/g, ''));
    if (isPm) {
      const hour24 = h12 === 12 ? 12 : h12 + 12;
      return { hour24, minute: min };
    }
    const hour24 = h12 === 12 ? 0 : h12;
    return { hour24, minute: min };
  }

  // 9 pm, 9pm (sin minutos)
  const mpm = /\b([1-9]|1[0-2])\s*(p\.?\s*m\.?|pm)\b/i.exec(s);
  if (mpm) {
    const h12 = parseInt(mpm[1], 10);
    const hour24 = h12 === 12 ? 12 : h12 + 12;
    return { hour24, minute: 0 };
  }

  const mam = /\b([1-9]|1[0-2])\s*(a\.?\s*m\.?|am)\b/i.exec(s);
  if (mam) {
    const h12 = parseInt(mam[1], 10);
    const hour24 = h12 === 12 ? 0 : h12;
    return { hour24, minute: 0 };
  }

  // las 9 de la noche / 9 de la noche
  const mNoche = /\b(?:las\s+)?(\d{1,2})\s+de\s+la\s+noche\b/i.exec(s);
  if (mNoche) {
    const d = parseInt(mNoche[1], 10);
    if (d >= 1 && d <= 11) return { hour24: d + 12, minute: 0 };
    if (d === 12) return { hour24: 0, minute: 0 };
  }

  // «las nueve de la noche» (STT suele escribir palabra, no dígito)
  const mNocheWord =
    /\b(?:las\s+)?(una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+de\s+la\s+noche\b/i.exec(
      s
    );
  if (mNocheWord) {
    const d = spanishHourWordTo12(mNocheWord[1]!);
    if (d != null && d >= 1 && d <= 11) return { hour24: d + 12, minute: 0 };
    if (d === 12) return { hour24: 0, minute: 0 };
  }

  // 1–11 de la tarde → 13–23 (viaje de tarde-noche; evita «9 de la tarde» = 9 am)
  const mTarde = /\b(?:las\s+)?(\d{1,2})\s+de\s+la\s+tarde\b/i.exec(s);
  if (mTarde) {
    const d = parseInt(mTarde[1], 10);
    if (d >= 1 && d <= 11) return { hour24: d + 12, minute: 0 };
    if (d === 12) return { hour24: 12, minute: 0 };
  }

  const mTardeWord =
    /\b(?:las\s+)?(una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+de\s+la\s+tarde\b/i.exec(
      s
    );
  if (mTardeWord) {
    const d = spanishHourWordTo12(mTardeWord[1]!);
    if (d != null && d >= 1 && d <= 11) return { hour24: d + 12, minute: 0 };
    if (d === 12) return { hour24: 12, minute: 0 };
  }

  return null;
}

/**
 * Primero intenta hora explícita (24 h, pm, de la noche, etc.).
 * Si no hay, y hay fecha de viaje: «a las 9» sin am/pm → candidatos tarde/mañana según reloj Perú.
 */
export function parseDepartureTimeCandidatesForVoice(
  userText: string,
  travelDate: DateInfo | null
): { hour24: number; minute: number }[] {
  const explicit = parseDepartureTimeHintFromUserText(userText);
  if (explicit) return [explicit];
  if (!travelDate) return [];
  const bare = parseBareHour12FromUserText(userText);
  if (bare == null) return [];
  const pair = orderAmbiguousHour12Candidates(bare, travelDate);
  if (!pair) return [];
  const [a, b] = pair;
  if (a.hour24 === b.hour24 && a.minute === b.minute) return [a];
  return [a, b];
}

/** Una sola hora para TTS / contexto (la primera candidata lógica). */
export function parseDepartureTimeHintForVoice(
  userText: string,
  travelDate: DateInfo | null
): { hour24: number; minute: number } | null {
  const c = parseDepartureTimeCandidatesForVoice(userText, travelDate);
  return c[0] ?? null;
}
