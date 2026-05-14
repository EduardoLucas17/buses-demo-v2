import { create } from 'zustand';

const TTL_MS = 12_000;

type State = {
  keys: Set<string>;
  /** Marca zonas tocadas por el asistente de voz (se limpia solo al cabo de unos segundos). */
  flash: (keys: string[]) => void;
  /** Limpia resaltados y cancela el temporizador (p. ej. reinicio o atrás). */
  clearFlash: () => void;
  has: (key: string) => boolean;
};

let clearTimer: number | null = null;

export const useKioskAiHighlightStore = create<State>((set, get) => ({
  keys: new Set(),
  has: (key: string) => get().keys.has(key),
  clearFlash: () => {
    if (clearTimer != null) {
      window.clearTimeout(clearTimer);
      clearTimer = null;
    }
    set({ keys: new Set() });
  },
  flash: (incoming: string[]) => {
    if (incoming.length === 0) return;
    set(s => {
      const next = new Set(s.keys);
      for (const k of incoming) next.add(k);
      return { keys: next };
    });
    if (clearTimer != null) window.clearTimeout(clearTimer);
    clearTimer = window.setTimeout(() => {
      set({ keys: new Set() });
      clearTimer = null;
    }, TTL_MS);
  },
}));

/** Suscripción ligera para aplicar clases en componentes. */
export function useKioskAiHighlight(key: string): boolean {
  return useKioskAiHighlightStore(s => s.keys.has(key));
}
