import { useEffect, useRef } from 'react';
import { dispatchViaje } from '@/src/application/viaje/viajeStore';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';

/**
 * Pide +N segundos al hold Odoo cuando el countdown del pago baja de
 * un umbral (default 60 s). Solo dispara **una vez** por ciclo de
 * countdown — si el backend rechaza (por ejemplo, el hold ya caducó),
 * no reintenta para no spamear el servidor ni enmascarar el problema.
 *
 * Motivación (audit ruflo #4, rama frontend): en el kiosko el cliente
 * puede trabarse completando Yape o tarjeta; ampliar el TTL da margen
 * sin obligarlo a empezar de nuevo. Contrapartida del `bus_hold_extend`
 * que el dispatcher WhatsApp ya usa desde Phase 3.
 *
 * El hook actualiza `timeLeft` en el store con el remanente que
 * devuelve el servidor — así la UI refleja el número real de segundos
 * vigentes, no uno optimista sumado localmente.
 */

export interface UsePaymentHoldAutoExtendParams {
  port: KioskBookingPort;
  /** `true` si el screen actual es PAYMENT y el pago aún no cerró. */
  enabled: boolean;
  holdId: number | null;
  timeLeft: number;
  /** Por defecto 60 — bajo ese punto ya empieza a preocupar al usuario. */
  thresholdSeconds?: number;
  /** Por defecto 120 — la misma cantidad que usa el dispatcher Yape. */
  extendBySeconds?: number;
}

export function usePaymentHoldAutoExtend(params: UsePaymentHoldAutoExtendParams): void {
  const {
    port,
    enabled,
    holdId,
    timeLeft,
    thresholdSeconds = 60,
    extendBySeconds = 120,
  } = params;

  /**
   * Ref para saber si ya extendimos este ciclo. Se resetea cuando el
   * countdown vuelve a estar por encima del umbral (p. ej. tras la
   * propia extensión o tras un reset del viaje).
   */
  const extendedThisCycleRef = useRef(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled || holdId == null) {
      extendedThisCycleRef.current = false;
      return;
    }
    if (timeLeft > thresholdSeconds) {
      /** El ciclo "sano": si volvió a estar alto (post-extensión), permitimos otra si vuelve a bajar. */
      extendedThisCycleRef.current = false;
      return;
    }
    if (timeLeft <= 0) {
      /** Caducó — el propio backend ya liberaría los asientos, no intentamos extender. */
      return;
    }
    if (extendedThisCycleRef.current || inFlightRef.current) return;

    inFlightRef.current = true;
    extendedThisCycleRef.current = true;

    void port
      .holdExtend({ hold_id: holdId, additional_seconds: extendBySeconds })
      .then(result => {
        dispatchViaje({
          type: 'SET_TIME_LEFT',
          payload: result.ttl_seconds_remaining,
        });
      })
      .catch(() => {
        /**
         * No pasa nada si falla: puede ser `HOLD_EXPIRED` (el hold se
         * liberó entre medio) o red. El countdown local sigue corriendo
         * y si llega a 0 el flujo normal del screen avisa al usuario.
         * No reintentamos — `extendedThisCycleRef` queda en `true`
         * hasta que `timeLeft` vuelva a subir.
         */
      })
      .finally(() => {
        inFlightRef.current = false;
      });
  }, [enabled, holdId, timeLeft, thresholdSeconds, extendBySeconds, port]);
}
