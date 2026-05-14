/** Cases de control de flujo: reset total. `applySetScreen` vive con searchCases. */
import type { ViajeState } from '@/src/domain/booking/types';
import { initialViajeState } from '@/src/application/viaje/viajeReducerState';

export function applyReset(): ViajeState {
  return {
    ...initialViajeState,
    seats: [],
    seatMapFloors: null,
    seatMapMalla: null,
  };
}
