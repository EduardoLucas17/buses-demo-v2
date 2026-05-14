import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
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
import { mapOdooSeatMapResponse, normalizeKioskCatalog } from '@/src/domain/booking/kioskDtos';
import type { KioskSeatMapDomain } from '@/src/domain/booking/kioskDtos';
import { getOdooJsonRpcRoot } from '@/src/config/env';
import { OdooJsonRpcClient } from '@/src/infrastructure/odoo/odooJsonRpcClient';
import { isOdooSessionExpiredError } from '@/src/infrastructure/odoo/odooSessionErrors';

export class OdooKioskAdapter implements KioskBookingPort {
  private client: OdooJsonRpcClient;
  private sessionReady: Promise<void> | null = null;

  constructor() {
    this.client = new OdooJsonRpcClient(getOdooJsonRpcRoot());
  }

  ensureSession(): Promise<void> {
    if (!this.sessionReady) {
      this.sessionReady = this.client.authenticate().catch(err => {
        this.sessionReady = null;
        throw err;
      });
    }
    return this.sessionReady;
  }

  private invalidateSession(): void {
    this.sessionReady = null;
  }

  /** Autentica y reintenta una vez si Odoo indica sesión caducada (timeout en kiosco / app empaquetada). */
  private async rpc<T>(action: () => Promise<T>): Promise<T> {
    await this.ensureSession();
    try {
      return await action();
    } catch (error) {
      if (!isOdooSessionExpiredError(error)) {
        throw error;
      }
      this.invalidateSession();
      await this.ensureSession();
      return await action();
    }
  }

  async getCatalog(): Promise<KioskCatalog> {
    return this.rpc(async () => {
      const raw = await this.client.call<unknown>('/rapitech/kiosk/catalog', {});
      return normalizeKioskCatalog(raw);
    });
  }

  /**
   * Cataálogo enriquecido (themed_destinations / popular_routes). Si el Odoo
   * conectado no tiene el endpoint, hacemos fallback silencioso al plano —
   * el frontend puede vivir sin las recomendaciones.
   */
  async getCatalogRich(): Promise<KioskCatalog> {
    return this.rpc(async () => {
      try {
        const raw = await this.client.call<unknown>('/rapitech/kiosk/catalog/rich', {});
        return normalizeKioskCatalog(raw);
      } catch (error) {
        /** 404 / método inexistente en backends viejos → fallback al plano. */
        return this.getCatalog();
      }
    });
  }

  async searchServices(params: {
    originId: number;
    destId: number;
    journeyDate: string;
    returnDate?: string;
  }): Promise<KioskServiceSearchResult> {
    const kwargs: Record<string, unknown> = {
      origin_id: params.originId,
      dest_id: params.destId,
      journey_date: params.journeyDate,
    };
    if (params.returnDate) {
      kwargs.return_date = params.returnDate;
    }
    return this.rpc(() =>
      this.client.call<KioskServiceSearchResult>('/rapitech/kiosk/service_search', kwargs)
    );
  }

  async getSeatMap(params: {
    serviceId: string;
    originId?: number | null;
    destId?: number | null;
  }) {
    const body: Record<string, unknown> = {
      service_id: params.serviceId,
    };
    if (params.originId != null && params.destId != null) {
      body.origin_id = params.originId;
      body.dest_id = params.destId;
    }
    return this.rpc(async () => {
      const raw = await this.client.call<Record<string, unknown>>(
        '/rapitech/kiosk/seat_map',
        body
      );
      const mapped: KioskSeatMapDomain = mapOdooSeatMapResponse(raw);
      return mapped;
    });
  }

  async ticketLookup(params: {
    document_type: string;
    document_number: string;
  }): Promise<KioskTicketLookupRow | null> {
    return this.rpc(async () => {
      const rows = await this.client.call<Record<string, unknown>[]>(
        '/rapitech/kiosk/ticket_lookup',
        {
          document_type: params.document_type,
          document_number: params.document_number,
        }
      );
      if (!rows?.length) {
        return null;
      }
      const row = rows[0] as unknown as KioskTicketLookupRow;
      const status: KioskTicketLookupRow['status'] =
        row.status === 'confirmed' ? 'confirmed' : 'pending';
      return {...row, status};
    });
  }

  async ticketPrint(params: {
    document_type: string;
    document_number: string;
  }): Promise<KioskTicketPrintResult> {
    return this.rpc(() =>
      this.client.call<KioskTicketPrintResult>('/rapitech/kiosk/ticket_print', {
        document_type: params.document_type,
        document_number: params.document_number,
      })
    );
  }

  async passengerLookup(params: {
    document_type: string;
    document_number: string;
  }): Promise<KioskPassengerLookupResult> {
    return this.rpc(() =>
      this.client.call<KioskPassengerLookupResult>('/rapitech/kiosk/passenger_lookup', {
        document_type: params.document_type,
        document_number: params.document_number,
      })
    );
  }

  async rucLookup(params: { ruc: string }): Promise<KioskRucLookupResult> {
    return this.rpc(() =>
      this.client.call<KioskRucLookupResult>('/rapitech/kiosk/ruc_lookup', {
        ruc: params.ruc,
      })
    );
  }

  async holdCreate(params: {
    service_id: number;
    seat_ids: string[];
    ttl_seconds?: number;
  }): Promise<KioskHoldCreateResult> {
    return this.rpc(() =>
      this.client.call<KioskHoldCreateResult>('/rapitech/kiosk/hold_create', {
        service_id: params.service_id,
        seat_ids: params.seat_ids,
        ttl_seconds: params.ttl_seconds ?? 300,
      })
    );
  }

  async holdRelease(hold_id: number): Promise<{ success: boolean }> {
    return this.rpc(() =>
      this.client.call<{ success: boolean }>('/rapitech/kiosk/hold_release', {
        hold_id,
      })
    );
  }

  async holdExtend(params: {
    hold_id: number;
    additional_seconds?: number;
    additional_minutes?: number;
  }): Promise<{
    hold_id: number;
    expiration: string;
    expiration_iso: string;
    ttl_seconds_remaining: number;
    extended_by_seconds: number;
  }> {
    const body: Record<string, unknown> = { hold_id: params.hold_id };
    if (params.additional_seconds != null) body.additional_seconds = params.additional_seconds;
    if (params.additional_minutes != null) body.additional_minutes = params.additional_minutes;
    return this.rpc(() =>
      this.client.call<{
        hold_id: number;
        expiration: string;
        expiration_iso: string;
        ttl_seconds_remaining: number;
        extended_by_seconds: number;
      }>('/rapitech/kiosk/hold_extend', body)
    );
  }

  async kioskSell(params: {
    hold_id: number;
    passengers: Record<string, unknown>[];
    return_hold_id?: number;
    return_passengers?: Record<string, unknown>[];
  }): Promise<KioskSellResult> {
    const body: Record<string, unknown> = {
      hold_id: params.hold_id,
      passengers: params.passengers,
    };
    if (params.return_hold_id != null) {
      body.return_hold_id = params.return_hold_id;
    }
    if (params.return_passengers != null && params.return_passengers.length > 0) {
      body.return_passengers = params.return_passengers;
    }
    return this.rpc(() => this.client.call<KioskSellResult>('/rapitech/kiosk/sell', body));
  }

  async planVoiceTurn(params: {
    transcript: string;
    context_json: string;
    voice_profile_id?: string;
    planner_style_hint?: string;
  }): Promise<{ message: string; actions: unknown[] }> {
    const body: Record<string, unknown> = {
      transcript: params.transcript,
      context_json: params.context_json,
    };
    if (params.voice_profile_id) body.voice_profile_id = params.voice_profile_id;
    if (params.planner_style_hint) body.planner_style_hint = params.planner_style_hint;
    return this.rpc(() =>
      this.client.call<{ message: string; actions: unknown[] }>(
        '/rapitech/kiosk/voice_plan',
        body
      )
    );
  }

  async mercadoPagoPublicConfig(): Promise<KioskMercadoPagoPublicConfig> {
    return this.rpc(() =>
      this.client.call<KioskMercadoPagoPublicConfig>('/rapitech/kiosk/mercado_pago/config', {})
    );
  }

  async mercadoPagoProcessPayment(params: {
    token: string;
    payment_method_id: string;
    transaction_amount: number;
    payer_email: string;
    description?: string;
    idempotency_key?: string;
    external_reference?: string;
  }): Promise<KioskMercadoPagoPaymentResult> {
    return this.rpc(() =>
      this.client.call<KioskMercadoPagoPaymentResult>('/rapitech/kiosk/mercado_pago/payment', {
        token: params.token,
        payment_method_id: params.payment_method_id,
        transaction_amount: params.transaction_amount,
        payer_email: params.payer_email,
        description: params.description,
        idempotency_key: params.idempotency_key,
        external_reference: params.external_reference,
      })
    );
  }
}
