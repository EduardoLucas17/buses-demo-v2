import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { loadKioskCatalog } from '@/src/application/kiosk/kioskCatalogCache';
import { kioskQueryKeys } from '@/src/application/kiosk/query/queryKeys';
import { kioskStaleTimes } from '@/src/application/kiosk/query/createQueryClient';
import { dispatchViaje, useViajeStore } from '@/src/application/viaje/viajeStore';

/**
 * Componente sin UI (renderiza `null`) que hospeda los efectos de
 * fondo del kiosco. Antes vivían como componentes sueltos
 * (`KioskCatalogWarmup`, `PaymentTimer`) ubicados junto a otra lógica
 * de dominio, lo que mezclaba UI con orquestación (M3 del audit ruflo).
 *
 * Acá queda explícito: esto no pinta nada, solo corre efectos. El
 * nombre del archivo lo declara. Los hooks que usa son privados del
 * módulo porque no tienen valor fuera de este componente.
 */

/** Precargar catálogo kiosco + módulo de la pantalla Search. */
function useKioskCatalogWarmup(): void {
  const port = useKioskBooking();
  const queryClient = useQueryClient();

  useEffect(() => {
    void queryClient.prefetchQuery({
      queryKey: kioskQueryKeys.catalog(),
      queryFn: () => loadKioskCatalog(port),
      staleTime: kioskStaleTimes.catalog,
    });
    void import('@/src/features/search/screens/Search');
  }, [port, queryClient]);
}

/** Tick del countdown de la reserva Odoo mientras el usuario está en PASSENGER_DATA o PAYMENT. */
function useReservationTimer(): void {
  const screen = useViajeStore(s => s.screen);
  const paymentSuccess = useViajeStore(s => s.paymentSuccess);

  useEffect(() => {
    const active =
      (screen === 'PAYMENT' || screen === 'PASSENGER_DATA') && !paymentSuccess;
    if (!active) return;
    const timer = setInterval(() => {
      dispatchViaje({ type: 'TICK_TIMER' });
    }, 1000);
    return () => clearInterval(timer);
  }, [screen, paymentSuccess]);
}

export function KioskBackgroundOrchestration(): null {
  useKioskCatalogWarmup();
  useReservationTimer();
  return null;
}
