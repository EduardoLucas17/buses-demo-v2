/**
 * Store que rastrea el estado del bootstrap Odoo.
 *
 * `main.tsx` setea `started` al arrancar, `success` o `failed` al
 * completar. Si `failed` y el `BootFailureScreen` está montado, éste
 * decide qué tier mostrar según `Date.now() - startedAtMs`.
 */

import { create } from 'zustand';

export type BootStatus = 'idle' | 'pending' | 'success' | 'failed';

interface BootStatusStore {
  status: BootStatus;
  startedAtMs: number;
  errorMessage: string | null;
  setStarted: () => void;
  setSuccess: () => void;
  setFailed: (message?: string) => void;
  retry: () => void;
}

export const useBootStatusStore = create<BootStatusStore>(set => ({
  status: 'idle',
  startedAtMs: 0,
  errorMessage: null,
  setStarted: () =>
    set({ status: 'pending', startedAtMs: Date.now(), errorMessage: null }),
  setSuccess: () => set({ status: 'success' }),
  setFailed: (message?: string) =>
    set({ status: 'failed', errorMessage: message ?? null }),
  retry: () =>
    set({ status: 'pending', startedAtMs: Date.now(), errorMessage: null }),
}));

/** API imperativa para usar desde main.tsx (fuera de React). */
export const bootStatus = {
  setStarted: () => useBootStatusStore.getState().setStarted(),
  setSuccess: () => useBootStatusStore.getState().setSuccess(),
  setFailed: (msg?: string) => useBootStatusStore.getState().setFailed(msg),
};
