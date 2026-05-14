import type { Passenger, Seat } from '@/src/domain/booking/types';
import { seatDisplayPricePen } from '@/src/domain/booking/seatPricing';

/** Total PEN del viaje actual (ida ± vuelta) para cobrar en Mercado Pago. */
export function paymentTripTotalPen(
  passengers: Passenger[],
  outboundSelectedSeats: Seat[],
  returnSelectedSeats: Seat[]
): number {
  const seatOut = (id: string) => outboundSelectedSeats.find(s => s.id === id);
  const seatRet = (id: string | null) => (id ? returnSelectedSeats.find(s => s.id === id) : undefined);
  return passengers.reduce((sum, p) => {
    const o = seatOut(p.outboundSeatId);
    const r = p.returnSeatId ? seatRet(p.returnSeatId) : undefined;
    return sum + (o ? seatDisplayPricePen(o) : 0) + (r ? seatDisplayPricePen(r) : 0);
  }, 0);
}
