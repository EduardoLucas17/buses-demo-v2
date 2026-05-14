import { useTranslation } from 'react-i18next';

const ROW_KEYS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

type Props = {
  floorCount: number;
};

/**
 * Placeholder mientras llega el mapa desde Odoo; evita el área en blanco.
 */
export function SeatMapSkeleton({ floorCount }: Props) {
  const { t } = useTranslation();

  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">{t('kiosk.seatMapSkeleton')}</span>

      <div className="mb-3 flex w-full shrink-0 flex-col gap-3 rounded-lg border-2 border-outline-variant/15 bg-surface-container-highest/85 p-3 sm:mb-4 sm:rounded-lg sm:p-3.5">
        <div className="flex items-center justify-between gap-2 border-b border-outline-variant/10 pb-2.5 sm:pb-3">
          <div className="h-[4.25rem] w-[4.25rem] shrink-0 rounded-full border-2 border-outline-variant/20 bg-gradient-to-br from-surface-container-high/60 to-surface-container-high/30 sm:h-[4.75rem] sm:w-[4.75rem] animate-pulse" />
          <div className="mx-auto h-7 min-w-[40%] max-w-[11rem] flex-1 rounded-xl bg-gradient-to-r from-outline-variant/15 via-outline-variant/25 to-outline-variant/15 animate-pulse sm:h-8" />
          <div className="h-[3.75rem] w-[3.75rem] shrink-0 rounded-full border border-outline-variant/20 bg-gradient-to-br from-surface-container-high/60 to-surface-container-high/30 sm:h-[4.25rem] sm:w-[4.25rem] animate-pulse" />
        </div>
        <div className="mb-2 flex justify-center">
          <div className="h-4 w-36 rounded-md bg-outline-variant/15 animate-pulse sm:w-44" />
        </div>
        <div
          className={`grid gap-2 sm:gap-3 ${floorCount === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}
        >
          {Array.from({ length: floorCount }, (_, i) => (
            <div
              key={i}
              className="h-14 rounded-2xl border-2 border-outline-variant/10 bg-gradient-to-r from-surface-container-high/50 via-surface-container-high/75 to-surface-container-high/50 animate-pulse sm:h-16"
            />
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2 sm:gap-2.5">
          {[0, 1, 2].map(i => (
            <div
              key={i}
              className="h-8 min-w-[4.5rem] rounded-full border border-outline-variant/15 bg-outline-variant/15 animate-pulse sm:h-9 sm:min-w-[5rem]"
            />
          ))}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
        {[0, 1, 2].map(i => (
          <div key={i} className="flex items-center gap-2">
            <div className="h-4 w-4 shrink-0 rounded-md bg-outline-variant/25 animate-pulse sm:h-5 sm:w-5" />
            <div className="h-3 w-16 rounded bg-outline-variant/20 animate-pulse sm:w-20" />
          </div>
        ))}
      </div>

      <div
        className="scroll-y-touch relative min-h-[min(50vh,22rem)] flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain pt-2 [-webkit-overflow-scrolling:touch]"
        aria-hidden
      >
        <div className="mx-auto flex w-full min-w-0 max-w-[min(100%,26rem)] flex-col gap-[clamp(0.3rem,1.5vw,0.7rem)] px-0 pb-2 sm:max-w-[min(100%,30rem)] sm:gap-[clamp(0.35rem,1.6vw,0.8rem)] sm:px-1">
          {ROW_KEYS.map(row => (
            <div
              key={row}
              className="grid w-full items-stretch gap-[clamp(0.18rem,1.8vw,0.65rem)]"
              style={{
                gridTemplateColumns: `repeat(3, minmax(0, 1fr)) minmax(clamp(0.25rem, 1.5vw, 0.65rem), 0.85rem) repeat(3, minmax(0, 1fr))`,
              }}
            >
              {[0, 1, 2].map(c => (
                <div
                  key={`l-${c}`}
                  className="aspect-square w-full min-w-0 max-w-none rounded-lg border border-outline-variant/10 bg-gradient-to-br from-surface-container-high/55 to-surface-container-high/35 animate-pulse sm:rounded-xl"
                />
              ))}
              <div className="min-h-[1.5rem] w-full min-w-0 max-w-[0.85rem] shrink-0 self-stretch rounded-full bg-outline-variant/15 sm:max-w-[1rem]" />
              {[0, 1, 2].map(c => (
                <div
                  key={`r-${c}`}
                  className="aspect-square w-full min-w-0 max-w-none rounded-lg border border-outline-variant/10 bg-gradient-to-br from-surface-container-high/55 to-surface-container-high/35 animate-pulse sm:rounded-xl"
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
