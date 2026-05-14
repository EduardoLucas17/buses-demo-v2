import type { ViajeState } from '@/src/domain/booking/types';
import { seatDisplayPricePen } from '@/src/domain/booking/seatPricing';

/**
 * Selectores con referencia estable para `useViajeStore(selector)`.
 * Evita funciones inline `s => …` en cada render: con useSyncExternalStore (React 18+)
 * cambiar la identidad del selector puede dejar instantáneas desincronizadas hasta el próximo remount.
 */

export const selectViajeState = (s: ViajeState): ViajeState => s;

export const selectSeats = (s: ViajeState) => s.seats;

export const selectSelectedSeats = (s: ViajeState) => s.selectedSeats;

export const selectOrigin = (s: ViajeState) => s.origin;

export const selectDestination = (s: ViajeState) => s.destination;

export const selectDate = (s: ViajeState) => s.date;

export const selectRoundTrip = (s: ViajeState) => s.roundTrip;

export const selectReturnDate = (s: ViajeState) => s.returnDate;

export const selectBookingLeg = (s: ViajeState) => s.bookingLeg;

/** Total PEN: asientos de ida ya confirmados + selección actual (ida o vuelta en curso). */
export function selectSeatTotalPen(s: ViajeState): number {
  let sum = 0;
  for (const x of s.outboundSelectedSeats) {
    sum += seatDisplayPricePen(x);
  }
  for (const seat of s.seats) {
    if (seat.status === 'selected') {
      sum += seatDisplayPricePen(seat);
    }
  }
  return sum;
}

export function selectSelectedSeatCount(s: ViajeState): number {
  return s.selectedSeats.length;
}
