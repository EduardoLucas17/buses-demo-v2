import { useEffect, useState } from 'react';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import type { KioskMercadoPagoPublicConfig } from '@/src/domain/booking/kioskDtos';

/**
 * Carga `mercadoPagoPublicConfig()` una vez al entrar a la pantalla de
 * pago. No lanza al usuario si falla — el cobro real pedirá sesión
 * cuando el usuario toque un método.
 *
 * Extraído de `Payment.tsx` (C3 del audit ruflo) — era uno de los pocos
 * efectos del god-component que es auto-contenido y safe de mover sin
 * tocar el flujo Yape/tarjeta.
 */
export function useMercadoPagoPublicConfig(
  port: KioskBookingPort
): KioskMercadoPagoPublicConfig | null {
  const [config, setConfig] = useState<KioskMercadoPagoPublicConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await port.ensureSession();
        const cfg = await port.mercadoPagoPublicConfig();
        if (!cancelled) {
          setConfig(cfg);
        }
      } catch {
        /* Sin Odoo o sin MP: la UI sigue; el cobro pedirá sesión al pagar. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [port]);

  return config;
}
