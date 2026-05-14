/**
 * Formato JSON de Odoo para `rapitech.kiosk.service.bus_seat_map` (sin modificar backend).
 *
 * Referencias Python:
 * - Raíz: `models/rapitech_kiosk_service.py` → `bus_seat_map`
 * - Asiento plano: `_seat_to_front_dict`
 * - Malla: `bus.type.kiosk_malla_map_payload` en `models/bus_portal_layout.py`
 * - Celdas tabla: `bus.seatmap.template.build_dashboard_floor_payload` en `models/bus_seatmap_template.py`
 */

/** `_seat_to_front_dict` — lista plana `seat_map.seats`. */
export interface OdooSeatMapSeatWire {
  id: string;
  type: string;
  status: string;
  floor: number;
  /** Tarifa del trayecto elegido (PEN). */
  price: number;
  row?: number | null;
  column?: string;
  /** Id registro `bus.seat.layout` en Odoo. */
  seatRecordId?: number;
}

/** `bus.type.kiosk_layout_meta_payload()` — `seat_map.layout`. */
export interface OdooSeatMapLayoutWire {
  floorCount: number;
  rowLayout: string;
  totalRows: number;
  seatsPerRowLeft: number;
  seatsPerRowRight: number;
  aisle: string;
}

/** Referencia de precio por categoría en la respuesta del mapa (no sustituye precio por asiento). */
export interface OdooSeatMapPriceBandWire {
  standard: number;
  premium: number;
}

/** Fila en `seat_map.floors[]` — bloques izq/pasillo/der con objetos asiento completos. */
export interface OdooSeatMapFloorWire {
  floorNumber: number;
  rows: OdooSeatMapFloorRowWire[];
}

export interface OdooSeatMapFloorRowWire {
  rowNumber: number;
  leftSeats: OdooSeatMapSeatWire[];
  rightSeats: OdooSeatMapSeatWire[];
  aisleAfterLeftBlock?: boolean;
}

/** `dashboard_seat` dentro de una celda de malla (enriquecido en `kiosk_malla_map_payload`). */
export interface OdooMallaDashboardSeatWire {
  seat_id: number;
  seat_number: string;
  floor: number;
  row: number;
  booked?: boolean;
  /** Tarifa trayecto (PEN), misma lógica que `_seat_journey_fare`. */
  price?: number;
}

/** Celda de `tableRows` tras `build_dashboard_floor_payload` (+ `dashboard_seat` opcional en `data`). */
export interface OdooMallaCellWire {
  f: number;
  r: number;
  c: number;
  /** Copia enriquecida de celda editor; puede incluir `dashboard_seat`. */
  data?: Record<string, unknown> | null;
  wkey?: string;
  isHole?: boolean;
  stairContinuation?: boolean;
  isSeat?: boolean;
  seatNum?: string;
  cellType?: string;
  typeClass?: string;
}

export interface OdooMallaTableRowWire {
  key: string;
  cells: OdooMallaCellWire[];
}

/** Bloque legacy cuando hay asientos pero la rejilla template está vacía en ese piso. */
export interface OdooMallaLegacyWire {
  total_row: number;
  row_layout: string;
  seats: OdooMallaDashboardSeatWire[];
}

export interface OdooMallaFloorWire {
  floorKey: number;
  floorTitle?: string;
  tableRows?: OdooMallaTableRowWire[];
  legacy?: OdooMallaLegacyWire;
}

/** `seat_map.malla` — `kiosk_malla_map_payload`. */
export interface OdooMallaRootWire {
  has_template?: boolean;
  template_id?: number;
  floors?: OdooMallaFloorWire[];
}

/** Respuesta HTTP/RPC completa de `/rapitech/kiosk/seat_map`. */
export interface OdooSeatMapResponseWire {
  serviceId?: string;
  currency?: string;
  price?: OdooSeatMapPriceBandWire;
  layout?: OdooSeatMapLayoutWire;
  floors?: OdooSeatMapFloorWire[];
  seats: OdooSeatMapSeatWire[];
  malla?: OdooMallaRootWire;
}
