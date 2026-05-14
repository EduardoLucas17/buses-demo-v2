/**
 * AI agentic state store — coordina la visual layer (BorderBeam,
 * TravelingGlow, AiStatusStrip) con el `voiceExecutor`.
 *
 * Mientras el agente IA actúa sobre el kiosk, este store dicta:
 * - Qué field tiene el glow activo (`filling-field`).
 * - Cuál acaba de completarse (`completed-field`).
 * - Si el agente está pensando / planeando (`planning`).
 * - Si hay error (`error`).
 *
 * El voiceExecutor llama `setState` antes/después de cada
 * dispatch action que toca un field. La UI consume vía
 * `useAiHighlight()` y reacciona.
 */

import { create } from 'zustand';

export type AiActionState =
  | { kind: 'idle' }
  | { kind: 'planning'; label: string }
  | { kind: 'filling-field'; fieldKey: string; valuePreview: string }
  | { kind: 'completed-field'; fieldKey: string }
  | { kind: 'error'; message: string };

interface AiHighlightStore {
  state: AiActionState;
  /** Histórico de fields completados durante el turno actual.
   *  Auto-flush tras `IDLE_FLUSH_MS` sin nuevas actions. */
  completedFields: string[];
  setState: (state: AiActionState) => void;
  reset: () => void;
}

const IDLE_FLUSH_MS = 8_000;
let flushTimer: number | undefined;

function scheduleFlush(reset: () => void) {
  if (flushTimer) window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(reset, IDLE_FLUSH_MS);
}

export const useAiHighlightStore = create<AiHighlightStore>((set, get) => ({
  state: { kind: 'idle' },
  completedFields: [],
  setState: next => {
    const reset = () => {
      set({ state: { kind: 'idle' }, completedFields: [] });
    };
    if (next.kind === 'completed-field') {
      const prev = get().completedFields;
      set({
        state: next,
        completedFields: prev.includes(next.fieldKey)
          ? prev
          : [...prev, next.fieldKey],
      });
    } else if (next.kind === 'idle') {
      reset();
      return;
    } else {
      set({ state: next });
    }
    scheduleFlush(reset);
  },
  reset: () => {
    if (flushTimer) window.clearTimeout(flushTimer);
    set({ state: { kind: 'idle' }, completedFields: [] });
  },
}));

/**
 * Hook React reactivo al state. Componentes que necesiten el state
 * actual (BorderBeam visible? cuál field?) usan esto.
 */
export function useAiHighlight(): AiActionState {
  return useAiHighlightStore(s => s.state);
}

/**
 * Helper imperativo para `voiceExecutor` — se llama desde código
 * no-React (hooks no aplican).
 */
export const aiHighlight = {
  setState(s: AiActionState) {
    useAiHighlightStore.getState().setState(s);
  },
  reset() {
    useAiHighlightStore.getState().reset();
  },
};
