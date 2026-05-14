import { motion } from 'motion/react';
import { Search, Ticket, User, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  documentNumber: string;
  onDocumentChange: (value: string) => void;
  onSearch: () => void;
  searching: boolean;
  /** Kiosco: campo solo desde teclado en pantalla */
  kioskKeyboard?: boolean;
  onOpenKeyboard?: () => void;
};

export function TicketSearchPanel({
  documentNumber,
  onDocumentChange,
  onSearch,
  searching,
  kioskKeyboard = true,
  onOpenKeyboard,
}: Props) {
  const { t } = useTranslation();
  const handleChange = (raw: string) => {
    onDocumentChange(raw.replace(/\D/g, '').slice(0, 8));
  };

  const openKb = () => {
    onOpenKeyboard?.();
  };

  return (
    <motion.div
      key="search"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className="w-full overflow-hidden rounded-lg border-2 border-outline-variant/12 bg-white sm:rounded-xl"
    >
      <div className="border-b-2 border-primary/10 bg-primary px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-white/20 bg-secondary sm:h-16 sm:w-16 sm:rounded-3xl">
            <Ticket className="text-on-secondary" size={32} strokeWidth={2} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-on-primary/70">
              {t('ticketLookup.eyebrow')}
            </p>
            <h1 className="font-headline text-2xl font-extrabold leading-tight text-on-primary sm:text-3xl md:text-4xl">
              {t('ticketLookup.searchTitle')}
            </h1>
            <p className="mt-2 text-sm text-on-primary/75 sm:text-base">{t('ticketLookup.searchSubtitle')}</p>
          </div>
        </div>
      </div>

      <div className="space-y-6 p-6 sm:p-8">
        <div className="relative">
          <label htmlFor="ticket-lookup-doc" className="sr-only">
            {t('ticketLookup.docLabel')}
          </label>
          <User
            size={24}
            className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-on-surface-variant sm:left-5"
            aria-hidden
          />
          <input
            id="ticket-kbd-doc"
            type="text"
            inputMode={kioskKeyboard ? 'none' : 'numeric'}
            autoComplete="off"
            enterKeyHint="search"
            readOnly={kioskKeyboard}
            value={documentNumber}
            onChange={e => handleChange(e.target.value)}
            onClick={() => kioskKeyboard && openKb()}
            onFocus={e => {
              if (kioskKeyboard) {
                e.preventDefault();
                openKb();
              }
            }}
            placeholder={t('ticketLookup.docPlaceholder')}
            aria-label={t('ticketLookup.docAria')}
            className="font-headline min-h-[4.5rem] w-full cursor-pointer rounded-2xl border-2 border-outline-variant/25 bg-surface-container-low py-3 pl-12 pr-4 text-lg font-bold tracking-wider text-primary outline-none transition-colors placeholder:font-normal placeholder:text-on-surface-variant placeholder:tracking-normal focus:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary/25 sm:min-h-[5rem] sm:rounded-md sm:pl-14 sm:text-xl"
          />
        </div>

        <button
          type="button"
          onClick={onSearch}
          disabled={documentNumber.length < 7 || searching}
          className={`flex min-h-[3.75rem] w-full items-center justify-center gap-3 rounded-full border-2 font-headline text-lg font-extrabold transition-all active:scale-[0.99] sm:min-h-16 sm:text-xl ${
            documentNumber.length >= 7 && !searching
              ? 'border-transparent bg-secondary text-on-secondary hover:brightness-110'
              : 'cursor-not-allowed border-outline-variant/20 bg-surface-container-highest text-outline'
          }`}
        >
          {searching ? (
            <>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
              >
                <Search size={26} />
              </motion.div>
              <span>{t('ticketLookup.searching')}</span>
            </>
          ) : (
            <>
              <span>{t('ticketLookup.searchButton')}</span>
              <ChevronRight size={26} aria-hidden />
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}
