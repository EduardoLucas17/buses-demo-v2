/**
 * Dispatch del reducer del viaje. El cuerpo real de cada case vive en
 * `./reducerCases/<subdominio>Cases.ts` — antes el archivo era
 * monolítico (440 LoC, M5 del audit ruflo).
 *
 * Los cases siguen re-exportándose acá mismo para que los tests que
 * los llaman directo (muchos) no tengan que reubicarse en la misma PR.
 */
import type { ViajeState, ViajeAction } from '@/src/domain/booking/types';

import {
  applySetScreen,
  applySetOriginZone,
  applySetDestinationZone,
  applySetOrigin,
  applySetDestination,
  applySetDate,
  applySetRoundTrip,
  applySetReturnDate,
} from '@/src/application/viaje/reducerCases/searchCases';
import {
  applySetSeats,
  applySetSeatMap,
  applySelectBusForLeg,
  applyCommitOutboundSeatSelection,
  applyCommitReturnSeatSelection,
  applyAddSeat,
  applyRemoveSeat,
  applyClearSeats,
} from '@/src/application/viaje/reducerCases/seatsCases';
import {
  applySetPassengers,
  applyUpdatePassenger,
} from '@/src/application/viaje/reducerCases/passengersCases';
import {
  applySetPaymentSuccess,
  applySetHoldIds,
  applySetTimeLeft,
  applyTickTimer,
  applyRecoverFromExpiredHold,
} from '@/src/application/viaje/reducerCases/paymentTimerCases';
import { applyReset } from '@/src/application/viaje/reducerCases/flowCases';

export {
  applySetScreen,
  applySetOriginZone,
  applySetDestinationZone,
  applySetOrigin,
  applySetDestination,
  applySetDate,
  applySetRoundTrip,
  applySetReturnDate,
  applySetSeats,
  applySetSeatMap,
  applySelectBusForLeg,
  applyCommitOutboundSeatSelection,
  applyCommitReturnSeatSelection,
  applyAddSeat,
  applyRemoveSeat,
  applyClearSeats,
  applySetPassengers,
  applyUpdatePassenger,
  applySetPaymentSuccess,
  applySetHoldIds,
  applySetTimeLeft,
  applyTickTimer,
  applyRecoverFromExpiredHold,
  applyReset,
};

export function reduceViaje(state: ViajeState, action: ViajeAction): ViajeState {
  switch (action.type) {
    case 'SET_SCREEN':
      return applySetScreen(state, action.payload);
    case 'SET_ORIGIN_ZONE':
      return applySetOriginZone(state, action.payload);
    case 'SET_DESTINATION_ZONE':
      return applySetDestinationZone(state, action.payload);
    case 'SET_ORIGIN':
      return applySetOrigin(state, action.payload);
    case 'SET_DESTINATION':
      return applySetDestination(state, action.payload);
    case 'SET_DATE':
      return applySetDate(state, action.payload);
    case 'SET_ROUND_TRIP':
      return applySetRoundTrip(state, action.payload);
    case 'SET_RETURN_DATE':
      return applySetReturnDate(state, action.payload);
    case 'SET_SEATS':
      return applySetSeats(state, action.payload);
    case 'SET_SEAT_MAP':
      return applySetSeatMap(state, action.payload);
    case 'SELECT_BUS_FOR_LEG':
      return applySelectBusForLeg(state, action.payload);
    case 'COMMIT_OUTBOUND_SEAT_SELECTION':
      return applyCommitOutboundSeatSelection(state);
    case 'COMMIT_RETURN_SEAT_SELECTION':
      return applyCommitReturnSeatSelection(state);
    case 'ADD_SEAT':
      return applyAddSeat(state, action.payload);
    case 'REMOVE_SEAT':
      return applyRemoveSeat(state, action.payload);
    case 'CLEAR_SEATS':
      return applyClearSeats(state);
    case 'SET_PASSENGERS':
      return applySetPassengers(state, action.payload);
    case 'UPDATE_PASSENGER':
      return applyUpdatePassenger(state, action.payload);
    case 'SET_PAYMENT_SUCCESS':
      return applySetPaymentSuccess(state, action.payload);
    case 'SET_HOLD_IDS':
      return applySetHoldIds(state, action.payload);
    case 'SET_TIME_LEFT':
      return applySetTimeLeft(state, action.payload);
    case 'TICK_TIMER':
      return applyTickTimer(state);
    case 'RESET':
      return applyReset();
    case 'RECOVER_FROM_EXPIRED_HOLD':
      return applyRecoverFromExpiredHold(state, action.payload);
    default:
      return state;
  }
}
