import { motion, AnimatePresence } from 'motion/react';
import { X, RotateCcw, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type NewQueryProps = {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function TicketNewQueryDialog({ open, onCancel, onConfirm }: NewQueryProps) {
  const { t } = useTranslation();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex min-h-[100dvh] items-center justify-center overflow-y-auto bg-on-surface/55 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 24 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="relative my-auto flex w-full max-w-md flex-col items-center gap-6 rounded-lg border-2 border-outline-variant/20 bg-white p-8 text-center sm:rounded-xl sm:p-10"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-secondary/25 bg-secondary/10">
              <RotateCcw size={30} className="text-secondary" />
            </div>
            <div>
              <h4 className="mb-2 font-headline text-xl font-black text-primary sm:text-2xl">
                {t('ticketLookup.dialogNewTitle')}
              </h4>
              <p className="text-sm leading-relaxed text-on-surface-variant sm:text-base">
                {t('ticketLookup.dialogNewBody')}
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onCancel}
                className="h-12 flex-1 rounded-full border-2 border-outline-variant/25 font-headline font-bold text-on-surface-variant transition-all hover:border-secondary hover:text-secondary"
              >
                {t('ticketLookup.cancel')}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="h-12 flex-1 rounded-full bg-secondary font-headline font-bold text-on-secondary transition-all active:scale-[0.99]"
              >
                {t('ticketLookup.dialogConfirm')}
              </button>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label={t('payment.closeAria')}
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-outline-variant/10 bg-surface-container transition-colors hover:bg-surface-container-highest"
            >
              <X size={18} className="text-on-surface-variant" />
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type PrintProps = {
  open: boolean;
  countdown: number;
  onClose: () => void;
  /** Documento con el que se validó la reserva (p. ej. DNI). */
  documentNumber?: string;
  passengerName?: string;
};

export function TicketPrintDialog({
  open,
  countdown,
  onClose,
  documentNumber,
  passengerName,
}: PrintProps) {
  const { t } = useTranslation();
  const docLine = [documentNumber?.trim(), passengerName?.trim()].filter(Boolean).join(' · ');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex min-h-[100dvh] items-center justify-center overflow-y-auto bg-on-surface/55 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 28 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 28 }}
            transition={{ type: 'spring', stiffness: 270, damping: 24, delay: 0.05 }}
            className="relative my-auto flex w-full max-w-lg flex-col items-center gap-8 rounded-lg border-2 border-secondary/45 bg-white p-8 text-center sm:gap-10 sm:rounded-xl sm:p-10 md:max-w-xl"
          >
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-secondary">
              {t('ticketLookup.printEyebrow')}
            </p>

            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.1 }}
              className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-secondary/35 bg-secondary text-on-secondary sm:h-32 sm:w-32"
            >
              <Printer size={52} strokeWidth={2} />
            </motion.div>

            <motion.div
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.18 }}
              className="space-y-2"
            >
              <h4 className="font-headline text-3xl font-black text-primary sm:text-4xl">
                {t('ticketLookup.printingTitle')}
              </h4>
              {docLine ? (
                <p className="text-sm font-semibold text-primary sm:text-base">{docLine}</p>
              ) : null}
              <p className="text-base font-medium text-on-surface sm:text-lg">{t('ticketLookup.printWait')}</p>
              <p className="text-sm text-on-surface-variant sm:text-base">{t('ticketLookup.printTray')}</p>
            </motion.div>

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="w-full space-y-2">
              <div className="h-3 w-full overflow-hidden rounded-full border border-outline-variant/20 bg-surface-container-low sm:h-3.5">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 3, ease: 'linear', delay: 0.38 }}
                  className="h-full rounded-full bg-secondary"
                />
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-outline">{t('ticketLookup.processing')}</p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.42 }}
              className="flex w-full flex-col items-center gap-4 border-t border-outline-variant/10 pt-6"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-secondary/30 bg-secondary/10 sm:h-14 sm:w-14">
                  <span className="font-headline text-xl font-black tabular-nums text-secondary sm:text-2xl">
                    {countdown}
                  </span>
                </div>
                <p className="text-left text-sm text-on-surface-variant sm:text-base">
                  {t('ticketLookup.homeCountdown', { count: countdown })}
                </p>
              </div>
            </motion.div>

            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-outline-variant/15 bg-surface-container transition-colors hover:bg-surface-container-highest"
              aria-label={t('payment.closeAria')}
            >
              <X size={20} className="text-on-surface-variant" />
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
