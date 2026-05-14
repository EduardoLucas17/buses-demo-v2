/** Reducer cases del subdominio **Payment / Hold / Timer**. */
import type { ViajeState } from '@/src/domain/booking/types';
import { initialViajeState } from '@/src/application/viaje/viajeReducerState';

export function applySetPaymentSuccess(state: ViajeState, payload: boolean): ViajeState {
  return { ...state, paymentSuccess: payload };
}

export function applySetHoldIds(
  state: ViajeState,
  payload: { outbound: number | null; return: number | null }
): ViajeState {
  return {
    ...state,
    outboundHoldId: payload.outbound,
    returnHoldId: payload.return,
  };
}

export function applySetTimeLeft(state: ViajeState, payload: number): ViajeState {
  return {...state, timeLeft: Math.max(0, payload)};
}

export function applyTickTimer(state: ViajeState): ViajeState {
  return { ...state, timeLeft: Math.max(0, state.timeLeft - 1) };
}

/** Tras caducar la reserva Odoo: mismo origen/destino/fechas y buses del listado; hay que volver a elegir asientos. */
export function applyRecoverFromExpiredHold(
  state: ViajeState,
  payload: { nextScreen: 'BUS_LISTING' | 'SEAT_SELECTION' }
): ViajeState {
  return {
    ...state,
    seats: [],
    seatMapFloors: null,
    seatMapMalla: null,
    selectedSeats: [],
    outboundSelectedSeats: [],
    returnSelectedSeats: [],
    passengers: [],
    outboundHoldId: null,
    returnHoldId: null,
    timeLeft: initialViajeState.timeLeft,
    screen: payload.nextScreen,
  };
}
