import { seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import type { Seat } from '@/src/types';

export function totalSeatSelectionEstimate(selectedSeats: Seat[]): number {
  return selectedSeats.reduce((sum, s) => sum + seatDisplayPricePen(s), 0);
}

/** Ida + vuelta (mismos pasajeros, dos tramos). */
export function totalRoundTripSeatsEstimate(outbound: Seat[], returnLeg: Seat[]): number {
  return totalSeatSelectionEstimate(outbound) + totalSeatSelectionEstimate(returnLeg);
}
