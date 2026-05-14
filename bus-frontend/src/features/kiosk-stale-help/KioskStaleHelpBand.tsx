import type { ReactNode } from 'react';
import { useKioskStaleHelpStore } from '@/src/application/kiosk/kioskStaleHelpStore';
import type { StaleHelpTargetId } from '@/src/application/kiosk/kioskStaleHelpIds';

type Props = {
  id: StaleHelpTargetId;
  className?: string;
  children: ReactNode;
};

/**
 * Envuelve un bloque que puede resaltarse cuando el usuario lleva tiempo bloqueado o “perdido” (capa A).
 */
export function KioskStaleHelpBand({ id, className = '', children }: Props) {
  const active = useKioskStaleHelpStore(s => s.activeTargetId === id);
  return (
    <div
      data-kiosk-stale-help={id}
      className={`${className} motion-reduce:transition-none ${active ? 'kiosk-stale-help-active' : ''}`}
    >
      {children}
    </div>
  );
}
