import type { KioskSeatMallaNormalized } from '@/src/domain/booking/seatMapMallaNormalized';

export type Screen =
  | 'WELCOME'
  | 'TERMINAL_SELECT'
  | 'SEARCH'
  | 'BUS_LISTING'
  | 'SEAT_SELECTION'
  | 'PASSENGER_DATA'
  | 'PAYMENT'
  | 'TICKET_LOOKUP';

export interface Seat {
  id: string;
  /** Código de categoría (Odoo / API), p. ej. `standard`, `premium`, `economy`. */
  type: string;
  status: 'available' | 'occupied' | 'selected';
  /** Planta física (`layout_floor` en Odoo); ≥ 1. */
  floor: number;
  /** Fila física (Odoo `bus.seat.layout.row`). */
  row?: number;
  column?: string;
  /** Precio del tramo en PEN si viene del seat_map (Odoo `price`). */
  pricePEN?: number;
  /** Id registro Odoo `bus.seat.layout` cuando el API envía `seatRecordId`. */
  recordId?: number;
}

/** Plano por fila (ids) para renderizar pasillo sin duplicar objetos Seat. */
export interface SeatMapFloorPlan {
  floorNumber: number;
  rows: {
    rowNumber: number;
    leftIds: string[];
    rightIds: string[];
  }[];
}

export type BookingLeg = 'outbound' | 'return';

export interface Passenger {
  /** Asiento tramo ida (identificador estable de fila en UI). */
  outboundSeatId: string;
  /** Asiento tramo vuelta (ida y vuelta); null en solo ida. */
  returnSeatId: string | null;
  /** Tipo de documento (códigos del catálogo Odoo: `DNI`, `passport`, etc.). */
  documentType?: string;
  /** Número de documento (DNI, pasaporte…); nombre de campo histórico `dni`. */
  dni: string;
  nombre: string;
  apellido: string;
  /** Correo para comprobante de pago y Mercado Pago (obligatorio antes de cobrar). */
  email?: string;
  /** Datos para factura en Odoo (`trip.booking.line` vía `bus_sell`). */
  wantsInvoice?: boolean;
  invoiceVat?: string;
  invoiceBusinessName?: string;
}

export interface DateInfo {
  label: string;
  day: string;
  month: string;
}

/** Un piso en el payload cuando `floorCount === 2` (Odoo: `rapitech_row_layout_floor*`). */
export interface BusLayoutFloorSpec {
  floorNumber: 1 | 2;
  rowLayout: string;
  rows: number;
  seatsPerRowLeft: number;
  seatsPerRowRight: number;
}

/** Metadatos de plano del bus (Odoo: `layout` en listado y seat_map). */
export interface BusLayout {
  floorCount?: number;
  /** Primer piso o único diseño (compat). */
  rowLayout?: string;
  totalRows?: number;
  seatsPerRowLeft?: number;
  seatsPerRowRight?: number;
  aisle?: string;
  /** Con 2 plantas: diseño por piso (Odoo). */
  rowLayoutFloor1?: string;
  rowLayoutFloor2?: string;
  rowsFloor1?: number;
  rowsFloor2?: number;
  seatsPerRowLeftFloor1?: number;
  seatsPerRowRightFloor1?: number;
  seatsPerRowLeftFloor2?: number;
  seatsPerRowRightFloor2?: number;
  /** Resumen por planta para el front (mapa / leyendas). */
  floors?: BusLayoutFloorSpec[];
}

export interface Bus {
  id: string;
  /** Id de `trip.information` en Odoo cuando el listado viene del backend. */
  serviceId?: string;
  company: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  price: {
    standard: number;
    premium: number;
  };
  amenities: string[];
  /** Asientos disponibles (estimado en listado). */
  seatsAvailable?: number;
  totalSeats?: number;
  /** Andén o muelle de embarque. */
  platform?: string;
  /** Equipaje incluido (texto corto). */
  baggage?: string;
  snackIncluded?: boolean;
  rating?: number;
  reviewsCount?: number;
  /** Si el servicio es sin escalas. */
  direct?: boolean;
  /** Plano: 1 o 2 pisos según `bus.type` en Odoo. */
  layout?: BusLayout;
  /** Moneda del precio (p. ej. PEN). */
  currency?: string;
  originName?: string;
  destinationName?: string;
}

export interface City {
  name: string;
  code: string;
  img: string;
}

/** Origen/destino con id de parada Odoo (`bus.droping.point`) cuando el catálogo es remoto. */
export type StopSelectionPayload =
  | string
  | { name: string; stopId?: number | null };

/** Ciudad/zona (`bus.point`) elegida antes de concretar terminal. */
export type ZoneSelectionPayload = {
  zoneId: number;
  name: string;
};

export interface ViajeState {
  screen: Screen;
  origin: string;
  destination: string;
  /** Id de zona ciudad (`bus.point`) — UI primer paso. */
  originZoneId: number | null;
  destinationZoneId: number | null;
  /** Id de parada para `service_search` (solo modo Odoo). */
  originStopId: number | null;
  destinationStopId: number | null;
  /** Fecha de ida (salida). */
  date: DateInfo | null;
  /** Si es true, se muestra y valida la fecha de vuelta. */
  roundTrip: boolean;
  /** Fecha de regreso (solo aplica con roundTrip). */
  returnDate: DateInfo | null;
  /** Tramo actual al elegir buses y asientos (ida primero, luego vuelta si roundTrip). */
  bookingLeg: BookingLeg;
  /** Servicio elegido en listado (ida). */
  selectedBusOutbound: Bus | null;
  /** Servicio elegido en listado (vuelta). */
  selectedBusReturn: Bus | null;
  /** Plano interactivo y selección en curso del tramo activo. */
  seats: Seat[];
  /** Filas izq/der por piso desde Odoo `seat_map.floors` (null = fallback por heurística). */
  seatMapFloors: SeatMapFloorPlan[] | null;
  /** Plantilla malla (`seat_map.malla`) cuando Odoo envía plantilla publicada. */
  seatMapMalla: KioskSeatMallaNormalized | null;
  selectedSeats: Seat[];
  /** Tramo ida confirmado (ida y vuelta) o único tramo (solo ida). */
  outboundSelectedSeats: Seat[];
  /** Tramo vuelta confirmado (solo ida y vuelta). */
  returnSelectedSeats: Seat[];
  passengers: Passenger[];
  /** Reservas temporales Odoo (`bus_hold_create`); necesarias para `bus_sell` tras el pago. */
  outboundHoldId: number | null;
  returnHoldId: number | null;
  paymentSuccess: boolean;
  timeLeft: number;
}

export type ViajeAction =
  | { type: 'SET_SCREEN'; payload: Screen }
  | { type: 'SET_ORIGIN_ZONE'; payload: ZoneSelectionPayload }
  | { type: 'SET_DESTINATION_ZONE'; payload: ZoneSelectionPayload | null }
  | { type: 'SET_ORIGIN'; payload: StopSelectionPayload }
  | { type: 'SET_DESTINATION'; payload: StopSelectionPayload }
  | { type: 'SET_DATE'; payload: DateInfo | null }
  | { type: 'SET_ROUND_TRIP'; payload: boolean }
  | { type: 'SET_RETURN_DATE'; payload: DateInfo | null }
  | { type: 'SET_SEATS'; payload: Seat[] }
  | {
      type: 'SET_SEAT_MAP';
      payload: {
        seats: Seat[];
        seatMapFloors: SeatMapFloorPlan[] | null;
        seatMapMalla: KioskSeatMallaNormalized | null;
      };
    }
  | { type: 'ADD_SEAT'; payload: Seat }
  | { type: 'REMOVE_SEAT'; payload: string }
  | { type: 'CLEAR_SEATS' }
  | { type: 'SELECT_BUS_FOR_LEG'; payload: { leg: BookingLeg; bus: Bus } }
  | { type: 'COMMIT_OUTBOUND_SEAT_SELECTION' }
  | { type: 'COMMIT_RETURN_SEAT_SELECTION' }
  | { type: 'SET_PASSENGERS'; payload: Passenger[] }
  | { type: 'UPDATE_PASSENGER'; payload: Passenger }
  | { type: 'SET_PAYMENT_SUCCESS'; payload: boolean }
  | { type: 'SET_HOLD_IDS'; payload: { outbound: number | null; return: number | null } }
  | { type: 'SET_TIME_LEFT'; payload: number }
  | { type: 'TICK_TIMER' }
  | { type: 'RESET' }
  | {
      /** Tras expirar el temporizador de reserva: limpia holds, pasajeros y asientos; navega sin borrar origen/destino/fechas/buses elegidos. */
      type: 'RECOVER_FROM_EXPIRED_HOLD';
      payload: { nextScreen: 'BUS_LISTING' | 'SEAT_SELECTION' };
    };
