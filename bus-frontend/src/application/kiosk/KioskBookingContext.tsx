import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import { __bridgeSetKioskBookingPort } from '@/src/application/kiosk/kioskAsyncPortBridge';

/**
 * Provider de inyección del adaptador del kiosco.
 *
 * Antes del audit ruflo (M7) el Provider leía de un service-locator
 * global `kioskBookingPortRegistry`. Ahora el `port` llega como prop
 * explícito — el `main.tsx` construye el adaptador Odoo y lo pasa acá.
 *
 * En montaje, el Provider sincroniza ese port con
 * `kioskAsyncPortBridge` para los (pocos) callers que corren fuera del
 * árbol React (voice executor, seat-hold async). Ese bridge es la única
 * pieza de estado mutable que queda, deliberadamente encapsulada y
 * con único escritor.
 */

const KioskBookingContext = createContext<KioskBookingPort | null>(null);

export function KioskBookingProvider({
  port,
  children,
}: {
  port: KioskBookingPort;
  children: ReactNode;
}) {
  /**
   * El bridge se setea una sola vez al montar: los callers async verán
   * siempre el mismo port durante la vida de la app. Lo desconectamos
   * al unmount para que tests con múltiples montajes no hereden estado.
   */
  useEffect(() => {
    __bridgeSetKioskBookingPort(port);
    return () => {
      __bridgeSetKioskBookingPort(null);
    };
  }, [port]);

  return (
    <KioskBookingContext.Provider value={port}>{children}</KioskBookingContext.Provider>
  );
}

export function useKioskBooking(): KioskBookingPort {
  const ctx = useContext(KioskBookingContext);
  if (ctx == null) {
    throw new Error('useKioskBooking debe usarse dentro de KioskBookingProvider.');
  }
  return ctx;
}
