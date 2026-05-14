import { motion } from 'motion/react';
import { Search, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  onRetry: () => void;
};

export function TicketNotFoundPanel({ onRetry }: Props) {
  const { t } = useTranslation();
  return (
    <motion.div
      key="notfound"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className="rounded-lg border-2 border-outline-variant/12 bg-white p-8 text-center sm:rounded-xl sm:p-12"
    >
      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-outline-variant/15 bg-surface-container-low sm:h-24 sm:w-24">
        <Search size={40} className="text-outline" strokeWidth={1.5} />
      </div>
      <h3 className="mb-2 font-headline text-2xl font-extrabold text-primary sm:text-3xl">
        {t('ticketLookup.notFoundTitle')}
      </h3>
      <p className="mb-8 text-base text-on-surface-variant sm:text-lg">{t('ticketLookup.notFoundBody')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[3.5rem] items-center justify-center gap-2 rounded-full border-2 border-secondary/30 bg-secondary px-10 font-headline text-lg font-extrabold text-on-secondary transition-all hover:brightness-110 active:scale-[0.99]"
      >
        <RotateCcw size={22} />
        {t('ticketLookup.retry')}
      </button>
    </motion.div>
  );
}
