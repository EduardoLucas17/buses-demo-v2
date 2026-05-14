import type { BusLayout, Seat, SeatMapFloorPlan } from '@/src/domain/booking/types';

export type SeatMapRowStructured = {
  rowNumber: number;
  leftSeats: Seat[];
  rightSeats: Seat[];
};

function isNumericSeatId(id: string): boolean {
  return /^\d+$/.test(id);
}

function compareSeatIds(a: Seat, b: Seat): number {
  if (isNumericSeatId(a.id) && isNumericSeatId(b.id)) {
    return Number(a.id) - Number(b.id);
  }
  const ra = /^(\d+)([A-Z]+)$/i.exec(a.id);
  const rb = /^(\d+)([A-Z]+)$/i.exec(b.id);
  if (!ra || !rb) return a.id.localeCompare(b.id);
  const na = parseInt(ra[1], 10);
  const nb = parseInt(rb[1], 10);
  if (na !== nb) return na - nb;
  return ra[2].localeCompare(rb[2]);
}

export function parseRowLayoutCode(code: string | undefined): [number, number] {
  const p = (code || '2-2').split('-');
  const l = parseInt(p[0] || '2', 10);
  const r = parseInt(p[1] || '2', 10);
  return [
    Number.isFinite(l) && l >= 0 ? l : 2,
    Number.isFinite(r) && r >= 0 ? r : 2,
  ];
}

function leftRightCountsForFloor(activeFloor: number, layout: BusLayout | undefined): [number, number] {
  if (!layout) return [2, 2];
  const fc = layout.floorCount ?? 1;
  if (fc >= 2) {
    if (activeFloor === 1) {
      return parseRowLayoutCode(layout.rowLayoutFloor1 ?? layout.rowLayout);
    }
    return parseRowLayoutCode(layout.rowLayoutFloor2 ?? layout.rowLayout);
  }
  return parseRowLayoutCode(layout.rowLayout);
}

/**
 * Construye filas izq/pasillo/der desde el plano Odoo (ids) + lista `seats` actual.
 */
export function rowsFromSeatMapPlan(
  plan: SeatMapFloorPlan | undefined,
  seats: Seat[]
): SeatMapRowStructured[] {
  if (!plan) return [];
  const byId = new Map(seats.map(s => [s.id, s]));
  return plan.rows.map(r => ({
    rowNumber: r.rowNumber,
    leftSeats: r.leftIds.map(id => byId.get(id)).filter((s): s is Seat => s != null),
    rightSeats: r.rightIds.map(id => byId.get(id)).filter((s): s is Seat => s != null),
  }));
}

/**
 * Fallback si el backend no envía `floors`: agrupa por fila y parte según layout del bus.
 */
export function buildStructuredRowsFromFlatSeats(
  seats: Seat[],
  activeFloor: number,
  layout: BusLayout | undefined
): SeatMapRowStructured[] {
  const [ln, rn] = leftRightCountsForFloor(activeFloor, layout);
  const onFloor = seats.filter(s => s.floor === activeFloor);
  const byRow = new Map<number, Seat[]>();
  for (const s of onFloor) {
    const r = s.row ?? 0;
    if (!byRow.has(r)) byRow.set(r, []);
    byRow.get(r)!.push(s);
  }
  const rowNums = [...byRow.keys()].sort((a, b) => a - b);
  const out: SeatMapRowStructured[] = [];
  for (const rowNum of rowNums) {
    const list = byRow.get(rowNum)!.sort(compareSeatIds);
    const leftSeats = list.slice(0, ln);
    const rightSeats = list.slice(ln, ln + rn);
    out.push({ rowNumber: rowNum, leftSeats, rightSeats });
  }
  return out;
}

/**
 * @deprecated Solo si no hay layout ni filas estructuradas; heurística débil.
 */
export function buildRowsForFloor(seats: Seat[], activeFloor: number): { rows: Seat[][] } {
  const list = seats.filter(s => s.floor === activeFloor).sort(compareSeatIds);
  if (activeFloor === 1) {
    const rows: Seat[][] = [];
    for (let i = 0; i < list.length; i += 3) {
      rows.push(list.slice(i, i + 3));
    }
    return { rows };
  }
  const rows: Seat[][] = [];
  let i = 0;
  while (i < list.length) {
    const rem = list.length - i;
    const n = rem >= 4 ? 4 : rem;
    rows.push(list.slice(i, i + n));
    i += n;
  }
  return { rows };
}

/** Convierte rejilla heurística antigua en filas izq/der para el mismo componente visual. */
export function legacySeatRowsToStructured(legacyRows: Seat[][]): SeatMapRowStructured[] {
  return legacyRows.map((row, idx) => {
    const n = row.length;
    if (n === 4) {
      return { rowNumber: idx + 1, leftSeats: row.slice(0, 2), rightSeats: row.slice(2, 4) };
    }
    if (n === 3) {
      return { rowNumber: idx + 1, leftSeats: row.slice(0, 2), rightSeats: row.slice(2, 3) };
    }
    if (n === 2) {
      return { rowNumber: idx + 1, leftSeats: row.slice(0, 1), rightSeats: row.slice(1, 2) };
    }
    return { rowNumber: idx + 1, leftSeats: row, rightSeats: [] };
  });
}
