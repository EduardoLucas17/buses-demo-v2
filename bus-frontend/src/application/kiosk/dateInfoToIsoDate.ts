import type { DateInfo } from '@/src/domain/booking/types';
import { dateInfoToDate } from '@/src/domain/booking/dateInfo';

/** Fecha ISO `YYYY-MM-DD` para `journey_date` / `return_date` en Odoo. */
export function dateInfoToIsoDate(d: DateInfo, year = 2026): string {
  const dt = dateInfoToDate(d, year);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
