import type {
  KioskCatalog,
  KioskHoldCreateResult,
  KioskMercadoPagoPaymentResult,
  KioskMercadoPagoPublicConfig,
  KioskPassengerLookupResult,
  KioskRucLookupResult,
  KioskSellResult,
  KioskServiceSearchResult,
  KioskTicketLookupRow,
  KioskTicketPrintResult,
} from '@/src/domain/booking/kioskDtos';
import type { KioskSeatMapDomain } from '@/src/domain/booking/kioskDtos';

/**
 * Puerto de aplicación: operaciones del kiosco contra Odoo.
 */
export interface KioskBookingPort {
  ensureSession(): Promise<void>;

  getCatalog(): Promise<KioskCatalog>;

  /**
   * Catálogo **enriquecido**: misma forma que `getCatalog()` + `themed_destinations`,
   * `popular_routes`, `available_themes`, `city_theme_tags`. El backend lo sirve
   * en `/rapitech/kiosk/catalog/rich`. Si el endpoint no está disponible (Odoo
   * viejo), el adaptador puede hacer fallback al catálogo plano.
   */
  getCatalogRich?(): Promise<KioskCatalog>;

  searchServices(params: {
    originId: number;
    destId: number;
    journeyDate: string;
    returnDate?: string;
  }): Promise<KioskServiceSearchResult>;

  /**
   * Plano de asientos. `originId`/`destId` (paradas como en `searchServices`) alinean precios con la búsqueda.
   */
  getSeatMap(params: {
    serviceId: string;
    originId?: number | null;
    destId?: number | null;
  }): Promise<KioskSeatMapDomain>;

  ticketLookup(params: {
    document_type: string;
    document_number: string;
  }): Promise<KioskTicketLookupRow | null>;

  /** Registra reimpresión por documento (misma reserva que la consulta). */
  ticketPrint(params: {
    document_type: string;
    document_number: string;
  }): Promise<KioskTicketPrintResult>;

  passengerLookup(params: {
    document_type: string;
    document_number: string;
  }): Promise<KioskPassengerLookupResult>;

  /** RUC → razón social: primero ``res.partner`` en Odoo, luego MIGO (token solo en servidor). */
  rucLookup(params: { ruc: string }): Promise<KioskRucLookupResult>;

  /** Mercado Pago (Payment Brick / Yape): clave pública para el SDK; sin secretos. */
  mercadoPagoPublicConfig(): Promise<KioskMercadoPagoPublicConfig>;

  /** Reserva temporal de asientos antes del pago. */
  holdCreate(params: {
    service_id: number;
    seat_ids: string[];
    ttl_seconds?: number;
  }): Promise<KioskHoldCreateResult>;

  holdRelease(hold_id: number): Promise<{ success: boolean }>;

  /**
   * Renueva la expiración del hold sumando segundos a la vigencia actual
   * (backend `bus_hold_extend`). Uso típico: cuando el kiosko detecta
   * que el countdown de PAYMENT bajó de 60 s y el Mercado Pago Brick
   * sigue abierto — extendemos para que el cliente no pierda el asiento
   * por unos segundos de demora en aprobar.
   *
   * Lanza si el hold ya caducó o si el total excede el TTL máximo
   * permitido por el servidor.
   */
  holdExtend(params: {
    hold_id: number;
    additional_seconds?: number;
    additional_minutes?: number;
  }): Promise<{
    hold_id: number;
    expiration: string;
    expiration_iso: string;
    ttl_seconds_remaining: number;
    extended_by_seconds: number;
  }>;

  /** Confirma venta en Odoo (pasajes) tras cobro exitoso. */
  kioskSell(params: {
    hold_id: number;
    passengers: Record<string, unknown>[];
    return_hold_id?: number;
    return_passengers?: Record<string, unknown>[];
  }): Promise<KioskSellResult>;

  /**
   * Voice planner (Gemini vía proxy Odoo). Odoo guarda la API key en
   * `ir.config_parameter` y el kiosco nunca la ve — antes la teníamos
   * embebida en el bundle y se filtraba al abrir el `.asar`.
   */
  planVoiceTurn(params: {
    transcript: string;
    context_json: string;
    voice_profile_id?: string;
    planner_style_hint?: string;
  }): Promise<{ message: string; actions: unknown[] }>;

  /** Envía token generado en el cliente; el cobro se ejecuta en Odoo con access token. */
  mercadoPagoProcessPayment(params: {
    token: string;
    payment_method_id: string;
    transaction_amount: number;
    payer_email: string;
    description?: string;
    idempotency_key?: string;
    /** Misma referencia externa que en la tienda (Bricks/Yape); si no se envía, Odoo genera KIOSK-… */
    external_reference?: string;
  }): Promise<KioskMercadoPagoPaymentResult>;
}
