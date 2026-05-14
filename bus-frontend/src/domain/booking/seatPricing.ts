/**
 * Precios por tipo de asiento (PEN) — alinear con tarifas Odoo cuando el checkout use montos reales.
 */
export const SEAT_PRICE_PEN: Record<string, number> = {
  standard: 85,
  premium: 120.5,
  economy: 75,
  vip: 120.5,
};

function fallbackPriceForTypeKey(type: string): number {
  const k = type.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SEAT_PRICE_PEN, k)) {
    return SEAT_PRICE_PEN[k];
  }
  if (k.includes('vip') || k === 'premium') return SEAT_PRICE_PEN.premium;
  return SEAT_PRICE_PEN.standard;
}

/** Referencia por tipo (UI agregada); no implica que el asiento venga de Odoo sin precio. */
export function referencePricePenForSeatType(type: string): number {
  return fallbackPriceForTypeKey(type);
}

export function seatPriceFormatted(type: string): string {
  return referencePricePenForSeatType(type).toFixed(2);
}

/** Precio mostrado: tarifa Odoo (`seat_map`) si existe; último recurso tabla local (solo si Odoo no envía monto). */
export function seatDisplayPricePen(seat: { type: string; pricePEN?: number }): number {
  if (typeof seat.pricePEN === 'number' && Number.isFinite(seat.pricePEN)) {
    return seat.pricePEN;
  }
  if (import.meta.env.DEV) {
    console.warn(
      '[kiosk] Asiento sin pricePEN en respuesta Odoo; usando referencia local por tipo:',
      seat.type
    );
  }
  return referencePricePenForSeatType(seat.type);
}

export function formatPen(amount: number): string {
  return amount.toFixed(2);
}
