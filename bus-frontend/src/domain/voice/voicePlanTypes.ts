/**
 * Plan devuelto por Gemini (JSON). Solo flujo **solo ida** en esta versión.
 */
export type VoiceAction =
  | {
      type: 'set_screen';
      screen:
        | 'WELCOME'
        | 'TERMINAL_SELECT'
        | 'SEARCH'
        | 'BUS_LISTING'
        | 'SEAT_SELECTION'
        | 'PASSENGER_DATA'
        | 'PAYMENT';
    }
  | { type: 'set_origin'; city: string }
  | { type: 'set_destination'; city: string }
  | { type: 'set_departure_date'; day: number; monthIndex: number }
  /**
   * Solo resalta un bloque de la pantalla SEARCH (12 s), sin cambiar datos.
   * Útil para orientar («elige la fecha aquí») como el resaltado del plano de asientos.
   */
  | {
      type: 'highlight_search_field';
      field: 'origin' | 'destination' | 'departure_date' | 'round_trip';
    }
  /** Forzar solo ida (recomendado para este asistente). */
  | { type: 'set_one_way' }
  | { type: 'run_service_search' }
  /** Índice 0-based en el listado actual (ida o vuelta según bookingLeg). */
  | { type: 'select_bus_by_index'; index: number }
  /**
   * Abre el servicio con salida igual o más cercana a la hora (24 h). Si no hay exacta, elige la más próxima.
   * Solo tras `run_service_search` y en listado de buses.
   */
  | { type: 'select_bus_by_departure_time'; hour24: number; minute: number }
  /** Elige los primeros N asientos libres del mapa cargado. */
  | { type: 'select_first_available_seats'; count: number }
  /**
   * Piso + preferencia según alineación del bus (2-1, 1-2, etc.): ventana = exteriores;
   * pasillo = junto al pasillo central; solo = bloque con un solo asiento por fila.
   */
  | {
      type: 'select_seats_by_preference';
      floor: number;
      count: number;
      preference: 'window' | 'aisle' | 'solo' | 'any';
    }
  /** Crea hold Odoo y confirma asientos (equivalente a «Continuar» en plano). Solo solo ida. */
  | { type: 'confirm_seats_with_hold' }
  | {
      type: 'set_passengers';
      passengers: { dni: string; nombre: string; apellido: string; email?: string }[];
    }
  | { type: 'go_to_payment' }
  /** Solo en pantalla PAYMENT: abre el modal de Yape (el usuario completa datos y Continuar). */
  | { type: 'open_yape_modal' }
  /** Solo en PAYMENT: inicia flujo de pago con tarjeta (Mercado Pago). */
  | { type: 'open_card_payment' };

export interface VoicePlan {
  message: string;
  actions: VoiceAction[];
}
