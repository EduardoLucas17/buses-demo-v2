/** `/rapitech/kiosk/mercado_pago/config` — solo datos públicos para el SDK en el navegador. */
export interface KioskMercadoPagoPublicConfig {
  public_key: string;
  test_mode: boolean;
  /** Alineado con el proveedor Odoo (checkout Bricks + Yape en web). */
  use_bricks_checkout?: boolean;
}

/** `/rapitech/kiosk/mercado_pago/payment` — resultado del cobro en MP (access token solo en servidor). */
export interface KioskMercadoPagoPaymentResult {
  approved: boolean;
  pending: boolean;
  status: string;
  status_detail?: string;
  payment_id?: number;
}
