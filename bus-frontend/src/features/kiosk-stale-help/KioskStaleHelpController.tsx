import { useEffect } from 'react';
import { useKioskStaleHelpStore } from '@/src/application/kiosk/kioskStaleHelpStore';

const TICK_MS = 400;

/**
 * Escucha actividad global y avanza el reloj heurístico. Montar una sola vez bajo la raíz de la app.
 */
export function KioskStaleHelpController() {
  const tick = useKioskStaleHelpStore(s => s.tick);
  const recordActivity = useKioskStaleHelpStore(s => s.recordActivity);
  const recordTap = useKioskStaleHelpStore(s => s.recordTap);

  useEffect(() => {
    const id = window.setInterval(() => {
      tick();
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [tick]);

  useEffect(() => {
    const onPointerDown = (): void => {
      recordTap();
    };
    const onScroll = (): void => {
      recordActivity();
    };
    const onKey = (): void => {
      recordActivity();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [recordActivity, recordTap]);

  return null;
}
