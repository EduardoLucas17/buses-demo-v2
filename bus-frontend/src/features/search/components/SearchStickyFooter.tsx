import { MapPin, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatSearchFooterTripLine } from '@/src/features/search/searchFooterSummary';
import type { DateInfo } from '@/src/domain/booking/types';
import {
  kioskFooterBarClasses,
  kioskFooterPrimaryButtonClasses,
} from '@/src/shared/ui/kioskFooterClasses';

type Props = {
  origin: string;
  destination: string;
  date: DateInfo | null;
  roundTrip: boolean;
  returnDate: DateInfo | null;
  canSearch: boolean;
  /** Mientras prefetch de servicios está en curso */
  searchBusy?: boolean;
  /** Clave i18n del botón (por defecto «Buscar viajes»). */
  primaryLabelKey?: string;
  onSearch: () => void | Promise<void>;
};

export function SearchStickyFooter({
  origin,
  destination,
  date,
  roundTrip,
  returnDate,
  canSearch,
  searchBusy = false,
  primaryLabelKey = 'search.searchTrips',
  onSearch,
}: Props) {
  const { t } = useTranslation();
  const line = formatSearchFooterTripLine(origin, destination, date, roundTrip, returnDate);
  const busy = searchBusy;
  const buttonEnabled = canSearch && !busy;

  return (
    <div className={`${kioskFooterBarClasses} sm:flex-row sm:items-center sm:justify-between`}>
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-11 sm:w-11 ${
            buttonEnabled ? 'bg-primary' : canSearch && busy ? 'bg-primary/80' : 'bg-surface-dim'
          }`}
        >
          <MapPin size={20} className={buttonEnabled || (canSearch && busy) ? 'text-white' : 'text-outline'} />
        </div>
        <div className="min-w-0">
          <p className="font-headline text-xs font-bold text-primary sm:text-sm">
            {busy
              ? t('search.footerSearching')
              : canSearch
                ? t('search.footerReady')
                : t('search.footerIncomplete')}
          </p>
          <p className="line-clamp-2 font-sans text-[11px] text-on-surface-variant sm:text-xs">{line}</p>
        </div>
      </div>

      <button
        type="button"
        disabled={!buttonEnabled}
        onClick={() => void onSearch()}
        className={`search-submit-btn ${kioskFooterPrimaryButtonClasses(buttonEnabled)} w-full min-h-12 px-6 py-3 text-sm sm:w-auto sm:min-h-[3.25rem] sm:px-8 sm:py-3.5 sm:text-base`}
      >
        {busy ? t('search.searchTripsLoading') : t(primaryLabelKey)}
        <ArrowRight size={22} className={busy ? 'opacity-60' : ''} />
      </button>
    </div>
  );
}
