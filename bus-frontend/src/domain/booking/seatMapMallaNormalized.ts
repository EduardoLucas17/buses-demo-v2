/**
 * Vista de dominio del bloque `malla` tras normalizar JSON de Odoo (`kiosk_malla_map_payload`).
 * No confundir con {@link OdooMallaRootWire}: aquí ya hay tipos seguros para la UI.
 */
import type { OdooMallaDashboardSeatWire, OdooMallaLegacyWire } from '@/src/domain/booking/seatMapWire';

export interface KioskMallaTableRowNormalized {
  key: string;
  cells: KioskMallaCellNormalized[];
}

export interface KioskMallaCellNormalized {
  f: number;
  r: number;
  c: number;
  wkey?: string;
  isHole: boolean;
  data?: Record<string, unknown> | null;
  stairContinuation?: boolean;
  isSeat?: boolean;
  seatNum?: string;
  cellType?: string;
  typeClass?: string;
  /** Copia de `data.dashboard_seat` tras normalizar (Odoo lo inyecta en cada celda tipo asiento). */
  dashboard_seat?: OdooMallaDashboardSeatWire | null;
}

export interface KioskMallaLegacyNormalized extends OdooMallaLegacyWire {}

export interface KioskMallaFloorNormalized {
  floorKey: number;
  floorTitle: string;
  tableRows: KioskMallaTableRowNormalized[];
  legacy?: KioskMallaLegacyNormalized;
}

/** Listo para estado global / pantalla de asientos. */
export interface KioskSeatMallaNormalized {
  has_template: boolean;
  template_id?: number;
  floors: KioskMallaFloorNormalized[];
}
