import type { Bus } from '@/src/domain/booking/types';
import { parseTimeToHm } from '@/src/domain/booking/tripSchedule';

/**
 * Algunos backends envían `9:00 PM`; `parseTimeToHm` solo entiende `HH:MM` y devolvía 00:00.
 */
function parseBusDepartureClockToHm(raw: string): { h: number; m: number } {
  const t = raw.trim();
  const m12 = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)?\s*$/i.exec(t);
  if (m12) {
    let h = parseInt(m12[1]!, 10);
    const min = parseInt(m12[2]!, 10);
    const suf = (m12[3] ?? '').toLowerCase().replace(/\s|\./g, '');
    if (suf === 'pm' || suf === 'p') {
      h = h === 12 ? 12 : h + 12;
    } else if (suf === 'am' || suf === 'a') {
      h = h === 12 ? 0 : h;
    }
    return {
      h: Math.min(23, Math.max(0, h)),
      m: Math.min(59, Math.max(0, min)),
    };
  }
  return parseTimeToHm(t);
}

export function departureMinutesFromMidnight(bus: Bus): number | null {
  const raw = bus.departureTime?.trim();
  if (!raw) return null;
  const { h, m } = parseBusDepartureClockToHm(bus.departureTime);
  return h * 60 + m;
}

/**
 * Elige el índice del servicio cuya salida coincide o está más cerca de la hora pedida (mismo día).
 */
export function findBusIndexClosestToDeparture(
  buses: Bus[],
  hour24: number,
  minute: number
): { index: number; deltaMinutes: number } | null {
  if (buses.length === 0) return null;
  const h = Math.min(23, Math.max(0, Math.floor(hour24)));
  const mi = Math.min(59, Math.max(0, Math.floor(minute)));
  const target = h * 60 + mi;
  let bestIdx = 0;
  let bestDelta = Infinity;
  for (let i = 0; i < buses.length; i++) {
    const bm = departureMinutesFromMidnight(buses[i]!);
    if (bm === null) continue;
    const d = Math.abs(bm - target);
    if (d < bestDelta) {
      bestDelta = d;
      bestIdx = i;
    }
  }
  if (bestDelta === Infinity) return null;
  return { index: bestIdx, deltaMinutes: bestDelta };
}

/**
 * Misma hora pedida vs salida del bus (voz «9 pm» ↔ 21:00): tolerancia en minutos.
 * Voz «9 de la noche» vs salida 21:05 u horarios API con pequeño desfase.
 */
export const VOICE_DEPARTURE_MATCH_MAX_DELTA_MINUTES = 12;

/** Solo si hay coincidencia dentro del umbral; si no, `null` (no abrir otro horario «parecido»). */
export function findBusIndexMatchingDeparture(
  buses: Bus[],
  hour24: number,
  minute: number,
  maxDeltaMinutes: number = VOICE_DEPARTURE_MATCH_MAX_DELTA_MINUTES
): { index: number; deltaMinutes: number } | null {
  const found = findBusIndexClosestToDeparture(buses, hour24, minute);
  if (!found || found.deltaMinutes > maxDeltaMinutes) return null;
  return found;
}
