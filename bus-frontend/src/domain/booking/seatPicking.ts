import type { BusLayout, Seat, SeatMapFloorPlan } from '@/src/domain/booking/types';
import {
  buildRowsForFloor,
  buildStructuredRowsFromFlatSeats,
  legacySeatRowsToStructured,
  rowsFromSeatMapPlan,
  type SeatMapRowStructured,
} from '@/src/domain/booking/seatMapLayout';

export type SeatPreferenceKind = 'window' | 'aisle' | 'solo' | 'any';

function structuredRowsForFloor(
  seats: Seat[],
  floor: number,
  seatMapFloors: SeatMapFloorPlan[] | null,
  busLayout: BusLayout | undefined
): SeatMapRowStructured[] {
  const plan = seatMapFloors?.find(f => f.floorNumber === floor);
  if (plan?.rows.length) {
    return rowsFromSeatMapPlan(plan, seats);
  }
  if (seats.some(s => s.row != null) && busLayout) {
    const fb = buildStructuredRowsFromFlatSeats(seats, floor, busLayout);
    if (fb.length) return fb;
  }
  const legacy = buildRowsForFloor(seats, floor);
  return legacySeatRowsToStructured(legacy.rows);
}

/**
 * Ventana: asientos exteriores del bus (primer índice del bloque izquierdo, último del derecho).
 * Pasillo: junto al pasillo central (último del bloque izquierdo, primero del derecho).
 * Solo: bloque "1" en layout 2-1 o 1-2 (el lado con un solo asiento por fila).
 */
function seatMatchesPreference(
  seat: Seat,
  row: SeatMapRowStructured,
  preference: SeatPreferenceKind
): boolean {
  const ln = row.leftSeats.length;
  const rn = row.rightSeats.length;
  const li = row.leftSeats.findIndex(s => s.id === seat.id);
  const ri = row.rightSeats.findIndex(s => s.id === seat.id);

  if (preference === 'any') {
    return li >= 0 || ri >= 0;
  }

  if (preference === 'solo') {
    if (ln === 1 && li === 0) return true;
    if (rn === 1 && ri === 0) return true;
    return false;
  }

  if (preference === 'window') {
    if (li === 0) return true;
    if (rn > 0 && ri === rn - 1) return true;
    return false;
  }

  /** Pasillo: solo si hay 2+ asientos en ese bloque (el interior toca el pasillo central). */
  if (preference === 'aisle') {
    if (ln >= 2 && li === ln - 1) return true;
    if (rn >= 2 && ri === 0) return true;
    return false;
  }

  return false;
}

/**
 * Lista todos los asientos libres del piso que cumplen la preferencia (orden estable por fila e id).
 */
export function listMatchingAvailableSeats(
  seats: Seat[],
  seatMapFloors: SeatMapFloorPlan[] | null,
  busLayout: BusLayout | undefined,
  options: { floor: number; preference: SeatPreferenceKind }
): Seat[] {
  const rows = structuredRowsForFloor(seats, options.floor, seatMapFloors, busLayout);
  const out: Seat[] = [];
  for (const row of rows) {
    const inRow = [...row.leftSeats, ...row.rightSeats];
    for (const s of inRow) {
      if (s.floor !== options.floor || s.status !== 'available') continue;
      if (seatMatchesPreference(s, row, options.preference)) {
        out.push(s);
      }
    }
  }
  return out.sort((a, b) => {
    const ra = a.row ?? 0;
    const rb = b.row ?? 0;
    if (ra !== rb) return ra - rb;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

export function pickSeatsByPreference(
  seats: Seat[],
  seatMapFloors: SeatMapFloorPlan[] | null,
  busLayout: BusLayout | undefined,
  options: { floor: number; count: number; preference: SeatPreferenceKind }
): { selected: Seat[]; allMatching: Seat[] } {
  const allMatching = listMatchingAvailableSeats(seats, seatMapFloors, busLayout, {
    floor: options.floor,
    preference: options.preference,
  });
  if (allMatching.length < options.count) {
    const pref =
      options.preference === 'window'
        ? 'ventana'
        : options.preference === 'aisle'
          ? 'pasillo'
          : options.preference === 'solo'
            ? 'individual (bloque de 1)'
            : 'disponibles';
    throw new Error(
      `No hay ${options.count} asiento(s) libre(s) en piso ${options.floor} (${pref}). Hay ${allMatching.length} opción(es).`
    );
  }
  return {
    selected: allMatching.slice(0, options.count),
    allMatching,
  };
}
