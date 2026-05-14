import { useViajeStore } from '@/src/application/viaje/viajeStore';

const INGEST_PATH = '/__kiosk_moqi_log';

export type MoqiLogEntry = {
  ts: string;
  type: 'speech' | 'event' | 'user';
  screen?: string;
  lang?: string;
  text?: string;
  kind?: string;
  detail?: Record<string, unknown>;
};

function nowIso(): string {
  return new Date().toISOString();
}

function currentScreen(): string {
  try {
    return useViajeStore.getState().screen;
  } catch {
    return '?';
  }
}

/** Envía la entrada al servidor de Vite (dev/preview), que la escribe en `logs/moqi-voice.log`. Fuera de Vite, falla en silencio. */
function ingest(entry: MoqiLogEntry): void {
  if (typeof window === 'undefined') return;
  void fetch(INGEST_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  }).catch(() => {
    /* p. ej. build estático sin middleware */
  });
}

/** Transcripción enviada al pipeline de voz (mic o texto). */
export function appendMoqiUserLog(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  ingest({
    ts: nowIso(),
    type: 'user',
    screen: currentScreen(),
    text: trimmed,
  });
}

/** Toda locución del asistente (TTS Moqi). */
export function appendMoqiSpeechLog(text: string, lang: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  ingest({
    ts: nowIso(),
    type: 'speech',
    screen: currentScreen(),
    lang,
    text: trimmed,
  });
}

/** Eventos de depuración: fallos de ciudad, errores de pipeline, etc. */
export function appendMoqiEventLog(kind: string, detail?: Record<string, unknown>): void {
  ingest({
    ts: nowIso(),
    type: 'event',
    screen: currentScreen(),
    kind,
    detail,
  });
}
