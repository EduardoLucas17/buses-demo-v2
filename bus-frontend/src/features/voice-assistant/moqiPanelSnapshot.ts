/**
 * Snapshot del panel Moqi al cerrarlo (sessionStorage): reapertura sin perder último mensaje ni logs.
 * Incluye la pantalla del flujo para alinear contexto al reabrir (asientos vs datos vs pago).
 * Se borra en `KIOSK_VOICE_CONTEXT_RESET` modo `full` (RESET del viaje).
 */

import type { Screen } from '@/src/domain/booking/types';

const STORAGE_KEY = 'kiosk.moqi.panelSnapshot.v1';

export type MoqiPanelSnapshotV1 = {
  v: 1;
  /** Pantalla del viaje al cerrar; si no coincide al reabrir, se regenera el mensaje según el paso actual. */
  flowScreen?: Screen;
  lastMessage: string | null;
  moqiIntroduced: boolean;
  logLines: string[];
  manualTranscript: string;
  savedAt: number;
};

export function saveMoqiPanelSnapshot(data: {
  flowScreen: Screen;
  lastMessage: string | null;
  moqiIntroduced: boolean;
  logLines: string[];
  manualTranscript: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: MoqiPanelSnapshotV1 = {
      v: 1,
      flowScreen: data.flowScreen,
      lastMessage: data.lastMessage,
      moqiIntroduced: data.moqiIntroduced,
      logLines: data.logLines.slice(-40),
      manualTranscript: data.manualTranscript,
      savedAt: Date.now(),
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* quota / private mode */
  }
}

export function loadMoqiPanelSnapshot(): MoqiPanelSnapshotV1 | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<MoqiPanelSnapshotV1>;
    if (p.v !== 1 || typeof p.moqiIntroduced !== 'boolean' || !Array.isArray(p.logLines)) return null;
    return p as MoqiPanelSnapshotV1;
  } catch {
    return null;
  }
}

export function clearMoqiPanelSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* */
  }
}

export function snapshotHasRestorableContent(s: MoqiPanelSnapshotV1): boolean {
  return Boolean(
    (s.lastMessage && s.lastMessage.trim()) ||
      (s.manualTranscript && s.manualTranscript.trim()) ||
      s.moqiIntroduced
  );
}
