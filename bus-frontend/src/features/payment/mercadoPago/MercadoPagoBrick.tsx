import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { loadMercadoPagoSdk } from '@/src/features/payment/mercadoPago/loadMercadoPagoSdk';
import { kioskUuid } from '@/src/features/payment/paymentIdempotency';
import type { MercadoRejectPayload } from '@/src/domain/booking/mercadoPagoRejection';

type MercadoPagoCtor = new (publicKey: string, options?: { locale?: string }) => {
  bricks: () => {
    create: (
      name: string,
      divId: string,
      settings: Record<string, unknown>
    ) => Promise<{ unmount?: () => void }>;
  };
};

/** Datos que devuelve el Card Payment Brick en onSubmit (MP / sdk-js). */
type CardPaymentSubmitData = {
  token?: string;
  payment_method_id?: string;
  issuer_id?: string;
  installments?: number;
  transaction_amount?: number;
  payer?: {
    email?: string;
    identification?: { type?: string; number?: string };
  };
};

type Props = {
  publicKey: string;
  amount: number;
  payerEmail: string;
  /** DNI u otro doc del titular (Perú: 8 dígitos para DNI) — prellena el brick. */
  payerDocumentNumber?: string;
  description: string;
  externalReference: string;
  onApproved: () => void;
  onPending?: () => void;
  /** Cobro denegado por MP (rechazo); preferir sobre el mensaje genérico de `onError`. */
  onPaymentRejected?: (info: MercadoRejectPayload) => void;
  onError: (message: string) => void;
};

/**
 * Card Payment Brick (solo tarjeta, token → Odoo).
 * No usa el brick `payment` multimedio: en MP ese flujo espera `preferenceId` como en
 * `rapitech_mercado_pago` (checkout Odoo); sin preferencia el GET de inicialización suele responder 400.
 */
export function MercadoPagoBrick({
  publicKey,
  amount,
  payerEmail,
  payerDocumentNumber = '',
  description,
  externalReference,
  onApproved,
  onPending,
  onPaymentRejected,
  onError,
}: Props) {
  const { t, i18n } = useTranslation();
  const port = useKioskBooking();
  const unmountRef = useRef<(() => void) | null>(null);
  /** Evita doble envío del brick (segundo cobro / segundo kioskSell → HOLD_NOT_FOUND). */
  const brickSubmitLockedRef = useRef(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  /** Id único por instancia (evita choque con StrictMode / remount). */
  const containerIdRef = useRef(kioskUuid('mercado-pago-card'));

  const locale = i18n.language.startsWith('en') ? 'en-US' : 'es-PE';

  /** Evita remontar el brick cuando el padre re-renderiza (p. ej. `timeLeft` cada segundo). */
  const onApprovedRef = useRef(onApproved);
  const onPendingRef = useRef(onPending);
  const onPaymentRejectedRef = useRef(onPaymentRejected);
  const onErrorRef = useRef(onError);
  const portRef = useRef(port);
  const tRef = useRef(t);
  useLayoutEffect(() => {
    onApprovedRef.current = onApproved;
    onPendingRef.current = onPending;
    onPaymentRejectedRef.current = onPaymentRejected;
    onErrorRef.current = onError;
    portRef.current = port;
    tRef.current = t;
  });

  useEffect(() => {
    let cancelled = false;
    const containerId = containerIdRef.current;

    async function mount() {
      try {
        await loadMercadoPagoSdk();
        if (cancelled) return;
        const w = window as Window & { MercadoPago?: MercadoPagoCtor };
        const MP = w.MercadoPago;
        if (!MP) {
          onErrorRef.current(tRef.current('payment.mpSdkMissing'));
          setStatus('error');
          return;
        }
        const mp = new MP(publicKey, { locale });
        const bricksBuilder = mp.bricks();

        const digits = payerDocumentNumber.replace(/\D/g, '');
        const payer: Record<string, unknown> = {
          email: payerEmail.trim(),
        };
        if (digits.length >= 6) {
          let idType = 'DNI';
          if (digits.length === 11) idType = 'RUC';
          else if (digits.length === 9) idType = 'C.E';
          payer.identification = {
            type: idType,
            number: digits,
          };
        }

        const ctrl = await bricksBuilder.create('cardPayment', containerId, {
          initialization: {
            amount,
            payer,
          },
          customization: {
            paymentMethods: {
              maxInstallments: 1,
            },
          },
          callbacks: {
            onReady: () => {
              if (!cancelled) setStatus('ready');
            },
            onSubmit: async (cardData: unknown) => {
              if (brickSubmitLockedRef.current) {
                return;
              }
              brickSubmitLockedRef.current = true;
              const cd = cardData as CardPaymentSubmitData;
              const token = cd.token || '';
              const payment_method_id = cd.payment_method_id || 'unknown';
              const emailForPayment = (cd.payer?.email ?? payerEmail).trim();
              const tr = tRef.current;
              if (!token) {
                brickSubmitLockedRef.current = false;
                onErrorRef.current(tr('payment.mpNoToken'));
                return;
              }
              try {
                const res = await portRef.current.mercadoPagoProcessPayment({
                  token,
                  payment_method_id,
                  transaction_amount: amount,
                  payer_email: emailForPayment,
                  description,
                  external_reference: externalReference,
                });
                if (res.approved) {
                  onApprovedRef.current();
                  return;
                }
                if (res.pending) {
                  onPendingRef.current?.();
                  onApprovedRef.current();
                  return;
                }
                brickSubmitLockedRef.current = false;
                const rejectPayload: MercadoRejectPayload = {
                  status: String(res.status),
                  status_detail: res.status_detail != null ? String(res.status_detail) : undefined,
                };
                if (onPaymentRejectedRef.current) {
                  onPaymentRejectedRef.current(rejectPayload);
                } else {
                  onErrorRef.current(
                    res.status_detail
                      ? tr('payment.errorPaymentStatus', {
                          status: String(res.status),
                          detail: String(res.status_detail),
                        })
                      : tr('payment.errorPaymentNotApproved', { status: String(res.status) })
                  );
                }
              } catch (e) {
                brickSubmitLockedRef.current = false;
                onErrorRef.current(e instanceof Error ? e.message : tr('payment.errorSellGeneric'));
              }
            },
            onError: (error: unknown) => {
              onErrorRef.current(
                error instanceof Error ? error.message : tRef.current('payment.mpFormError')
              );
            },
          },
        });
        unmountRef.current = () => {
          ctrl.unmount?.();
        };
      } catch (e) {
        if (!cancelled) {
          setStatus('error');
          onErrorRef.current(e instanceof Error ? e.message : tRef.current('payment.mpBrickInitError'));
        }
      }
    }

    void mount();
    return () => {
      cancelled = true;
      brickSubmitLockedRef.current = false;
      unmountRef.current?.();
      unmountRef.current = null;
    };
  }, [
    publicKey,
    amount,
    payerEmail,
    payerDocumentNumber,
    description,
    externalReference,
    locale,
  ]);

  return (
    <div className="min-h-[280px] w-full">
      {status === 'loading' && (
        <p className="text-center text-sm text-on-surface-variant">{t('payment.mpLoadingMethods')}</p>
      )}
      <div id={containerIdRef.current} className="w-full" />
    </div>
  );
}
