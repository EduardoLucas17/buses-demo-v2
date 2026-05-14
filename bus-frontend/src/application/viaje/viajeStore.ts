import { create } from 'zustand';
import type { ViajeAction, ViajeState } from '@/src/domain/booking/types';
import { invalidateAllKioskDataCaches } from '@/src/application/kiosk/kioskDataCaches';
import { KIOSK_VOICE_CONTEXT_RESET } from '@/src/shared/events/kioskVoiceEvents';
import { initialViajeState, viajeReducer } from '@/src/application/viaje/viajeReducer';

export const useViajeStore = create<ViajeState>(() => ({
  ...initialViajeState,
}));

export function dispatchViaje(action: ViajeAction): void {
  useViajeStore.setState(s => viajeReducer(s, action), true);
  if (action.type === 'RESET') {
    invalidateAllKioskDataCaches();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(KIOSK_VOICE_CONTEXT_RESET, { detail: { mode: 'full' } })
      );
    }
  }
}
