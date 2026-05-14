import { Bus, ArrowRight, Calendar } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BookingLeg, DateInfo } from '@/src/domain/booking/types';
import { formatTripDatesSummaryLine } from '@/src/domain/booking/tripSummaryText';

type Props = {
  origin: string;
  destination: string;
  date: DateInfo | null;
  roundTrip: boolean;
  returnDate: DateInfo | null;
  /** Listado de vuelta: ruta invertida y fecha de regreso. */
  leg?: BookingLeg;
};

export function BusListingTripSection({
  origin,
  destination,
  date,
  roundTrip,
  returnDate,
  leg = 'outbound',
}: Props) {
  const { t } = useTranslation();
  const isReturn = leg === 'return';
  const line =
    isReturn && returnDate
      ? t('trip.returnLegSummary', {
          day: returnDate.day,
          month: returnDate.month,
          year: 2026,
        })
      : formatTripDatesSummaryLine(date, roundTrip, returnDate, {
          outboundLabel: t('trip.outbound'),
          returnLabel: t('trip.return'),
        });

  return (
    <section className="w-full rounded-lg border border-primary/25 bg-gradient-to-br from-primary-fixed/55 via-white to-secondary-fixed/25 p-4 sm:rounded-xl sm:p-5 md:p-6">
      <p className="mb-2 font-sans text-[10px] font-bold uppercase tracking-[0.22em] text-primary sm:text-[11px]">
        {isReturn ? t('busListing.tripSectionChooseReturnBus') : t('busListing.tripSectionYourTrip')}
      </p>
      {isReturn && roundTrip && (
        <p className="mb-4 max-w-prose text-sm font-medium leading-relaxed text-on-surface-variant sm:text-base">
          {t('busListing.tripSectionReturnHelp')}
        </p>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 font-headline text-lg font-extrabold leading-tight text-on-surface sm:text-xl md:text-2xl">
            <Bus className="shrink-0 text-secondary" size={22} aria-hidden />
            <span className="min-w-0">{isReturn ? destination : origin}</span>
            <ArrowRight className="shrink-0 text-primary sm:h-6 sm:w-6" size={20} aria-hidden strokeWidth={2.25} />
            <span className="min-w-0">{isReturn ? origin : destination}</span>
          </div>
        </div>
        <div className="shrink-0 rounded-xl border border-outline-variant/18 bg-white px-4 py-3 sm:min-w-[11rem] sm:text-right">
          <p className="mb-1 flex items-center gap-2 font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-outline sm:justify-end">
            <Calendar size={14} className="text-secondary" aria-hidden />
            {t('busListing.datesLabel')}
          </p>
          <p className="font-headline text-sm font-bold leading-snug text-on-surface sm:text-base">{line}</p>
        </div>
      </div>
    </section>
  );
}
