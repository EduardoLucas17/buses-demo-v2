import { useEffect, useMemo } from 'react';
import { useKioskStaleHelpStore } from '@/src/application/kiosk/kioskStaleHelpStore';
import type { Screen } from '@/src/domain/booking/types';
import type { StaleHelpBlocker } from '@/src/application/kiosk/kioskStaleHelpStore';

type Options = {
  enabled: boolean;
  screen: Screen;
  canProceed: boolean;
  blockers: StaleHelpBlocker[];
};

/**
 * Registra en el motor heurístico qué falta por pantalla. Desmontaje → limpia registro.
 * Los `blockers` deben estar memoizados en el caller para no resetear el estado interno en cada render.
 */
export function useKioskStaleHelpRegistration({ enabled, screen, canProceed, blockers }: Options): void {
  const setRegistration = useKioskStaleHelpStore(s => s.setRegistration);

  const payload = useMemo(() => {
    if (!enabled) return null;
    return { screen, canProceed, blockers };
  }, [enabled, screen, canProceed, blockers]);

  useEffect(() => {
    setRegistration(payload);
    return () => setRegistration(null);
  }, [payload, setRegistration]);
}
