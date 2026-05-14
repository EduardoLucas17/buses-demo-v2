import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import type { KioskSeatMapDomain } from '@/src/domain/booking/kioskDtos';
import type { KioskSeatMallaNormalized } from '@/src/domain/booking/seatMapMallaNormalized';
import type { Seat, SeatMapFloorPlan } from '@/src/domain/booking/types';

/** Mapa de asientos por servicio: acelera ida/vuelta y “atrás” sin golpear Odoo de nuevo. */
const SEAT_MAP_TTL_MS = 2 * 60 * 1000;

type Entry = {
  seats: Seat[];
  seatMapFloors: SeatMapFloorPlan[] | null;
  seatMapMalla: KioskSeatMallaNormalized | null;
  loadedAt: number;
};

const byKey = new Map<string, Entry>();

function seatMapCacheKey(
  serviceId: string,
  originId?: number | null,
  destId?: number | null
): string {
  return `${serviceId}\t${originId ?? ''}\t${destId ?? ''}`;
}

export type CachedSeatMapPayload = Pick<KioskSeatMapDomain, 'seats' | 'seatMapFloors' | 'seatMapMalla'>;

export function loadSeatMapCached(
  port: KioskBookingPort,
  serviceId: string,
  originId?: number | null,
  destId?: number | null
): Promise<CachedSeatMapPayload> {
  const key = seatMapCacheKey(serviceId, originId, destId);
  const now = Date.now();
  const hit = byKey.get(key);
  if (hit && now - hit.loadedAt < SEAT_MAP_TTL_MS) {
    return Promise.resolve({
      seats: hit.seats,
      seatMapFloors: hit.seatMapFloors,
      seatMapMalla: hit.seatMapMalla,
    });
  }
  return port.getSeatMap({ serviceId, originId, destId }).then(full => {
    const { seats, seatMapFloors, seatMapMalla } = full;
    byKey.set(key, {
      seats,
      seatMapFloors,
      seatMapMalla,
      loadedAt: Date.now(),
    });
    return { seats, seatMapFloors, seatMapMalla };
  });
}

export function invalidateKioskSeatMapCache(serviceId?: string): void {
  if (serviceId == null) {
    byKey.clear();
    return;
  }
  const prefix = `${serviceId}\t`;
  for (const k of byKey.keys()) {
    if (k === serviceId || k.startsWith(prefix)) {
      byKey.delete(k);
    }
  }
}
