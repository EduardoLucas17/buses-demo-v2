import { useEffect, useLayoutEffect, useState } from 'react';
import { dispatchViaje } from '@/src/application/viaje/viajeStore';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { invalidateKioskSeatMapCache, loadSeatMapCached } from '@/src/application/kiosk/kioskSeatMapCache';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { isKioskSeatMapMallaComplete } from '@/src/domain/booking/kioskSeatMapMallaContract';

/**
 * Carga el plano de asientos desde Odoo al entrar en selección (tramo ida o vuelta).
 * Pasa origen/destino de la búsqueda para que el precio por asiento coincida con el listado.
 */
export function useSeatMapLoader() {
  const port = useKioskBooking();
  const selectedOutbound = useViajeStore(s => s.selectedBusOutbound);
  const selectedReturn = useViajeStore(s => s.selectedBusReturn);
  const bookingLeg = useViajeStore(s => s.bookingLeg);
  const originStopId = useViajeStore(s => s.originStopId);
  const destinationStopId = useViajeStore(s => s.destinationStopId);

  const bus = bookingLeg === 'return' ? selectedReturn : selectedOutbound;
  const serviceId = bus?.serviceId ?? bus?.id;

  const [seatMapLoading, setSeatMapLoading] = useState(() => Boolean(serviceId));
  const [seatMapLoadFailure, setSeatMapLoadFailure] = useState<'network' | 'malla' | null>(null);

  useLayoutEffect(() => {
    if (serviceId) {
      setSeatMapLoading(true);
    } else {
      setSeatMapLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    if (!serviceId) {
      setSeatMapLoadFailure(null);
      dispatchViaje({
        type: 'SET_SEAT_MAP',
        payload: { seats: [], seatMapFloors: null, seatMapMalla: null },
      });
      return;
    }

    setSeatMapLoadFailure(null);
    let cancelled = false;

    const priceOriginId =
      bookingLeg === 'return' ? destinationStopId : originStopId;
    const priceDestId =
      bookingLeg === 'return' ? originStopId : destinationStopId;

    (async () => {
      try {
        const { seats, seatMapFloors, seatMapMalla } = await loadSeatMapCached(
          port,
          String(serviceId),
          priceOriginId,
          priceDestId
        );
        if (cancelled) return;

        if (!isKioskSeatMapMallaComplete(seatMapMalla)) {
          invalidateKioskSeatMapCache(String(serviceId));
          dispatchViaje({
            type: 'SET_SEAT_MAP',
            payload: { seats: [], seatMapFloors: null, seatMapMalla: null },
          });
          setSeatMapLoadFailure('malla');
          return;
        }

        dispatchViaje({
          type: 'SET_SEAT_MAP',
          payload: { seats, seatMapFloors, seatMapMalla },
        });
      } catch (err) {
        console.error('[seat_map] error', err);
        if (!cancelled) {
          dispatchViaje({
            type: 'SET_SEAT_MAP',
            payload: { seats: [], seatMapFloors: null, seatMapMalla: null },
          });
          setSeatMapLoadFailure('network');
        }
      } finally {
        if (!cancelled) {
          setSeatMapLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    bookingLeg,
    selectedOutbound,
    selectedReturn,
    port,
    originStopId,
    destinationStopId,
  ]);

  return { seatMapLoading, seatMapLoadFailure };
}
