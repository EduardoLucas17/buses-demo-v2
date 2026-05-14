import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar } from 'lucide-react';
import type { DateInfo } from '@/src/domain/booking/types';
import { getIdaQuickDates } from '@/src/features/search/quickDates';
import { dateInfosEqual } from '@/src/features/search/dateInfoMatch';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';
import { SearchDateOtherChip } from '@/src/features/search/components/SearchDateOtherChip';

type Quick = DateInfo;

type Props = {
  date: DateInfo | null;
  onSelectQuickDate: (d: Quick) => void;
  onOpenCalendar: () => void;
  closeKeyboard: () => void;
  /** Quitar fecha (vuelve a «+ otro» y fichas rápidas). */
  onClearDepartureDate?: () => void;
  /** En columna estrecha (ida+vuelta mitad/mitad): fichas y tipografía algo más compactas. */
  variant?: 'full' | 'split';
};

export function SearchDepartureDatesBlock({
  date,
  onSelectQuickDate,
  onOpenCalendar,
  closeKeyboard,
  onClearDepartureDate,
  variant = 'full',
}: Props) {
  const { t } = useTranslation();
  const presetCount = variant === 'full' ? 6 : 3;
  const idaQuickDates = useMemo(() => getIdaQuickDates(undefined, presetCount), [presetCount]);
  const dateAiHl = useKioskAiHighlight('search-departure-date');
  const split = variant === 'split';
  const chipW = split ? 'w-[4.65rem] sm:w-24' : 'w-[5.35rem] sm:w-28';
  const padOuter = split ? 'p-3 sm:p-4' : 'p-4 sm:p-5';

  const selectedIsPreset =
    date != null && idaQuickDates.some(q => dateInfosEqual(q, date));

  const showCustomInsteadOfOther = Boolean(date && !selectedIsPreset);

  return (
    <div
      className={`search-field group relative overflow-hidden rounded-lg transition-all duration-300 sm:rounded-lg ${padOuter} ${
        dateAiHl
          ? 'border-2 border-primary/45 bg-primary-fixed/75 ring-2 ring-primary/25'
          : 'border-2 border-outline-variant/12 bg-white'
      }`}
      data-kiosk-date-card
      data-kiosk-ai-key="search-departure-date"
    >
      <div className="relative z-10 flex flex-wrap items-start gap-x-3 gap-y-2 sm:flex-nowrap sm:items-center">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 sm:h-11 sm:w-11 sm:rounded-2xl">
          <Calendar className="text-primary" size={22} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-outline sm:text-[11px]">
            {t('search.calendarDepartureTitle')}
          </p>
          <h3
            className={`font-headline font-bold leading-tight text-on-surface ${
              split ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl md:text-[1.65rem]'
            }`}
          >
            {date ? `${date.day} ${date.month}` : t('search.selectDepartureDatePlaceholder')}
          </h3>
        </div>
      </div>
      <div
        className={`relative z-10 flex overflow-x-auto pb-1 pt-0.5 [-webkit-overflow-scrolling:touch] ${
          split ? 'mt-2 gap-1.5 sm:mt-3 sm:gap-2' : 'mt-3 gap-2 sm:mt-4 sm:gap-3'
        }`}
      >
        {idaQuickDates.map((d, i) => (
          <button
            key={`ida-q-${i}-${d.day}-${d.month}`}
            type="button"
            onClick={() => {
              closeKeyboard();
              onSelectQuickDate(d);
            }}
            className={`flex shrink-0 flex-col items-center rounded-2xl py-3 transition-all sm:rounded-3xl sm:py-3.5 ${chipW} ${
              date && dateInfosEqual(date, d)
                ? 'bg-primary text-on-primary ring-2 ring-primary/40'
                : 'bg-white/80 text-on-surface/50 hover:bg-primary/10'
            }`}
          >
            <span
              className={`text-[11px] font-bold sm:text-sm ${
                date && dateInfosEqual(date, d) ? 'text-white/75' : 'text-outline'
              }`}
            >
              {d.label}
            </span>
            <span className="text-2xl font-black sm:text-3xl">{d.day}</span>
            <span className="text-base font-semibold sm:text-lg">{d.month}</span>
          </button>
        ))}

        {showCustomInsteadOfOther && date ? (
          <SearchDateOtherChip
            accent="primary"
            chipWidthClass={chipW}
            date={date}
            closeKeyboard={closeKeyboard}
            onOpenCalendar={onOpenCalendar}
            onClear={() => onClearDepartureDate?.()}
            clearAriaLabel={t('search.clearDepartureDate')}
            groupAriaLabel={t('search.customDepartureSlotAria')}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              closeKeyboard();
              onOpenCalendar();
            }}
            className={`flex shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-primary/40 bg-white/60 py-4 text-primary transition-all hover:border-primary hover:bg-primary/5 sm:rounded-3xl sm:py-5 ${chipW}`}
          >
            <span className="text-3xl font-bold leading-none sm:text-4xl">+</span>
            <span className="text-[11px] font-semibold text-outline sm:text-xs">{t('search.calendarOtherDay')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
