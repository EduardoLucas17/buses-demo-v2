import { useEffect, useRef, useState } from 'react';
import type { Screen } from '@/src/domain/booking/types';

/**
 * Reset silencioso del kiosco tras inactividad larga en WELCOME.
 *
 * Extraído del god-component `VoiceRobotAssistant.tsx` (C2 del audit
 * ruflo) — parte de la serie de extracciones progresivas, junto a
 * `useVoiceRobotDrag`.
 *
 * Responsabilidad única: si el usuario dejó el kiosco en WELCOME
 * quieto `timeoutMs`, disparar `onIdle()`. Cualquier `pointerdown`
 * reinicia la cuenta. Fuera de WELCOME no hace nada.
 *
 * Por qué el hook no cambia `open` / `lastMessage` directamente:
 * esas son decisiones del componente dueño del panel. El hook solo
 * expone un gancho (`onIdle`) y deja que el caller decida qué
 * apagar — más testeable, y el caller puede combinar con otros
 * efectos que también quieren «volver a Welcome».
 *
 * `shouldSkipFire` se evalúa **en el momento** del disparo (no al
 * programar el timer): el usuario puede haber abierto el panel entre
 * medio, y no queremos pisarlo con un reset silencioso. Los callbacks
 * se leen desde `latest refs` para no invalidar el efecto en cada
 * render del componente (evita reagendar el timer a cada tick).
 */

export interface UseVoiceWelcomeIdleResetParams {
  screen: Screen;
  timeoutMs: number;
  /** Se evalúa al disparar. Si devuelve true, se omite el reset. */
  shouldSkipFire: () => boolean;
  /** Disparado cuando el kiosco está genuinamente quieto. */
  onIdle: () => void;
}

export interface UseVoiceWelcomeIdleResetResult {
  /**
   * Reinicia el contador desde afuera — útil tras un RESET del flujo,
   * donde el componente quiere empezar la cuenta de cero sin esperar
   * al próximo `pointerdown`.
   */
  restartIdleTimer: () => void;
}

export function useVoiceWelcomeIdleReset({
  screen,
  timeoutMs,
  shouldSkipFire,
  onIdle,
}: UseVoiceWelcomeIdleResetParams): UseVoiceWelcomeIdleResetResult {
  const shouldSkipRef = useRef(shouldSkipFire);
  const onIdleRef = useRef(onIdle);
  shouldSkipRef.current = shouldSkipFire;
  onIdleRef.current = onIdle;

  /**
   * Contador que fuerza re-programar el timer cuando el usuario toca
   * la pantalla — se usa como dep del efecto de scheduling.
   */
  const [restartKey, setRestartKey] = useState(0);

  useEffect(() => {
    if (screen !== 'WELCOME') return undefined;

    let timeoutId: number | undefined;

    const clear = (): void => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
        timeoutId = undefined;
      }
    };

    const schedule = (): void => {
      clear();
      timeoutId = window.setTimeout(() => {
        timeoutId = undefined;
        if (shouldSkipRef.current()) return;
        onIdleRef.current();
        /** Bump para que un siguiente ciclo se agende si el onIdle
         *  deja al usuario en WELCOME (caso típico). */
        setRestartKey(k => k + 1);
      }, timeoutMs);
    };

    schedule();

    const onPointerDown = (): void => {
      setRestartKey(k => k + 1);
    };
    window.addEventListener('pointerdown', onPointerDown, { capture: true });

    return () => {
      clear();
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [screen, restartKey, timeoutMs]);

  return {
    restartIdleTimer: () => setRestartKey(k => k + 1),
  };
}
