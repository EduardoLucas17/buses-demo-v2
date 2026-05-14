/**
 * Parsing del payload de `/rapitech/kiosk/seat_map`. Lo separamos del resto
 * de DTOs porque es el trozo con más lógica (~130 LoC), se toca casi solo
 * cuando cambia el contrato del wire, y el resto de DTOs son puros tipos.
 */
import type { Seat, SeatMapFloorPlan } from '@/src/domain/booking/types';
import type { KioskSeatMallaNormalized } from '@/src/domain/booking/seatMapMallaNormalized';
import { normalizeKioskMallaFromWire } from '@/src/domain/booking/seatMapNormalize';
import type {
  OdooSeatMapLayoutWire,
  OdooSeatMapPriceBandWire,
} from '@/src/domain/booking/seatMapWire';
import { num } from '@/src/domain/booking/_numericParse';

function normalizeSeatType(raw: unknown): string {
  if (raw == null || raw === '') return 'standard';
  const t = String(raw).trim().toLowerCase().replace(/\s+/g, '_');
  return t || 'standard';
}

/** Un asiento en el JSON de Odoo (`_seat_to_front_dict`). */
export function mapOdooSeatPayloadToDomain(s: Record<string, unknown>): Seat {
  const price = num(s.price);
  const fl = num(s.floor);
  const floor = fl != null && fl >= 1 ? Math.floor(fl) : 1;
  const rid = num(s.seatRecordId);
  return {
    id: String(s.id ?? ''),
    type: normalizeSeatType(s.type),
    status: s.status === 'occupied' ? 'occupied' : 'available',
    floor,
    row: num(s.row),
    column: s.column != null ? String(s.column) : undefined,
    pricePEN: price,
    ...(rid != null ? { recordId: rid } : {}),
  };
}

/** Meta opcional del mapa (`serviceId`, `currency`, bandas `price`, `layout`). */
export interface KioskSeatMapMeta {
  serviceId?: string;
  currency?: string;
  layout: OdooSeatMapLayoutWire | null;
  priceBands: OdooSeatMapPriceBandWire | null;
}

/** Resultado de parsear `/rapitech/kiosk/seat_map`. */
export interface KioskSeatMapDomain {
  seats: Seat[];
  seatMapFloors: SeatMapFloorPlan[] | null;
  seatMapMalla: KioskSeatMallaNormalized | null;
  meta: KioskSeatMapMeta;
}

/**
 * Lista plana (compat) — preferir `mapOdooSeatMapResponse` con `floors`.
 */
export function mapOdooSeatsToDomain(raw: Record<string, unknown>[]): Seat[] {
  return raw.map(s => mapOdooSeatPayloadToDomain(s));
}

function seatPayloadId(s: Record<string, unknown>): string {
  return String(s.id ?? '');
}

function parseSeatMapMeta(raw: Record<string, unknown>): KioskSeatMapMeta {
  const layoutRaw = raw.layout;
  let layout: OdooSeatMapLayoutWire | null = null;
  if (
    layoutRaw != null &&
    typeof layoutRaw === 'object' &&
    !Array.isArray(layoutRaw)
  ) {
    const L = layoutRaw as Record<string, unknown>;
    layout = {
      floorCount: Math.max(1, num(L.floorCount) ?? 1),
      rowLayout: String(L.rowLayout ?? '2-2'),
      totalRows: num(L.totalRows) ?? 0,
      seatsPerRowLeft: num(L.seatsPerRowLeft) ?? 0,
      seatsPerRowRight: num(L.seatsPerRowRight) ?? 0,
      aisle: String(L.aisle ?? 'between_left_and_right_blocks'),
    };
  }

  let priceBands: OdooSeatMapPriceBandWire | null = null;
  const pr = raw.price;
  if (pr != null && typeof pr === 'object' && !Array.isArray(pr)) {
    const P = pr as Record<string, unknown>;
    const st = num(P.standard);
    const pm = num(P.premium);
    if (st != null && pm != null) {
      priceBands = { standard: st, premium: pm };
    }
  }

  return {
    serviceId: raw.serviceId != null ? String(raw.serviceId) : undefined,
    currency: raw.currency != null ? String(raw.currency) : undefined,
    layout,
    priceBands,
  };
}

/**
 * Respuesta completa de `/rapitech/kiosk/seat_map`: lista plana, pisos izq/pasillo/der, malla visual y meta.
 *
 * Contrato Odoo: `bus_seat_map` → `seats`, `floors`, `layout`, `price`, `malla`.
 */
export function mapOdooSeatMapResponse(raw: Record<string, unknown>): KioskSeatMapDomain {
  const flat = Array.isArray(raw.seats) ? raw.seats : [];
  const seats = flat.map(s => mapOdooSeatPayloadToDomain(s as Record<string, unknown>));
  const byId = new Map(seats.map(s => [s.id, s]));

  const meta = parseSeatMapMeta(raw);
  const seatMapMalla = normalizeKioskMallaFromWire(raw.malla);

  const floorsRaw = raw.floors;
  if (!Array.isArray(floorsRaw) || floorsRaw.length === 0) {
    return { seats, seatMapFloors: null, seatMapMalla, meta };
  }

  const seatMapFloors: SeatMapFloorPlan[] = floorsRaw.map((f: Record<string, unknown>) => {
    const fn = num(f.floorNumber);
    const floorNumber = fn != null && fn >= 1 ? Math.floor(fn) : 1;
    const rowsRaw = Array.isArray(f.rows) ? f.rows : [];
    const rows = rowsRaw.map((r: Record<string, unknown>) => {
      const leftRaw = Array.isArray(r.leftSeats) ? r.leftSeats : [];
      const rightRaw = Array.isArray(r.rightSeats) ? r.rightSeats : [];
      const leftIds = leftRaw
        .map((x: Record<string, unknown>) => {
          const id = seatPayloadId(x);
          return byId.has(id) ? id : null;
        })
        .filter((x): x is string => x != null);
      const rightIds = rightRaw
        .map((x: Record<string, unknown>) => {
          const id = seatPayloadId(x);
          return byId.has(id) ? id : null;
        })
        .filter((x): x is string => x != null);
      return {
        rowNumber: num(r.rowNumber) ?? 0,
        leftIds,
        rightIds,
      };
    });
    return { floorNumber, rows };
  });

  return { seats, seatMapFloors, seatMapMalla, meta };
}
