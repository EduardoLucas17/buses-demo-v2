import { useTranslation } from 'react-i18next';
import { isPaymentContactReady, isValidPaymentEmail } from '@/src/domain/booking/paymentContactValidation';

type Props = {
  email: string;
  onEmailChange: (v: string) => void;
  /** Mismo acento que bloques activos en búsqueda (primary / ring). */
  emphasizeSection?: boolean;
  /** Resaltado cuando el asistente de voz indica el campo correo. */
  emailVoiceHighlight?: boolean;
  /** Abre el teclado virtual (kiosco). */
  onRequestEmailKeyboard?: () => void;
  /** Si el teclado está oculto, muestra atajo para abrirlo. */
  emailKeyboardOpen?: boolean;
  wantsInvoice: boolean;
  onWantsInvoiceChange: (v: boolean) => void;
  invoiceVat: string;
  onInvoiceVatChange: (v: string) => void;
  invoiceBusinessName: string;
  onInvoiceBusinessNameChange: (v: string) => void;
  /** Teclado RUC / razón social (kiosco). */
  onRequestInvoiceRucKeyboard?: () => void;
  onRequestInvoiceBusinessKeyboard?: () => void;
  invoiceKeyboardActive?: 'ruc' | 'business' | null;
  /** Consulta Odoo / MIGO en curso (11 dígitos). */
  rucLookupBusy?: boolean;
};

/**
 * Correo obligatorio para Mercado Pago; factura opcional (se guarda en Odoo al confirmar venta).
 */
export function PaymentContactFields({
  email,
  onEmailChange,
  emphasizeSection = false,
  emailVoiceHighlight = false,
  onRequestEmailKeyboard,
  emailKeyboardOpen = false,
  wantsInvoice,
  onWantsInvoiceChange,
  invoiceVat,
  onInvoiceVatChange,
  invoiceBusinessName,
  onInvoiceBusinessNameChange,
  onRequestInvoiceRucKeyboard,
  onRequestInvoiceBusinessKeyboard,
  invoiceKeyboardActive = null,
  rucLookupBusy = false,
}: Props) {
  const { t } = useTranslation();
  const emailOk = email.trim().length === 0 ? null : isValidPaymentEmail(email);
  const contactReady = isPaymentContactReady({
    email,
    wantsInvoice,
    invoiceVat,
    invoiceBusinessName,
  });

  return (
    <section
      className={`rounded-lg border-2 p-4 sm:rounded-lg sm:p-6 ${
        emphasizeSection
          ? 'border-primary/45 bg-primary-fixed/75 ring-2 ring-primary/25'
          : 'border-primary/20 bg-surface-container-low/90'
      }`}
      aria-labelledby="payment-contact-heading"
    >
      <h2
        id="payment-contact-heading"
        className="font-headline text-lg font-extrabold text-primary sm:text-xl"
      >
        {t('payment.contactHeading')}
      </h2>

      <div className="mt-4 space-y-3">
        <div
          className={
            emailVoiceHighlight
              ? 'rounded-md border-2 border-primary bg-primary/[0.09] p-3 transition-[border-color,background-color] duration-300 sm:rounded-lg sm:p-4'
              : ''
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="payment-contact-email" className="text-sm font-bold text-primary">
              {t('payment.emailLabel')} <span className="text-error">*</span>
              {emailVoiceHighlight ? (
                <span className="ml-2 inline-block rounded-lg border border-primary/40 bg-primary/15 px-2 py-0.5 font-headline text-[0.65rem] font-extrabold uppercase tracking-wide text-primary sm:text-xs">
                  {t('payment.emailVoiceBadge')}
                </span>
              ) : null}
            </label>
            {onRequestEmailKeyboard && !emailKeyboardOpen ? (
              <button
                type="button"
                onClick={() => onRequestEmailKeyboard()}
                className="rounded-full border-2 border-primary/35 bg-primary-fixed/90 px-3 py-1.5 font-headline text-xs font-bold text-primary sm:text-sm"
              >
                {t('payment.keyboard')}
              </button>
            ) : null}
          </div>
          <input
            id="payment-contact-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t('payment.emailPlaceholder')}
            value={email}
            onChange={e => onEmailChange(e.target.value)}
            onFocus={() => onRequestEmailKeyboard?.()}
            aria-describedby={emailVoiceHighlight ? 'payment-email-voice-hint' : undefined}
            className={`mt-1 w-full rounded-2xl border-2 bg-white px-4 py-3 font-headline text-base text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
              emailVoiceHighlight
                ? 'border-primary ring-2 ring-primary/35'
                : 'border-outline-variant/30 focus:border-primary/50'
            }`}
          />
          {emailVoiceHighlight ? (
            <p id="payment-email-voice-hint" className="mt-2 text-xs font-semibold text-primary" role="status">
              {t('payment.emailVoiceHint')}
            </p>
          ) : null}
          {emailOk === false ? (
            <p className="mt-1 text-xs font-medium text-on-error-container" role="alert" aria-live="assertive">
              {t('payment.emailInvalid')}
            </p>
          ) : null}
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-outline-variant/20 bg-white/80 px-3 py-3">
          <input
            type="checkbox"
            checked={wantsInvoice}
            onChange={e => onWantsInvoiceChange(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 rounded border-outline-variant text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          />
          <span className="text-sm leading-snug text-on-surface">
            <span className="font-bold text-primary">{t('payment.invoiceCheckbox')}</span>
            <span className="mt-0.5 block text-on-surface-variant">{t('payment.invoiceSubtext')}</span>
          </span>
        </label>

        {wantsInvoice ? (
          <div
            className={`space-y-3 rounded-xl border bg-white/90 p-3 sm:p-4 ${
              emphasizeSection
                ? 'border-primary/35 ring-1 ring-primary/20'
                : 'border-outline-variant/15'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="payment-invoice-ruc" className="text-sm font-bold text-primary">
                  {t('payment.rucLabel')} <span className="text-error">*</span>
                </label>
                {onRequestInvoiceRucKeyboard && invoiceKeyboardActive !== 'ruc' ? (
                  <button
                    type="button"
                    onClick={() => onRequestInvoiceRucKeyboard()}
                    className="rounded-full border-2 border-primary/35 bg-primary-fixed/90 px-3 py-1.5 font-headline text-xs font-bold text-primary sm:text-sm"
                  >
                    {t('payment.keyboard')}
                  </button>
                ) : null}
              </div>
              <input
                id="payment-invoice-ruc"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="20XXXXXXXXX"
                maxLength={11}
                value={invoiceVat}
                onChange={e => onInvoiceVatChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                onFocus={() => onRequestInvoiceRucKeyboard?.()}
                className="mt-1 w-full rounded-2xl border-2 border-outline-variant/30 bg-white px-4 py-3 font-headline text-base tracking-wider text-primary outline-none focus:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              />
              {rucLookupBusy ? (
                <p className="mt-1 text-xs font-medium text-on-surface-variant" role="status">
                  {t('payment.rucLookupBusy')}
                </p>
              ) : null}
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="payment-invoice-name" className="text-sm font-bold text-primary">
                  {t('payment.businessNameLabel')} <span className="text-error">*</span>
                </label>
                {onRequestInvoiceBusinessKeyboard && invoiceKeyboardActive !== 'business' ? (
                  <button
                    type="button"
                    onClick={() => onRequestInvoiceBusinessKeyboard()}
                    className="rounded-full border-2 border-primary/35 bg-primary-fixed/90 px-3 py-1.5 font-headline text-xs font-bold text-primary sm:text-sm"
                  >
                    {t('payment.keyboard')}
                  </button>
                ) : null}
              </div>
              <input
                id="payment-invoice-name"
                type="text"
                autoComplete="organization"
                placeholder={t('payment.businessPlaceholder')}
                value={invoiceBusinessName}
                onChange={e => onInvoiceBusinessNameChange(e.target.value)}
                onFocus={() => onRequestInvoiceBusinessKeyboard?.()}
                className="mt-1 w-full rounded-2xl border-2 border-outline-variant/30 bg-white px-4 py-3 font-headline text-base text-primary outline-none focus:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              />
            </div>
          </div>
        ) : null}

        {!contactReady && email.trim().length > 0 ? (
          <p className="text-xs font-medium text-secondary" role="status">
            {t('payment.completeEmail')}
            {wantsInvoice ? t('payment.completeEmailAndInvoice') : ''}
            {t('payment.completeToPay')}
          </p>
        ) : null}
      </div>
    </section>
  );
}
