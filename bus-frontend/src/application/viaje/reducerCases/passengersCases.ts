/** Reducer cases del subdominio **Passengers**. */
import type { Passenger, ViajeState } from '@/src/domain/booking/types';

export function applySetPassengers(state: ViajeState, payload: Passenger[]): ViajeState {
  return { ...state, passengers: payload };
}

export function applyUpdatePassenger(state: ViajeState, updated: Passenger): ViajeState {
  const newPassengers = state.passengers.map(p =>
    p.outboundSeatId === updated.outboundSeatId ? updated : p
  );
  return { ...state, passengers: newPassengers };
}
