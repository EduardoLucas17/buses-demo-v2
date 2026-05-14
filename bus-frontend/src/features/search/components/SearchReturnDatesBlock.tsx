import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar } from 'lucide-react';
import type { DateInfo } from '@/src/domain/booking/types';
import { getReturnQuickDates } from '@/src/features/search/quickDates';
import { dateInfosEqual } from '@/src/features/search/dateInfoMatch';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';
import { SearchDateOtherChip } from '@/src/features/search/components/SearchDateOtherChip';

type Quick = DateInfo;

type Props = {
  date: DateInfo | null;
  returnDate: DateInfo | null;
  onQuickPick: (d: Quick) => void;
  onOpenCalendar: () => void;
  closeKeyboard: () => void;
  onClearReturnDate?: () => void;
  variant?: 'full' | 'split';
};

export function SearchReturnDatesBlock({
  date,
  returnDate,
  onQuickPick,
  onOpenCalendar,
  closeKeyboard,
  onClearReturnDate,
  variant = 'full',
}: Props) {
  const { t } = useTranslation();
  const returnQuickDates = useMemo(
    () => (date ? getReturnQuickDates(date) : []),
    [date]
  );
  const split = variant === 'split';
  const chipW = split ? 'w-[4.65rem] sm:w-24' : 'w-[5.35rem] sm:w-28';
  const padOuter = split ? 'p-3 sm:p-4' : 'p-4 sm:p-5';
  const returnAiHl = useKioskAiHighlight('search-return-date');

  const selectedIsPreset =
    returnDate != null && returnQuickDates.some(q => dateInfosEqual(q, returnDate));

  const showCustomInsteadOfOther = Boolean(
    date && returnDate && !selectedIsPreset
  );

  return (
    <div
      className={`search-field group relative overflow-hidden rounded-lg transition-all duration-300 sm:rounded-lg ${padOuter} ${
        returnAiHl
          ? 'border-2 border-secondary/45 bg-secondary-fixed/75 ring-2 ring-secondary/25'
          : 'border-2 border-outline-variant/12 bg-white hover:border-outline-variant/25'
      }`}
      data-kiosk-date-card
      data-kiosk-ai-key="search-return-date"
    >
      <div className="relative z-10 flex flex-wrap items-start gap-x-3 gap-y-2 sm:flex-nowrap sm:items-center">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/15 sm:h-11 sm:w-11 sm:rounded-2xl">
          <Calendar className="text-secondary" size={22} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-outline sm:text-[11px]">
            {t('search.calendarReturnTitle')}
          </p>
          <h3
            className={`font-headline font-bold leading-tight text-on-surface ${
              split ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl md:text-[1.65rem]'
            }`}
          >
            {returnDate ? `${returnDate.day} ${returnDate.month}` : t('search.selectReturnDatePlaceholder')}
          </h3>
        </div>
      </div>
      <div
        className={`relative z-10 flex overflow-x-auto pb-1 pt-0.5 [-webkit-overflow-scrolling:touch] ${
          split ? 'mt-2 gap-1.5 sm:mt-3 sm:gap-2' : 'mt-3 gap-2 sm:mt-4 sm:gap-3'
        }`}
      >
        {returnQuickDates.map((d, i) => (
          <button
            key={`ret-${i}-${d.day}-${d.month}`}
            type="button"
            disabled={!date}
            onClick={() => {
              closeKeyboard();
              onQuickPick(d);
            }}
            className={`flex shrink-0 flex-col items-center rounded-2xl py-3 transition-all disabled:cursor-not-allowed disabled:opacity-40 sm:rounded-3xl sm:py-3.5 ${chipW} ${
              returnDate && dateInfosEqual(returnDate, d)
                ? 'bg-secondary text-on-secondary ring-2 ring-secondary/45'
                : 'bg-surface-container text-on-surface/50 hover:bg-secondary/15'
            }`}
          >
            <span
              className={`text-[11px] font-bold sm:text-sm ${
                returnDate && dateInfosEqual(returnDate, d) ? 'text-white/85' : 'text-outline'
              }`}
            >
              {d.label}
            </span>
            <span className="text-2xl font-black sm:text-3xl">{d.day}</span>
            <span className="text-base font-semibold sm:text-lg">{d.month}</span>
          </button>
        ))}

        {showCustomInsteadOfOther && returnDate ? (
          <SearchDateOtherChip
            accent="secondary"
            chipWidthClass={chipW}
            date={returnDate}
            closeKeyboard={closeKeyboard}
            onOpenCalendar={onOpenCalendar}
            onClear={() => onClearReturnDate?.()}
            clearAriaLabel={t('search.clearReturnDate')}
            groupAriaLabel={t('search.customReturnSlotAria')}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!date) return;
              closeKeyboard();
              onOpenCalendar();
            }}
            disabled={!date}
            className={`flex shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-secondary/50 bg-surface-container py-4 text-secondary transition-all hover:border-secondary hover:bg-secondary/5 disabled:cursor-not-allowed disabled:opacity-40 sm:rounded-3xl sm:py-5 ${chipW}`}
          >
            <span className="text-3xl font-bold leading-none sm:text-4xl">+</span>
            <span className="text-[11px] font-semibold text-outline sm:text-xs">{t('search.calendarOtherDay')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
