/**
 * Normaliza `seat_map.malla` y metadatos desde JSON crudo de Odoo → tipos de dominio.
 */
import type {
  KioskMallaFloorNormalized,
  KioskMallaCellNormalized,
  KioskMallaLegacyNormalized,
  KioskMallaTableRowNormalized,
  KioskSeatMallaNormalized,
} from '@/src/domain/booking/seatMapMallaNormalized';
import type { OdooMallaDashboardSeatWire } from '@/src/domain/booking/seatMapWire';

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function parseDashboardSeat(data: Record<string, unknown> | null): OdooMallaDashboardSeatWire | null {
  if (!data) return null;
  const raw = data.dashboard_seat;
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const ds = raw as Record<string, unknown>;
  const sid = num(ds.seat_id);
  return {
    seat_id: sid ?? 0,
    seat_number: String(ds.seat_number ?? ''),
    floor: Math.max(1, num(ds.floor) ?? 1),
    row: num(ds.row) ?? 0,
    booked: Boolean(ds.booked),
    ...(num(ds.price) != null ? { price: num(ds.price)! } : {}),
  };
}

function normalizeMallaCell(raw: Record<string, unknown>): KioskMallaCellNormalized {
  const data =
    raw.data != null && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : null;
  const dashboard_seat = parseDashboardSeat(data);

  return {
    f: num(raw.f) ?? 0,
    r: num(raw.r) ?? 0,
    c: num(raw.c) ?? 0,
    wkey: raw.wkey != null ? String(raw.wkey) : undefined,
    isHole: Boolean(raw.isHole),
    data,
    stairContinuation: Boolean(raw.stairContinuation),
    isSeat: Boolean(raw.isSeat),
    seatNum: raw.seatNum != null ? String(raw.seatNum) : undefined,
    cellType: raw.cellType != null ? String(raw.cellType) : undefined,
    typeClass: raw.typeClass != null ? String(raw.typeClass) : undefined,
    ...(dashboard_seat ? { dashboard_seat } : {}),
  };
}

function normalizeTableRow(raw: unknown): KioskMallaTableRowNormalized {
  const r = raw != null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const cellsRaw = Array.isArray(r.cells) ? r.cells : [];
  const cells = cellsRaw
    .filter((c): c is Record<string, unknown> => c != null && typeof c === 'object' && !Array.isArray(c))
    .map(normalizeMallaCell);
  return {
    key: String(r.key ?? ''),
    cells,
  };
}

function normalizeLegacySeat(raw: unknown): OdooMallaDashboardSeatWire {
  const s = raw != null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const sid = num(s.seat_id);
  return {
    seat_id: sid ?? 0,
    seat_number: String(s.seat_number ?? ''),
    floor: Math.max(1, num(s.floor) ?? 1),
    row: num(s.row) ?? 0,
    booked: Boolean(s.booked),
    ...(num(s.price) != null ? { price: num(s.price)! } : {}),
  };
}

function normalizeLegacy(raw: Record<string, unknown>): KioskMallaLegacyNormalized {
  const seatsRaw = Array.isArray(raw.seats) ? raw.seats : [];
  return {
    total_row: num(raw.total_row) ?? 0,
    row_layout: String(raw.row_layout ?? '2-2'),
    seats: seatsRaw.map(normalizeLegacySeat),
  };
}

function normalizeMallaFloor(raw: unknown): KioskMallaFloorNormalized {
  const r = raw != null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const fk = num(r.floorKey);
  const floorKey = fk != null && fk >= 1 ? Math.floor(fk) : 1;
  const floorTitle = String(r.floorTitle ?? `Piso ${floorKey}`);
  const tableRowsRaw = Array.isArray(r.tableRows) ? r.tableRows : [];
  const tableRows = tableRowsRaw.map(normalizeTableRow);
  let legacy: KioskMallaLegacyNormalized | undefined;
  if (r.legacy != null && typeof r.legacy === 'object' && !Array.isArray(r.legacy)) {
    legacy = normalizeLegacy(r.legacy as Record<string, unknown>);
  }
  return {
    floorKey,
    floorTitle,
    tableRows,
    ...(legacy ? { legacy } : {}),
  };
}

/** Convierte `seat_map.malla` del JSON Odoo al modelo de dominio. */
export function normalizeKioskMallaFromWire(malla: unknown): KioskSeatMallaNormalized | null {
  if (malla == null || typeof malla !== 'object' || Array.isArray(malla)) return null;
  const o = malla as Record<string, unknown>;
  const has_template = Boolean(o.has_template);
  const template_id = num(o.template_id);
  const floorsRaw = Array.isArray(o.floors) ? o.floors : [];
  const floors = floorsRaw.map(normalizeMallaFloor);
  return {
    has_template,
    ...(template_id != null ? { template_id } : {}),
    floors,
  };
}
