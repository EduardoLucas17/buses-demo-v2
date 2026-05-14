import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';

/**
 * Puente *solo* para callers asíncronos que corren fuera del árbol React
 * (voice planner que dispatchea desde un timeout, seat-hold confirmation
 * que corre después de un await, etc.) y no pueden usar `useContext`.
 *
 * El único escritor legítimo es `KioskBookingProvider`, que llama a
 * `__bridgeSetKioskBookingPort` en un efecto cuando se monta. Esto
 * reemplaza al `kioskBookingPortRegistry` viejo — que era un service
 * locator mutable global (M7 del audit ruflo), sin dueño claro.
 *
 * Este módulo es una *capa de emergencia*: preferí `useKioskBooking()`
 * en cualquier componente o hook. Si te encontrás llamando
 * `kioskPortAsync()` desde una función pura, probablemente esa función
 * debería recibir `port` como parámetro.
 */

let current: KioskBookingPort | null = null;

/** Solo debería ser llamado por `KioskBookingProvider`. */
export function __bridgeSetKioskBookingPort(port: KioskBookingPort | null): void {
  current = port;
}

/**
 * Devuelve el port actual. Lanza si nadie lo configuró todavía — lo que
 * en la práctica solo pasa si corrés una pipeline async antes de
 * montar el árbol (no debería ocurrir en el kiosco real).
 */
export function kioskPortAsync(): KioskBookingPort {
  if (!current) {
    throw new Error(
      '[kiosk] Port no disponible fuera del árbol React todavía. Montá <KioskBookingProvider port={…}> antes de invocar callers asíncronos.'
    );
  }
  return current;
}

/** Para tests que necesiten resetear el estado entre suites. */
export function __bridgeResetForTests(): void {
  current = null;
}
