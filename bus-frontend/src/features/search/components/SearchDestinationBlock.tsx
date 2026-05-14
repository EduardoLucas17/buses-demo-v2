import { useMemo } from 'react';
import { Bus, AlertCircle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';
import { KioskRailScrollPanel, KioskRailRow } from '@/src/features/kiosk/components/KioskRailPickList';

const DESTINATION_LIST_SCROLL_AREA =
  'scroll-y-touch scroll-y-kiosk-list no-scrollbar max-h-[min(62.4dvh,36rem)] overflow-y-auto px-2 py-3 pr-10 sm:max-h-[min(64.8dvh,38.4rem)] sm:px-3.5 sm:py-4 sm:pr-11';

/** Agrupa ciudades ya ordenadas alfabéticamente (locale es). */
function groupDestinationsByLetter(cities: string[]): { letter: string; cities: string[] }[] {
  const map = new Map<string, string[]>();
  for (const city of cities) {
    const bucket = letterBucket(city);
    if (!map.has(bucket)) map.set(bucket, []);
    map.get(bucket)!.push(city);
  }
  const keys = [...map.keys()].sort((a, b) => {
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });
  return keys.map(letter => ({ letter, cities: map.get(letter)! }));
}

function letterBucket(label: string): string {
  const s = label.trim();
  if (!s) return '#';
  const ch = s.charAt(0);
  if (/[0-9]/.test(ch)) return '#';
  const upper = ch.toLocaleUpperCase('es');
  return /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/.test(ch) ? upper : '#';
}

type Props = {
  origin: string;
  destination: string;
  destQuery: string;
  destError: boolean;
  onDestQueryChange: (value: string) => void;
  onOpenDestinationKeyboard: () => void;
  flashDestError: () => void;
  suggestedDestinations: string[];
  filteredDestinations: string[];
  onSelectDestination: (city: string) => void;
  onClearDestination: () => void;
  closeKeyboard: () => void;
};

export function SearchDestinationBlock({
  origin,
  destination,
  destQuery,
  destError,
  onDestQueryChange,
  onOpenDestinationKeyboard,
  flashDestError,
  suggestedDestinations,
  filteredDestinations,
  onSelectDestination,
  onClearDestination,
  closeKeyboard,
}: Props) {
  const { t } = useTranslation();
  const reducedMotion = usePrefersReducedMotion();
  const destAiHl = useKioskAiHighlight('search-destination-area');
  const hasConfirmedDestination = Boolean(destination.trim());

  const guardOrigin = (fn: () => void) => {
    if (!origin) {
      flashDestError();
      return;
    }
    fn();
  };

  const suggestedGroups = useMemo(
    () => groupDestinationsByLetter(suggestedDestinations),
    [suggestedDestinations]
  );

  const sortedFiltered = useMemo(() => {
    return [...filteredDestinations].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [filteredDestinations]);

  const filteredGroups = useMemo(() => groupDestinationsByLetter(sortedFiltered), [sortedFiltered]);

  /** Catálogo completo: también con destino ya elegido (solo se enmarca la fila; la lista no se oculta). */
  const showFullCatalog =
    origin &&
    suggestedDestinations.length > 0 &&
    (destQuery.trim() === '' || hasConfirmedDestination);

  /** Filtrado solo mientras escribe sin confirmar destino (cambiar texto borra la selección en la pantalla padre). */
  const showFilteredList =
    origin &&
    destQuery.trim() !== '' &&
    !hasConfirmedDestination &&
    filteredDestinations.length > 0;
  const longSuggested = suggestedDestinations.length > 12;
  const longFiltered = filteredDestinations.length > 12;

  return (
    <div
      className={`search-field relative rounded-xl p-4 sm:rounded-xl sm:p-6 md:rounded-xl md:p-7 ${
        destAiHl
          ? 'border-2 border-primary/50 bg-primary-fixed/75 ring-2 ring-inset ring-primary/35'
          : 'border-2 border-outline-variant/10 bg-gradient-to-br from-surface-container-low via-white to-secondary-fixed/[0.12]'
      }`}
      data-kiosk-ai-key="search-destination-area"
    >
      <AnimatePresence>
        {destError ? (
          <motion.div
            key="dest-origin-alert"
            initial={reducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            role="alert"
            aria-live="assertive"
            className="absolute right-4 top-4 z-10 flex max-w-[min(100%,18rem)] items-center gap-2 rounded-xl border-2 border-secondary bg-secondary-fixed px-4 py-3"
          >
            <AlertCircle className="shrink-0 text-secondary" size={22} aria-hidden />
            <span className="text-sm font-bold text-on-surface">{t('search.pickOriginFirstAlert')}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mb-4 flex flex-col gap-2 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-sans text-[10px] font-bold uppercase tracking-[0.28em] text-secondary sm:text-[11px]">
            {t('search.destinationBoardEyebrow')}
          </p>
          <p className="mt-1 font-headline text-xl font-bold tracking-tight text-on-surface sm:text-2xl md:text-[1.65rem]">
            {t('search.destinationLabel')}
          </p>
        </div>
      </div>

      <div
        className={`relative flex min-h-[4rem] items-stretch gap-3 rounded-lg ring-1 ring-inset ring-outline-variant/22 sm:min-h-[4.25rem] sm:gap-4 sm:rounded-lg md:rounded-lg ${
          destError ? 'bg-error-container/[0.12]' : 'bg-white/90'
        }`}
      >
        <div className="flex shrink-0 items-center pl-2 sm:pl-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/14 sm:h-[3.75rem] sm:w-[3.75rem] sm:rounded-2xl">
            <Bus className="h-7 w-7 text-primary sm:h-8 sm:w-8" aria-hidden />
          </div>
        </div>
        <div
          className={`flex min-h-0 min-w-0 flex-1 items-center border-l border-outline-variant/15 pr-2 sm:pr-4 ${
            destError ? 'border-secondary/40' : ''
          }`}
        >
          <input
            id="search-kbd-destination"
            type="text"
            inputMode="none"
            readOnly
            value={destQuery}
            onChange={e => {
              guardOrigin(() => {
                onDestQueryChange(e.target.value);
              });
            }}
            onClick={() => guardOrigin(onOpenDestinationKeyboard)}
            onFocus={e => {
              e.preventDefault();
              guardOrigin(onOpenDestinationKeyboard);
            }}
            placeholder={t('search.destinationPlaceholder')}
            aria-label={t('search.destinationAria')}
            className={`w-full min-h-[3.25rem] cursor-pointer border-0 bg-transparent py-3.5 font-headline text-lg text-on-surface outline-none placeholder:text-outline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-[3.5rem] sm:py-4 sm:text-xl md:text-2xl ${
              hasConfirmedDestination ? 'pr-[4.5rem] sm:pr-20' : 'pr-2'
            }`}
          />
        </div>
        {hasConfirmedDestination ? (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              onClearDestination();
            }}
            className="absolute right-2 top-1/2 flex h-12 w-12 min-h-[48px] min-w-[48px] -translate-y-1/2 items-center justify-center rounded-full text-on-surface/70 transition-colors hover:bg-on-surface/[0.07] hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:right-3 sm:h-14 sm:w-14"
            aria-label={t('search.clearDestinationAria')}
          >
            <X className="h-6 w-6" strokeWidth={2.25} aria-hidden />
          </button>
        ) : null}
      </div>

      {showFullCatalog ? (
        <div className="mt-5 space-y-3 sm:mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-on-surface-variant sm:text-xs">
              {t('search.destinationBoardStripTitle')}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/25 bg-white/90 px-3 py-1 font-sans text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant sm:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden />
              {t('search.suggestionsCount', { count: suggestedDestinations.length })}
            </span>
          </div>
          {longSuggested ? (
            <p className="font-sans text-xs leading-snug text-on-surface-variant sm:text-sm">{t('search.manyDestinationsListHint')}</p>
          ) : suggestedDestinations.length <= 5 ? (
            <p className="font-sans text-xs leading-snug text-on-surface-variant sm:text-sm">
              {t('search.smallPoolHint', { count: suggestedDestinations.length })}
            </p>
          ) : null}

          <KioskRailScrollPanel showFadeHint={longSuggested} scrollAreaClassName={DESTINATION_LIST_SCROLL_AREA}>
            <div className="space-y-5" aria-label={t('search.destinationAria')}>
              {suggestedGroups.map(({ letter, cities }) => (
                <section key={`sg-${letter}`} className="scroll-mt-2">
                  <header className="sticky top-0 z-[1] flex min-h-[3rem] items-center border-b-2 border-outline-variant/12 bg-white/95 px-4 py-3 backdrop-blur-sm sm:min-h-[3.25rem] sm:px-5 sm:py-3.5">
                    <span className="font-headline text-2xl font-bold tabular-nums leading-none text-primary sm:text-[1.65rem]">{letter}</span>
                  </header>
                  <ul className="flex flex-col gap-2.5 pt-2.5 sm:gap-3 sm:pt-3">
                    {cities.map(city => (
                      <li key={city}>
                        <KioskRailRow
                          label={city}
                          accent="primary"
                          selected={destination === city}
                          onPick={() => {
                            onSelectDestination(city);
                            closeKeyboard();
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </KioskRailScrollPanel>
        </div>
      ) : null}

      {showFilteredList ? (
        <div className="mt-5 space-y-3 sm:mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-on-surface-variant sm:text-xs">
              {t('search.filteredHeading')}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/25 bg-white/90 px-3 py-1 font-sans text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant sm:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
              {t('search.suggestionsCount', { count: filteredDestinations.length })}
            </span>
          </div>
          {longFiltered ? (
            <p className="font-sans text-xs text-on-surface-variant sm:text-sm">{t('search.manyDestinationsListHint')}</p>
          ) : null}

          <KioskRailScrollPanel showFadeHint={longFiltered} scrollAreaClassName={DESTINATION_LIST_SCROLL_AREA}>
          <div className="space-y-1" aria-label={t('search.filteredHeading')}>
              {filteredGroups.map(({ letter, cities }) => (
                <section key={`fg-${letter}`}>
                  <header className="sticky top-0 z-[1] flex min-h-[3rem] items-center border-b-2 border-outline-variant/12 bg-white/95 px-4 py-3 backdrop-blur-sm sm:min-h-[3.25rem] sm:px-5 sm:py-3.5">
                    <span className="font-headline text-2xl font-bold tabular-nums leading-none text-secondary sm:text-[1.65rem]">{letter}</span>
                  </header>
                  <ul className="flex flex-col gap-2.5 pt-2.5 sm:gap-3 sm:pt-3">
                    {cities.map(city => (
                      <li key={city}>
                        <KioskRailRow
                          label={city}
                          accent="secondary"
                          selected={destination === city}
                          onPick={() => {
                            onSelectDestination(city);
                            closeKeyboard();
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </KioskRailScrollPanel>
        </div>
      ) : null}

      {origin && !hasConfirmedDestination && destQuery.trim() !== '' && filteredDestinations.length === 0 ? (
        <p className="mt-4 text-center font-sans text-sm text-on-surface-variant sm:text-base">{t('search.noDestinationMatches')}</p>
      ) : null}
    </div>
  );
}
