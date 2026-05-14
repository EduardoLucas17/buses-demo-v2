import { create } from 'zustand';
import type { Screen } from '@/src/domain/booking/types';
import type { StaleHelpTargetId } from '@/src/application/kiosk/kioskStaleHelpIds';

const IDLE_BLOCKED_MS = 10_000;
const CONFUSED_TAP_THRESHOLD = 5;
const CONFUSED_TAP_WINDOW_MS = 8_000;
/** Tras varios taps sin avanzar: mostrar ayuda tras esta pausa (sin toques). */
const CONFUSED_PAUSE_MS = 4_000;

export type StaleHelpBlocker = { id: StaleHelpTargetId; resolved: boolean };

export type StaleHelpRegistration = {
  screen: Screen;
  canProceed: boolean;
  /** Orden de lectura: el primero no resuelto es el que se resalta. */
  blockers: StaleHelpBlocker[];
};

type State = {
  registration: StaleHelpRegistration | null;
  lastActivityTs: number;
  tapTs: number[];
  activeTargetId: StaleHelpTargetId | null;

  setRegistration: (next: StaleHelpRegistration | null) => void;
  recordActivity: () => void;
  recordTap: () => void;
  tick: () => void;
};

export const useKioskStaleHelpStore = create<State>((set, get) => ({
  registration: null,
  lastActivityTs: Date.now(),
  tapTs: [],
  activeTargetId: null,

  setRegistration: next =>
    set(s => {
      const prevScreen = s.registration?.screen;
      const nextScreen = next?.screen;
      return {
        registration: next,
        activeTargetId: nextScreen !== prevScreen ? null : s.activeTargetId,
        tapTs: nextScreen !== prevScreen ? [] : s.tapTs,
      };
    }),

  recordActivity: () => set({ lastActivityTs: Date.now() }),

  recordTap: () =>
    set(s => ({
      tapTs: [...s.tapTs, Date.now()],
      lastActivityTs: Date.now(),
    })),

  tick: () => {
    const { registration, lastActivityTs, tapTs } = get();
    const now = Date.now();
    const recentTaps = tapTs.filter(t => now - t < CONFUSED_TAP_WINDOW_MS);

    if (!registration || registration.screen === 'WELCOME') {
      set({ activeTargetId: null, tapTs: recentTaps });
      return;
    }
    if (registration.canProceed) {
      set({ activeTargetId: null, tapTs: recentTaps });
      return;
    }

    const firstMissing = registration.blockers.find(b => !b.resolved)?.id ?? null;
    if (!firstMissing) {
      set({ activeTargetId: null, tapTs: recentTaps });
      return;
    }

    const idleMs = now - lastActivityTs;
    const confused = recentTaps.length >= CONFUSED_TAP_THRESHOLD;
    let show = false;
    if (confused && idleMs >= CONFUSED_PAUSE_MS) {
      show = true;
    } else if (!confused && idleMs >= IDLE_BLOCKED_MS) {
      show = true;
    }

    set({
      activeTargetId: show ? firstMissing : null,
      tapTs: recentTaps,
    });
  },
}));
