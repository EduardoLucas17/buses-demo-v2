import { useMemo } from 'react';
import type { Seat } from '@/src/domain/booking/types';
import { isStairSeatId } from '@/src/domain/booking/seatMapIdentity';
import { formatPen, seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import type { KioskSeatMallaNormalized } from '@/src/domain/booking/seatMapMallaNormalized';

/**
 * Calcula metadata de UI para el paso `SEAT_SELECTION`:
 * cantidad de pisos, subtítulos con precio mínimo, hints para
 * accesibilidad. Extraído del screen (H6 del audit ruflo) — el screen
 * hacía demasiado y la memo era ~40 LoC dentro del cuerpo del componente.
 */
export function useSeatUiMeta(
  seatMapMalla: KioskSeatMallaNormalized | null,
  seats: Seat[]
) {
  return useMemo(() => {
    const useMallaFloors =
      Boolean(seatMapMalla?.has_template && seatMapMalla.floors?.length) && seatMapMalla != null;

    if (useMallaFloors && seatMapMalla) {
      const floorsDetail: { floorNumber: number; subtitle: string }[] = [];
      const floorHints: { floor: number; text: string }[] = [];
      for (const fl of seatMapMalla.floors) {
        const bookable = seats.filter(s => s.floor === fl.floorKey && !isStairSeatId(s.id));
        const n = bookable.length;
        const penVals = bookable.map(s => seatDisplayPricePen(s));
        const minP = penVals.length ? Math.min(...penVals) : NaN;
        const subtitle =
          n > 0 && Number.isFinite(minP) ? `${n} asientos · desde S/ ${formatPen(minP)}` : `${n} asientos`;
        floorsDetail.push({ floorNumber: fl.floorKey, subtitle });
        floorHints.push({
          floor: fl.floorKey,
          text: `${fl.floorTitle}: ${subtitle}`,
        });
      }
      const fc = floorsDetail.length || 1;
      return {
        floorCount: fc,
        floorsDetail:
          floorsDetail.length > 0 ? floorsDetail : [{ floorNumber: 1, subtitle: 'Servicio seleccionado' }],
        floorHints:
          floorHints.length > 0 ? floorHints : [{ floor: 1, text: 'Mapa de asientos' }],
        hasStructuredMap: true,
      };
    }

    return {
      floorCount: 1,
      floorsDetail: [{ floorNumber: 1, subtitle: '—' }],
      floorHints: [{ floor: 1, text: 'Mapa de asientos' }],
      hasStructuredMap: false,
    };
  }, [seatMapMalla, seats]);
}
