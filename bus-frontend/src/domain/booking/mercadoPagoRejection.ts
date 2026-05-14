import type { TFunction } from 'i18next';

/** Códigos `status_detail` habituales de la API de Mercado Pago (alineados con Odoo `rapitech_mercado_pago/const.py`). */
const KNOWN_REJECTION_CODES: ReadonlySet<string> = new Set([
  'cc_rejected_bad_filled_card_number',
  'cc_rejected_bad_filled_date',
  'cc_rejected_bad_filled_other',
  'cc_rejected_bad_filled_security_code',
  'cc_rejected_blacklist',
  'cc_rejected_call_for_authorize',
  'cc_rejected_card_disabled',
  'cc_rejected_card_error',
  'cc_rejected_duplicated_payment',
  'cc_rejected_high_risk',
  'cc_rejected_insufficient_amount',
  'cc_rejected_invalid_installments',
  'cc_rejected_max_attempts',
  'cc_rejected_other_reason',
]);

export type MercadoRejectPayload = {
  status: string;
  status_detail?: string;
};

/**
 * Extrae el código `cc_rejected_*` desde respuestas tipo `rejected(cc_rejected_call_for_authorize)`
 * o desde el campo `status_detail` plano.
 */
export function parseMercadoDetailCode(statusDetail?: string, status?: string): string | null {
  const tryParse = (raw: string): string | null => {
    const s = raw.trim();
    if (!s) return null;
    const paren = /\((cc_rejected[a-z0-9_]+)\)/i.exec(s);
    if (paren) return paren[1].toLowerCase();
    if (/^cc_rejected[a-z0-9_]+$/i.test(s)) return s.toLowerCase();
    return null;
  };
  const fromDetail = tryParse(statusDetail || '');
  if (fromDetail) return fromDetail;
  return tryParse(status || '');
}

/**
 * Textos para tótem: título, cuerpo (motivo) y locución corta para TTS.
 */
export function mercadoRejectionCopy(
  info: MercadoRejectPayload,
  t: TFunction
): { title: string; body: string; hint: string; speech: string } {
  const code = parseMercadoDetailCode(info.status_detail, info.status);
  const title = t('payment.mpRejectedTitle');

  const body =
    code && KNOWN_REJECTION_CODES.has(code)
      ? t(`payment.mpRejectDetail.${code}`)
      : t('payment.mpRejectedUnknown', {
          status: String(info.status || '—'),
          detail: String(info.status_detail || '').trim() || '—',
        });

  const hint = t('payment.mpRejectedHint');

  const speech =
    code && KNOWN_REJECTION_CODES.has(code)
      ? t(`voiceAssistant.mpRejectSpeak.${code}`)
      : t('voiceAssistant.paymentRejectedSpeakFallback', {
        status: String(info.status || '—'),
        });

  return { title, body, hint, speech };
}
