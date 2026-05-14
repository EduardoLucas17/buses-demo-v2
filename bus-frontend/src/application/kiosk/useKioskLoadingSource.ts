import { useLayoutEffect } from 'react';
import type { KioskLoadingSourceId } from '@/src/application/kiosk/kioskLoadingLayerStore';
import { useKioskLoadingLayerStore } from '@/src/application/kiosk/kioskLoadingLayerStore';

/**
 * Registra un mensaje en la capa global de carga; al desactivar o desmontar, lo retira.
 * Misma superficie visual: solo cambian título/subtítulo.
 */
export function useKioskLoadingSource(
  id: KioskLoadingSourceId,
  active: boolean,
  title: string,
  hint: string
): void {
  useLayoutEffect(() => {
    const store = useKioskLoadingLayerStore.getState();
    if (!active) {
      store.clearSource(id);
      return;
    }
    store.setSource(id, title, hint);
    return () => {
      useKioskLoadingLayerStore.getState().clearSource(id);
    };
  }, [id, active, title, hint]);
}
