import type { ViajeState, ViajeAction } from '@/src/domain/booking/types';
import { reduceViaje } from '@/src/application/viaje/viajeReducerCases';

export { initialViajeState, PAYMENT_TIMER_INITIAL_SECONDS } from '@/src/application/viaje/viajeReducerState';

export function viajeReducer(state: ViajeState, action: ViajeAction): ViajeState {
  return reduceViaje(state, action);
}
