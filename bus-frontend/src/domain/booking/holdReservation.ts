import type { KioskHoldCreateResult } from '@/src/domain/booking/kioskDtos';

/**
 * Odoo suele enviar datetimes UTC **sin** sufijo `Z` / offset.
 * `Date.parse` los trata como hora local y desplaza ~5 h (p. ej. Perú UTC−5),
 * mostrando absurdos tipo "304:35" en lugar de ~5:00.
 */
function parseOdooExpirationToUtcMs(iso: string): number {
  let s = iso.trim();
  if (!s) return NaN;
  if (s.includes(' ') && !s.includes('T')) {
    s = s.replace(' ', 'T');
  }
  const hasExplicitTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s);
  if (!hasExplicitTz) {
    s = `${s}Z`;
  }
  return Date.parse(s);
}

/** Segundos hasta la caducidad del hold según respuesta Odoo (preferir ISO del servidor). */
export function secondsRemainingFromHold(h: KioskHoldCreateResult): number {
  const ttlCap = Math.max(30, Math.min(h.ttl_seconds ?? 300, 24 * 3600));
  const iso = h.expiration_iso ?? h.expiration;
  if (iso) {
    const t = parseOdooExpirationToUtcMs(iso);
    if (!Number.isNaN(t)) {
      const remaining = Math.max(0, Math.floor((t - Date.now()) / 1000));
      return Math.min(remaining, ttlCap);
    }
  }
  return ttlCap;
}

export function combinedHoldTimeLeftSeconds(
  outbound: KioskHoldCreateResult,
  returnHold: KioskHoldCreateResult | null
): number {
  const a = secondsRemainingFromHold(outbound);
  if (!returnHold) return a;
  const b = secondsRemainingFromHold(returnHold);
  return Math.min(a, b);
}
