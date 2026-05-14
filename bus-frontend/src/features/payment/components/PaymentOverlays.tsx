import { Smartphone, CheckCircle, ChevronDown, X, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import type { ViajeAction } from '@/src/domain/booking/types';
import { shellClasses } from '@/src/shared/layout/shellClasses';

type Dispatch = (a: ViajeAction) => void;

type CardPosProps = {
  open: boolean;
  onClose: () => void;
  /** Cuenta atrás mientras se procesa el cobro con tarjeta (s). */
  secondsLeft: number;
};

export function CardPosOverlay({ open, onClose, secondsLeft }: CardPosProps) {
  const { t } = useTranslation();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:items-center sm:p-8"
        >
          <motion.div
            initial={{ opacity: 0, y: 48 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 32 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="relative flex w-full max-w-lg flex-col items-center gap-5 rounded-xl border-2 border-secondary/25 bg-white px-6 py-8 sm:gap-6 sm:rounded-xl sm:px-10 sm:py-10"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-highest sm:right-5 sm:top-5 sm:h-12 sm:w-12"
              aria-label={t('payment.closeAria')}
            >
              <X size={22} className="text-outline" />
            </button>

            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-secondary/30 bg-secondary font-headline text-2xl font-black tabular-nums text-white sm:h-20 sm:w-20 sm:rounded-lg sm:text-3xl"
              aria-hidden
            >
              {secondsLeft}
            </div>

            <motion.div
              animate={{ y: [0, 10, 0] }}
              transition={{ repeat: Infinity, duration: 1.15, ease: 'easeInOut' }}
              className="flex h-20 w-20 items-center justify-center rounded-lg border-2 border-primary/20 bg-primary/10 sm:h-24 sm:w-24 sm:rounded-xl"
            >
              <ChevronDown className="h-10 w-10 text-primary sm:h-12 sm:w-12" />
            </motion.div>

            <div className="flex flex-col gap-2 text-center">
              <p className="font-headline text-xl font-black tracking-tight text-primary sm:text-3xl">
                {t('payment.posReaderTitle')}
              </p>
              <p className="text-sm font-medium leading-snug text-on-surface-variant sm:text-lg">
                {t('payment.posReaderHint')}
              </p>
            </div>

            <div className="flex w-full items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container-high">
                <motion.div
                  className="h-full rounded-full bg-secondary"
                  initial={{ width: '100%' }}
                  animate={{ width: `${Math.max(0, (secondsLeft / 10) * 100)}%` }}
                  transition={{ duration: 0.35, ease: 'linear' }}
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-3 w-3 animate-bounce rounded-full bg-secondary [animation-delay:0ms]" />
              <div className="h-3 w-3 animate-bounce rounded-full bg-secondary [animation-delay:150ms]" />
              <div className="h-3 w-3 animate-bounce rounded-full bg-secondary [animation-delay:300ms]" />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type PhoneProps = {
  open: boolean;
  onClose: () => void;
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  securityCode: string;
  setSecurityCode: (v: string) => void;
  onSubmit: () => void;
  formValid: boolean;
  /** Campo activo (resaltado); el teclado lo pinta el padre fijo abajo. */
  activeField: 'phone' | 'code';
  onActiveFieldChange: (field: 'phone' | 'code') => void;
  /** Al tocar un campo se abre/muestra el teclado del padre. */
  onRequestKeyboard: () => void;
};

export function PhonePaymentModal({
  open,
  onClose,
  phoneNumber,
  setPhoneNumber,
  securityCode,
  setSecurityCode,
  onSubmit,
  formValid,
  activeField,
  onActiveFieldChange,
  onRequestKeyboard,
}: PhoneProps) {
  const { t } = useTranslation();
  const valid = formValid;

  const focusField = (field: 'phone' | 'code') => {
    onActiveFieldChange(field);
    onRequestKeyboard();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-3 pb-[min(42dvh,280px)] pt-6 backdrop-blur-md sm:items-center sm:px-4 sm:pb-8 sm:pt-8"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            className={`flex max-h-[min(52dvh,520px)] w-full max-w-[min(100%,480px)] flex-col overflow-y-auto rounded-xl border-2 border-outline-variant/20 bg-white sm:max-h-[min(58dvh,560px)] sm:rounded-xl ${shellClasses.modalPanel}`}
          >
            <div className="flex flex-col gap-4 p-6 sm:gap-5 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary text-white sm:h-14 sm:w-14">
                    <Smartphone size={26} />
                  </div>
                  <h3 className="font-headline text-xl font-extrabold text-primary sm:text-3xl">
                    {t('payment.phoneModalTitle')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-highest sm:h-12 sm:w-12"
                  aria-label={t('payment.closeAria')}
                >
                  <X size={22} className="text-outline" />
                </button>
              </div>

              <p className="text-sm text-on-surface-variant sm:text-lg">{t('payment.phoneModalHint')}</p>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <label className="text-base font-bold text-primary sm:text-lg" htmlFor="phone-pay-kbd">
                    {t('payment.phoneField')}
                  </label>
                  <input
                    id="phone-pay-kbd"
                    type="text"
                    inputMode="none"
                    readOnly
                    value={phoneNumber}
                    placeholder={t('payment.phonePlaceholder')}
                    onClick={() => focusField('phone')}
                    onFocus={e => {
                      e.preventDefault();
                      focusField('phone');
                    }}
                    aria-label={t('payment.phoneAria')}
                    className={`min-h-[3.25rem] w-full cursor-pointer rounded-2xl border-2 px-4 text-lg font-medium outline-none transition-all sm:min-h-14 sm:px-6 sm:text-xl ${
                      activeField === 'phone'
                        ? 'border-secondary bg-secondary/5'
                        : 'border-outline-variant/30 bg-surface-container-low'
                    }`}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-base font-bold text-primary sm:text-lg" htmlFor="code-pay-kbd">
                    {t('payment.codeField')}
                  </label>
                  <input
                    id="code-pay-kbd"
                    type="text"
                    inputMode="none"
                    readOnly
                    value={securityCode}
                    placeholder="••••••"
                    onClick={() => focusField('code')}
                    onFocus={e => {
                      e.preventDefault();
                      focusField('code');
                    }}
                    aria-label={t('payment.codeAria')}
                    className={`min-h-[3.25rem] w-full cursor-pointer rounded-2xl border-2 px-4 font-headline text-xl font-black tracking-[0.3em] outline-none transition-all sm:min-h-14 sm:px-6 sm:text-2xl ${
                      activeField === 'code'
                        ? 'border-secondary bg-secondary/5'
                        : 'border-outline-variant/30 bg-surface-container-low'
                    }`}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={onSubmit}
                disabled={!valid}
                className={`flex min-h-14 w-full items-center justify-center gap-3 rounded-full font-headline text-lg font-extrabold transition-all active:scale-[0.99] sm:min-h-16 sm:gap-4 sm:text-xl ${
                  valid
                    ? 'bg-primary text-on-primary hover:brightness-110'
                    : 'cursor-not-allowed border border-outline-variant/20 bg-surface-container-highest text-outline'
                }`}
              >
                {t('payment.confirmPayment')}
                <CheckCircle size={26} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type SuccessProps = {
  open: boolean;
  countdown: number;
  dispatch: Dispatch;
};

export function PaymentSuccessOverlay({ open, countdown, dispatch }: SuccessProps) {
  const { t } = useTranslation();

  const goTicketLookup = () => {
    dispatch({ type: 'SET_PAYMENT_SUCCESS', payload: false });
    dispatch({ type: 'SET_SCREEN', payload: 'TICKET_LOOKUP' });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="success-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 28 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 28 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24, delay: 0.05 }}
            className={`flex w-full flex-col items-center gap-8 rounded-lg border-2 border-primary/35 bg-white p-8 text-center sm:gap-10 sm:rounded-xl sm:p-10 ${shellClasses.modalPanelLg}`}
          >
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary/80">
              {t('payment.successEyebrow')}
            </p>

            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.12 }}
              className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-primary/40 bg-primary text-on-primary sm:h-32 sm:w-32"
            >
              <CheckCircle size={56} fill="currentColor" className="text-white sm:h-[72px] sm:w-[72px]" />
            </motion.div>

            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.4 }}
              className="space-y-3"
            >
              <h4 className="font-headline text-3xl font-black tracking-tight text-primary sm:text-4xl md:text-5xl">
                {t('payment.successTitle')}
              </h4>
              <p className="text-base font-medium leading-snug text-on-surface-variant sm:text-lg md:text-xl">
                {t('payment.successVerified')}
              </p>
              <p className="font-headline text-lg font-bold text-primary sm:text-xl">{t('payment.successPickup')}</p>
              <p className="text-xs font-bold uppercase tracking-wider text-outline">{t('payment.successNextSteps')}</p>
              <ul className="max-w-prose list-disc space-y-2 pl-5 text-left text-sm leading-snug text-on-surface-variant sm:text-base">
                <li>{t('payment.successStepPrint')}</li>
                <li>{t('payment.successStepCode')}</li>
              </ul>
              <p className="max-w-prose text-pretty text-sm text-on-surface-variant sm:text-base">
                {t('payment.successLookupHint')}
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="w-full space-y-3"
            >
              <div className="h-3 w-full overflow-hidden rounded-full border border-primary/25 bg-primary-fixed sm:h-3.5">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 3, ease: 'linear', delay: 0.45 }}
                  className="h-full rounded-full bg-primary"
                />
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-outline sm:text-sm">
                {t('payment.successPrinting')}
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="flex w-full flex-col items-center gap-5 border-t border-outline-variant/10 pt-6"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-primary/25 bg-primary-fixed sm:h-14 sm:w-14">
                  <span className="font-headline text-xl font-black tabular-nums text-primary sm:text-2xl">
                    {countdown}
                  </span>
                </div>
                <p className="text-left text-sm text-on-surface-variant sm:text-base">
                  {t('payment.successCountdown', { count: countdown })}
                </p>
              </div>
              <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={goTicketLookup}
                  className="flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-full border-2 border-primary/35 bg-white px-6 font-headline text-base font-extrabold text-primary-container transition-colors hover:bg-primary-fixed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-[0.99] sm:min-h-14 sm:flex-1 sm:text-lg"
                >
                  <Search className="size-5 shrink-0" strokeWidth={2.5} aria-hidden />
                  {t('payment.successLookupTicket')}
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'RESET' })}
                  className="min-h-[3.25rem] w-full rounded-full border-2 border-primary/30 bg-primary px-8 font-headline text-lg font-extrabold text-on-primary transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-[0.99] sm:min-h-14 sm:flex-1 sm:text-xl"
                >
                  {t('payment.successGoHome')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
