/**
 * Controlador del attractor: monta `<KioskAttractor>` cuando el
 * kiosk está idle por `brand.attractor.idle_seconds` segundos
 * sin interacción del usuario.
 *
 * Comportamiento:
 * - Listener global pointerdown / touchstart resetea timer.
 * - Tras N segundos sin events → muestra attractor.
 * - Al primer touch → oculta attractor + reset trip si no estaba
 *   en WELCOME.
 *
 * Idle disabled si `idle_seconds <= 0`.
 *
 * Z-index: attractor ocupa toda la pantalla con z-modal-backdrop.
 */

import { useCallback, useState } from 'react';
import { dispatchViaje, useViajeStore } from '@/src/application/viaje/viajeStore';
import { useBrand } from '@/src/lib/BrandProvider';
import { KioskAttractor, useIdleReturn } from './KioskAttractor';

export function IdleAttractorController() {
  const brand = useBrand();
  const idleSeconds = brand.attractor.idle_seconds;
  const [showAttractor, setShowAttractor] = useState(false);

  const handleIdle = useCallback(() => {
    const screen = useViajeStore.getState().screen;
    if (screen !== 'WELCOME') {
      // Reset trip — usuario abandonó mid-flow, no dejar booking
      // huérfano cuando otro usuario llegue.
      dispatchViaje({ type: 'RESET' });
    }
    setShowAttractor(true);
  }, []);

  const handleWake = useCallback(() => {
    setShowAttractor(false);
  }, []);

  // Hook que arma listener pointerdown global + resetea timer.
  // Si idleSeconds <= 0 → no-op.
  useIdleReturn(idleSeconds > 0 ? idleSeconds : 0, handleIdle);

  if (!showAttractor) return null;
  return <KioskAttractor onWake={handleWake} />;
}
