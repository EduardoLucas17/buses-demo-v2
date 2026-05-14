/**
 * Telemetría ligera sin PII: solo paso, tipo de evento y códigos genéricos.
 * Persistido en sessionStorage para inspección local o envío futuro a analytics.
 */
const STORAGE_KEY = 'rapitech.kiosk.telemetry.v1';
const MAX_EVENTS = 80;

export type KioskTelemetryPayload =
  | { kind: 'screen'; screen: string }
  | { kind: 'error'; step: string; code?: string }
  | { kind: 'payment_method'; method: 'yape' | 'card' };

function readQueue(): object[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordKioskTelemetry(payload: KioskTelemetryPayload): void {
  const entry = { ...payload, t: Date.now() };
  try {
    const q = readQueue();
    q.push(entry);
    while (q.length > MAX_EVENTS) {
      q.shift();
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(q));
  } catch {
    /* quota / private mode */
  }
  if (import.meta.env.DEV) {
    console.debug('[kiosk telemetry]', entry);
  }
}

export function getKioskTelemetrySnapshot(): object[] {
  return readQueue();
}
