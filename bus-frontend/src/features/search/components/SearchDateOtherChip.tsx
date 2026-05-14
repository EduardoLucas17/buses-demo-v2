import { X } from 'lucide-react';
import type { DateInfo } from '@/src/domain/booking/types';

type Accent = 'primary' | 'secondary';

type Props = {
  date: DateInfo;
  accent: Accent;
  chipWidthClass: string;
  closeKeyboard: () => void;
  onOpenCalendar: () => void;
  onClear: () => void;
  clearAriaLabel: string;
  groupAriaLabel: string;
};

/**
 * Último hueco de la fila: fecha del calendario en lugar de «+ Otro», con X afilada para borrar.
 */
export function SearchDateOtherChip({
  date,
  accent,
  chipWidthClass,
  closeKeyboard,
  onOpenCalendar,
  onClear,
  clearAriaLabel,
  groupAriaLabel,
}: Props) {
  const tone =
    accent === 'primary'
      ? 'border-primary bg-primary text-on-primary ring-primary/40 hover:brightness-[1.03]'
      : 'border-secondary bg-secondary text-on-secondary ring-secondary/45 hover:brightness-[1.03]';

  const focusClear =
    accent === 'primary'
      ? 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
      : 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <div className={`relative flex shrink-0 ${chipWidthClass}`} role="group" aria-label={groupAriaLabel}>
      <button
        type="button"
        onClick={() => {
          closeKeyboard();
          onOpenCalendar();
        }}
        className={`flex w-full flex-col items-center rounded-2xl border-2 py-3 pl-2 pr-11 ring-2 transition-[filter] sm:rounded-3xl sm:py-3.5 ${tone}`}
      >
        <span className="max-w-full truncate px-1 text-center text-[11px] font-bold opacity-90 sm:text-sm">
          {date.label}
        </span>
        <span className="text-2xl font-black sm:text-3xl">{date.day}</span>
        <span className="text-base font-semibold sm:text-lg">{date.month}</span>
      </button>
      <button
        type="button"
        aria-label={clearAriaLabel}
        onClick={e => {
          e.stopPropagation();
          closeKeyboard();
          onClear();
        }}
        className={`absolute right-1 top-1 z-20 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/75 bg-black/30 text-white backdrop-blur-[1px] transition-colors hover:bg-black/45 active:scale-[0.94] motion-safe:active:scale-[0.94] ${focusClear}`}
      >
        <X className="pointer-events-none h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden />
      </button>
    </div>
  );
}
