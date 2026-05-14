import type { Bus, DateInfo } from '@/src/domain/booking/types';
import { dateInfoToDate } from '@/src/domain/booking/dateInfo';

const DEFAULT_YEAR = 2026;

/** Interpreta "21:30", "9:30", "21:30:00". */
export function parseTimeToHm(timeStr: string): { h: number; m: number } {
  const t = timeStr.trim();
  if (!t) return { h: 0, m: 0 };
  const m24 = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t);
  if (m24) {
    const h = Math.min(23, Math.max(0, parseInt(m24[1], 10)));
    const min = Math.min(59, Math.max(0, parseInt(m24[2], 10)));
    return { h, m: min };
  }
  return { h: 0, m: 0 };
}

/** Formato Odoo tipo `13h,30m` o `02h,15m`. */
export function parseDurationToMs(duration: string): number | null {
  const s = duration.trim();
  if (!s) return null;
  const hm = /(\d+)\s*h\s*,\s*(\d+)\s*m/i.exec(s);
  if (hm) {
    const h = parseInt(hm[1], 10);
    const m = parseInt(hm[2], 10);
    return (h * 3600 + m * 60) * 1000;
  }
  const hOnly = /^(\d+)\s*h\s*$/i.exec(s);
  if (hOnly) {
    return parseInt(hOnly[1], 10) * 3600 * 1000;
  }
  const hms = /^(\d+):(\d{2}):(\d{2})$/.exec(s);
  if (hms) {
    const h = parseInt(hms[1], 10);
    const m = parseInt(hms[2], 10);
    const sec = parseInt(hms[3], 10);
    return (h * 3600 + m * 60 + sec) * 1000;
  }
  return null;
}

/** Salida local del servicio en la fecha de viaje indicada. */
export function getTripDepartureDateTime(
  journeyDate: DateInfo,
  bus: Bus,
  year = DEFAULT_YEAR
): Date {
  const dayStart = dateInfoToDate(journeyDate, year);
  const { h, m } = parseTimeToHm(bus.departureTime);
  const d = new Date(dayStart);
  d.setHours(h, m, 0, 0);
  return d;
}

/**
 * Llegada local estimada: `arrivalTime` en la fecha de viaje (o día siguiente si cruza medianoche);
 * si no hay hora útil, usa `duration` respecto a la salida.
 */
export function getTripArrivalDateTime(
  journeyDate: DateInfo,
  bus: Bus,
  year = DEFAULT_YEAR
): Date {
  const depart = getTripDepartureDateTime(journeyDate, bus, year);
  const trimmed = bus.arrivalTime?.trim() ?? '';

  if (!trimmed || trimmed === '00:00') {
    const durMs = parseDurationToMs(bus.duration);
    if (durMs != null && durMs > 0) {
      return new Date(depart.getTime() + durMs);
    }
  }

  const arrHm = parseTimeToHm(trimmed);
  const arrival = new Date(dateInfoToDate(journeyDate, year));
  arrival.setHours(arrHm.h, arrHm.m, 0, 0);
  if (arrival.getTime() <= depart.getTime()) {
    arrival.setDate(arrival.getDate() + 1);
  }
  return arrival;
}
