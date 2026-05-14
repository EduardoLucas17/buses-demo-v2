import { create } from 'zustand';

/** Orígenes de la capa de carga (prioridad mayor = se muestra encima). */
export type KioskLoadingSourceId =
  | 'route-suspense'
  | 'search-catalog'
  | 'service-search'
  | 'bus-listing'
  | 'seat-map';

const PRIORITY: Record<KioskLoadingSourceId, number> = {
  'route-suspense': 10,
  'search-catalog': 25,
  'bus-listing': 25,
  'seat-map': 25,
  'service-search': 40,
};

type Entry = { title: string; hint: string };

type State = {
  entries: Partial<Record<KioskLoadingSourceId, Entry>>;
  setSource: (id: KioskLoadingSourceId, title: string, hint: string) => void;
  clearSource: (id: KioskLoadingSourceId) => void;
  clearAll: () => void;
};

export function pickTopLoadingMessage(entries: State['entries']): Entry | null {
  let best: { entry: Entry; p: number } | null = null;
  for (const id of Object.keys(entries) as KioskLoadingSourceId[]) {
    const entry = entries[id];
    if (!entry) continue;
    const p = PRIORITY[id] ?? 0;
    if (!best || p > best.p) {
      best = { entry, p };
    }
  }
  return best ? best.entry : null;
}

export const useKioskLoadingLayerStore = create<State>(set => ({
  entries: {},
  setSource: (id, title, hint) =>
    set(s => ({
      entries: { ...s.entries, [id]: { title, hint } },
    })),
  clearSource: id =>
    set(s => {
      const next = { ...s.entries };
      delete next[id];
      return { entries: next };
    }),
  clearAll: () => set({ entries: {} }),
}));

export function getKioskLoadingLayerTopMessage(): Entry | null {
  return pickTopLoadingMessage(useKioskLoadingLayerStore.getState().entries);
}
