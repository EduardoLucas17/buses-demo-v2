import { useEffect } from 'react';
import { useKioskUiStore } from '@/src/application/kiosk/kioskUiStore';

/**
 * Publica si el teclado virtual está visible (p. ej. para subir el asistente Moqi).
 * Llamar desde cada pantalla que monte `VirtualKeyboard`; al desmontar se limpia a `false`.
 */
export function useSyncVirtualKeyboardPresence(isOpen: boolean): void {
  const set = useKioskUiStore(s => s.setVirtualKeyboardOpen);

  useEffect(() => {
    set(isOpen);
    return () => set(false);
  }, [isOpen, set]);
}
