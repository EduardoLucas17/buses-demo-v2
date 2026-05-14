import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import { OdooKioskAdapter } from '@/src/infrastructure/odoo/odooKioskAdapter';

let singleton: OdooKioskAdapter | null = null;

/** Único punto de creación del adaptador Odoo; `main.tsx` lo pasa como prop a `KioskBookingProvider`. */
export function getOdooKioskPort(): KioskBookingPort {
  if (!singleton) {
    singleton = new OdooKioskAdapter();
  }
  return singleton;
}

export function resetOdooKioskPortForTests(): void {
  singleton = null;
}
