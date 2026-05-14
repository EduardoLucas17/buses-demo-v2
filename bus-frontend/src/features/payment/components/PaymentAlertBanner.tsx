import type { TFunction } from 'i18next';
import { AlertTriangle } from 'lucide-react';
import type { MercadoRejectPayload } from '@/src/domain/booking/mercadoPagoRejection';
import { mercadoRejectionCopy } from '@/src/domain/booking/mercadoPagoRejection';

type MercadoProps = {
  variant: 'mercado_reject';
  payload: MercadoRejectPayload;
  t: TFunction;
};

type PlainProps = {
  variant: 'plain';
  message: string;
};

type Props = MercadoProps | PlainProps;

/**
 * Aviso de fallo de pago: rechazo MP (mensaje guiado) u otro error (texto plano).
 */
export function PaymentAlertBanner(props: Props) {
  if (props.variant === 'plain') {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="rounded-2xl border-2 border-error/25 bg-error-container px-4 py-3 text-sm font-medium leading-relaxed text-on-error-container"
      >
        {props.message}
      </div>
    );
  }

  const copy = mercadoRejectionCopy(props.payload, props.t);
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="rounded-2xl border-2 border-secondary/40 bg-secondary-fixed/95 px-4 py-4 sm:px-5 sm:py-5"
    >
      <div className="flex gap-3 sm:gap-4">
        <div className="shrink-0 pt-0.5 text-secondary" aria-hidden>
          <AlertTriangle className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.25} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-headline text-base font-extrabold text-on-surface sm:text-lg">{copy.title}</p>
          <p className="mt-2 text-sm font-medium leading-relaxed text-on-surface sm:text-base">{copy.body}</p>
          <p className="mt-3 border-t border-outline-variant/25 pt-3 text-sm font-semibold text-on-surface-variant">
            {copy.hint}
          </p>
        </div>
      </div>
    </div>
  );
}
