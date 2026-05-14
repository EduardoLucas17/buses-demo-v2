import { dispatchViaje } from '@/src/application/viaje/viajeStore';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';
import { combinedHoldTimeLeftSeconds } from '@/src/domain/booking/holdReservation';
import type { KioskHoldCreateResult } from '@/src/domain/booking/kioskDtos';

/**
 * Misma secuencia que el pie de `SeatSelection` para **solo ida** (`roundTrip === false`).
 */
export async function confirmOutboundSeatsWithHold(): Promise<void> {
  const port = kioskPortAsync();
  await port.ensureSession();
  const st = useViajeStore.getState();
  if (st.roundTrip) {
    throw new Error('El asistente de voz solo admite solo ida en esta versión.');
  }
  const outSvc = st.selectedBusOutbound?.serviceId ?? st.selectedBusOutbound?.id;
  if (!outSvc) {
    throw new Error('Falta servicio de ida seleccionado.');
  }
  const outSeatIds = st.selectedSeats.map(s => s.id);
  if (outSeatIds.length === 0) {
    throw new Error('No hay asientos seleccionados.');
  }

  const outboundHold = await port.holdCreate({
    service_id: Number(outSvc),
    seat_ids: outSeatIds,
    ttl_seconds: 300,
  });

  let returnHoldResult: KioskHoldCreateResult | null = null;
  const timeLeftSec = combinedHoldTimeLeftSeconds(outboundHold, returnHoldResult);
  dispatchViaje({
    type: 'SET_HOLD_IDS',
    payload: {
      outbound: outboundHold.hold_id,
      return: returnHoldResult ? returnHoldResult.hold_id : null,
    },
  });
  dispatchViaje({ type: 'SET_TIME_LEFT', payload: timeLeftSec });
  dispatchViaje({ type: 'COMMIT_OUTBOUND_SEAT_SELECTION' });
}
