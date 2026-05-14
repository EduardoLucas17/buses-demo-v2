import type {
  KioskMallaFloorNormalized,
  KioskSeatMallaNormalized,
} from '@/src/domain/booking/seatMapMallaNormalized';

function floorHasRenderableLayout(floor: KioskMallaFloorNormalized): boolean {
  const rows = floor.tableRows;
  if (Array.isArray(rows) && rows.length > 0) return true;
  const legacySeats = floor.legacy?.seats;
  return Array.isArray(legacySeats) && legacySeats.length > 0;
}

/**
 * Contrato del kiosco con Odoo: el mapa de asientos debe incluir plantilla de malla con al menos
 * un piso que tenga rejilla (`tableRows`) o lista legacy de asientos.
 */
export function isKioskSeatMapMallaComplete(malla: KioskSeatMallaNormalized | null): boolean {
  if (!malla?.has_template || !malla.floors?.length) return false;
  return malla.floors.some(floorHasRenderableLayout);
}
