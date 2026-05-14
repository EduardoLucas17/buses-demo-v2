import { useEffect, useMemo, useRef, useState } from 'react';
import type { TFunction } from 'i18next';

/**
 * Mientras Rumi trabaja (llamando a Gemini, buscando horarios, etc.) el
 * globo muestra un texto rotativo que cambia cada ~900 ms — da la
 * sensación de que está «consultando» en vez de un único «Pensando…»
 * estático.
 *
 * Extraído de `VoiceRobotAssistant.tsx` (C2 del audit ruflo). El hook
 * solo expone el texto actual; los tiempos y las claves i18n quedan
 * encapsuladas.
 */

const BUSY_ROTATE_MS = 900;

const BUSY_I18N_KEYS = [
  'voiceAssistant.busyRotating.think',
  'voiceAssistant.busyRotating.searching',
  'voiceAssistant.busyRotating.comparing',
  'voiceAssistant.busyRotating.almost',
] as const;

export function useMoqiBusyRotation(params: {
  busy: boolean;
  t: TFunction;
  /** Se usa cuando aún no hay texto rotativo disponible (primer tick). */
  fallbackI18nKey?: string;
}): string {
  const { busy, t, fallbackI18nKey = 'voiceAssistant.working' } = params;

  const busyIdxRef = useRef(0);
  const [busyTextIdx, setBusyTextIdx] = useState(0);

  useEffect(() => {
    if (!busy) {
      busyIdxRef.current = 0;
      setBusyTextIdx(0);
      return;
    }
    const id = window.setInterval(() => {
      busyIdxRef.current += 1;
      setBusyTextIdx(busyIdxRef.current);
    }, BUSY_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [busy]);

  const rotation = useMemo(() => BUSY_I18N_KEYS.map(k => t(k)), [t]);

  return (
    rotation[busyTextIdx % rotation.length] ?? t(fallbackI18nKey)
  );
}
