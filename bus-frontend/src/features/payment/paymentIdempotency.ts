/**
 * Generador de referencias únicas para el flujo de pago.
 *
 * Antes vivía duplicado en `Payment.tsx` (`newKioskPaymentExternalRef`)
 * y `MercadoPagoBrick.tsx` (inline ternario) — M2+M6 del audit ruflo:
 *   · M2: ambos hacían `Math.random()` como fallback si `crypto.randomUUID`
 *         no estaba. El kiosco corre en Chromium/Electron moderno, esa
 *         API existe siempre; mantener el fallback es un foot-gun
 *         (dos pagos concurrentes con el mismo `Date.now()` podían
 *         colisionar en el `idempotency_key` de Mercado Pago).
 *   · M6: duplicación del helper.
 *
 * `crypto.randomUUID` es sincrónico y seguro (RFC 4122 v4) en todos los
 * runtimes que usa el kiosco (Chrome ≥ 92, Electron ≥ 14, Node 14.17+).
 * Si alguien corriera esto en un entorno sin esa API, preferimos
 * fallar ruidosamente antes que emitir IDs predecibles y arriesgar
 * double-charge por colisión de idempotency.
 */
export function kioskUuid(prefix: string): string {
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
    throw new Error(
      'crypto.randomUUID no está disponible — el kiosco debe correr en Chromium ≥ 92 / Electron ≥ 14.'
    );
  }
  return `${prefix}-${crypto.randomUUID()}`;
}
