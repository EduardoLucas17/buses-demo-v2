import type { DateInfo } from '@/src/domain/booking/types';
import { formatDateInfoLabel, dateInfoToDate } from '@/src/domain/booking/dateInfo';

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Fichas rápidas de ida desde `now`.
 * Por defecto 6 ítems (+ botón «Otro» = 7 huecos en solo ida ancho completo).
 * En columnas estrechas (ida+vuelta) usar `presetCount` 3.
 */
export function getIdaQuickDates(now = new Date(), presetCount = 6): DateInfo[] {
  const n = Math.max(1, Math.min(12, presetCount));
  return Array.from({ length: n }, (_, offset) => {
    const d = addDays(now, offset);
    const day = d.getDate();
    const monthIndex = d.getMonth();
    const base = formatDateInfoLabel(day, monthIndex);
    if (offset === 0) {
      return { ...base, label: 'HOY' };
    }
    if (offset === 1) {
      return { ...base, label: 'MAÑANA' };
    }
    return base;
  });
}

/**
 * Tres fechas de vuelta a partir de la **fecha de ida** (mismo día, +1, +2),
 * no desde hoy — la vuelta no puede ser antes que la ida.
 */
export function getReturnQuickDates(idaDateInfo: DateInfo, year = 2026): DateInfo[] {
  const base = dateInfoToDate(idaDateInfo, year);
  base.setHours(0, 0, 0, 0);
  return [0, 1, 2].map(offset => {
    const d = addDays(base, offset);
    const day = d.getDate();
    const monthIndex = d.getMonth();
    const baseInfo = formatDateInfoLabel(day, monthIndex);
    const label =
      offset === 0 ? 'Mismo día' : offset === 1 ? '+1 día' : '+2 días';
    return {...baseInfo, label};
  });
}
