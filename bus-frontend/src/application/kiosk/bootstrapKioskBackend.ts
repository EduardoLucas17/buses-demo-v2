import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';

/**
 * Autentica contra Odoo al arrancar la SPA (cookie de sesión para rutas kiosco).
 * Recibe el `port` como parámetro para no depender del bridge global — es el
 * primer caller, antes de que el Provider se monte.
 */
export async function bootstrapKioskBackend(port: KioskBookingPort): Promise<void> {
  await port.ensureSession();
}
