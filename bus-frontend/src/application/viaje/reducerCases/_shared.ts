import type { DateInfo, ViajeState } from '@/src/domain/booking/types';

const MONTH_ORDER = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'] as const;

export function dateInfoTs(d: DateInfo, year = 2026): number {
  const m = MONTH_ORDER.indexOf(d.month as (typeof MONTH_ORDER)[number]);
  const day = parseInt(d.day, 10) || 1;
  if (m < 0) return 0;
  return new Date(year, m, day).getTime();
}

/** Ida permite hasta 5 pasajeros; vuelta debe coincidir con los ya elegidos. */
export function maxSelectableSeats(state: ViajeState): number {
  if (state.bookingLeg === 'return') {
    return Math.max(0, state.passengers.length);
  }
  return 5;
}
