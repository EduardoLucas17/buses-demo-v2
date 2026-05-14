/** `/rapitech/kiosk/sell` — emisión de pasajes en Odoo tras el pago. */
export interface KioskSellTicket {
  ticket_number: string;
  seat: string;
  amount: number;
}

export interface KioskSellResult {
  ticket_number: string;
  booking_bundle_id?: string;
  tickets: KioskSellTicket[];
  total_amount: number;
  payment_status: string;
  payment_id?: number | null;
  currency?: string;
}

/**
 * Respuesta de `/rapitech/kiosk/passenger_lookup`.
 * Contrato recomendado en Odoo: **1)** buscar en partner/reservas Odoo (incl. `email` si existe);
 * **2)** si no hay nombre, consultar MIGO; devolver `email` solo si Odoo lo tiene (para pre-rellenar pago).
 */
export type KioskPassengerLookupSource = 'odoo_partner' | 'odoo_booking' | 'migo' | null;

export interface KioskPassengerLookupResult {
  found: boolean;
  source: KioskPassengerLookupSource;
  nombre: string;
  apellido: string;
  /** Correo del contacto en Odoo (partner), si existe; el kiosco lo copia al pagador (primer pasajero) y al campo de pago. */
  email?: string | null;
}

/** `/rapitech/kiosk/ruc_lookup` — Odoo (partner) o MIGO v1. */
export interface KioskRucLookupResult {
  found: boolean;
  source: 'odoo_partner' | 'migo' | null;
  business_name: string;
  estado?: string | null;
}

/** Respuesta de `/rapitech/kiosk/ticket_print`. */
export interface KioskTicketPrintResult {
  ok: boolean;
  error?: string;
  document_type?: string;
  document_number?: string;
  passenger_name?: string;
}

/** Fila devuelta por `bus_ticket_lookup` (primer elemento usado en UI). */
export interface KioskTicketLookupRow {
  dni: string;
  passengerName: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  departureDate: string;
  seatNumber: string;
  seatType: string;
  busCompany: string;
  busPlate: string;
  gate: string;
  duration: string;
  status: 'confirmed' | 'pending';
}
