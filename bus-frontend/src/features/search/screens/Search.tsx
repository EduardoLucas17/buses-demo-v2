import { useMemo } from 'react';
import { useViaje } from '@/src/application/viaje/useViaje';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { KioskStaleHelpBand } from '@/src/features/kiosk-stale-help/KioskStaleHelpBand';
import { useKioskLoadingSource } from '@/src/application/kiosk/useKioskLoadingSource';
import { useSyncVirtualKeyboardPresence } from '@/src/application/kiosk/useSyncVirtualKeyboardPresence';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { getSlideScreenMotionProps } from '@/src/shared/a11y/screenTransition';
import { shellClasses } from '@/src/shared/layout/shellClasses';
import { useSearchScreen } from '@/src/features/search/useSearchScreen';
import { SearchScreenHeader } from '@/src/features/search/components/SearchScreenHeader';
import { SearchRoutePreview } from '@/src/features/search/components/SearchRoutePreview';
import { SearchTerminalSummary } from '@/src/features/search/components/SearchTerminalSummary';
import { SearchDestinationBlock } from '@/src/features/search/components/SearchDestinationBlock';
import { AiFieldTarget } from '@/src/components/ui/m3';
import { SearchKeyboardDock } from '@/src/features/search/components/SearchKeyboardDock';
import { SearchStickyFooter } from '@/src/features/search/components/SearchStickyFooter';
import { useTranslation } from 'react-i18next';

export default function Search() {
  const { t } = useTranslation();
  const { state } = useViaje();
  const m = useSearchScreen();
  useSyncVirtualKeyboardPresence(m.keyboardOpen);
  const reducedMotion = usePrefersReducedMotion();
  const screenMotion = getSlideScreenMotionProps(reducedMotion);
  const catalogBlocking = m.catalogLoading && !m.catalogError;

  const staleSearchBlockers = useMemo(
    () => [{ id: STALE_HELP_IDS.searchDestination, resolved: m.destinationZoneId != null }],
    [m.destinationZoneId]
  );

  useKioskStaleHelpRegistration({
    enabled: !catalogBlocking && state.screen === 'SEARCH',
    screen: state.screen,
    canProceed: m.canPickTerminals,
    blockers: staleSearchBlockers,
  });

  useKioskLoadingSource(
    'search-catalog',
    catalogBlocking,
    t('kiosk.loadingSplash.SEARCH.title'),
    t('kiosk.loadingSplash.SEARCH.hint')
  );

  useGSAP(
    () => {
      if (!m.containerRef.current || reducedMotion) return;

      gsap.fromTo(
        '.search-header',
        { y: -30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' }
      );

      gsap.fromTo(
        '.search-field',
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, ease: 'power3.out', stagger: 0.08 }
      );

      gsap.fromTo(
        '.search-submit-btn',
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' }
      );
    },
    { scope: m.containerRef, dependencies: [reducedMotion] }
  );

  return (
    <motion.div
      key="search"
      {...screenMotion}
      className="relative flex h-full min-h-0 min-w-0 w-full flex-1 basis-0 flex-col overflow-hidden"
    >
      <main
        ref={m.containerRef}
        className={`scroll-y-touch relative mx-auto flex min-h-0 w-full max-w-full flex-1 basis-0 flex-col gap-5 overflow-y-auto overscroll-y-contain pb-10 sm:gap-6 sm:pb-12 md:gap-7 md:pb-14 ${shellClasses.mainPad}`}
      >
        {!catalogBlocking && m.catalogError ? (
          <div
            className="w-full max-w-full rounded-2xl border-2 border-error/35 bg-error-container/95 px-4 py-4 text-left"
            role="alert"
            aria-live="assertive"
          >
            <p className="font-headline text-base font-bold text-on-error-container">{t('search.catalogErrorTitle')}</p>
            <pre
              className="mt-3 max-h-[min(52vh,520px)] overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-snug text-on-error-container sm:text-xs"
              tabIndex={0}
            >
              {m.catalogError}
            </pre>
          </div>
        ) : null}

        {!catalogBlocking ? (
          <>
            <SearchScreenHeader />

            <SearchRoutePreview origin={m.origin} destination={m.destination} />

            <AiFieldTarget fieldKey="origin">
              <SearchTerminalSummary
                cityName={m.origin}
                onChooseTerminals={m.handleGoToTerminalSelect}
                canNavigateToTerminals={m.canPickTerminals}
              />
            </AiFieldTarget>

            <KioskStaleHelpBand id={STALE_HELP_IDS.searchDestination} className="w-full max-w-full">
              <AiFieldTarget fieldKey="destination">
              <SearchDestinationBlock
                origin={m.origin}
                destination={m.destination}
                destQuery={m.destQuery}
                destError={m.destError}
                onDestQueryChange={v => {
                  m.setDestQuery(v);
                  m.clearDestinationZone();
                }}
                onOpenDestinationKeyboard={() => {
                  m.setKeyboardField('destination');
                  m.setKeyboardOpen(true);
                }}
                flashDestError={m.flashDestError}
                suggestedDestinations={m.suggestedDestinations}
                filteredDestinations={m.filteredDestinations}
                onSelectDestination={name => {
                  m.selectDestinationZoneByName(name);
                  m.setDestQuery(name);
                }}
                onClearDestination={() => {
                  m.clearDestinationZone();
                  m.setDestQuery('');
                  m.closeKeyboard();
                }}
                closeKeyboard={m.closeKeyboard}
              />
              </AiFieldTarget>
            </KioskStaleHelpBand>
          </>
        ) : null}
      </main>

      {!catalogBlocking ? (
        <SearchKeyboardDock
          keyboardOpen={m.keyboardOpen}
          keyboardField={m.keyboardField}
          keyboardValue={m.keyboardValue}
          onClose={m.closeKeyboard}
          onInput={m.handleKeyboardInput}
          onBackspace={m.handleKeyboardBackspace}
          onSubmit={m.closeKeyboard}
        />
      ) : null}

      {!catalogBlocking ? (
        <SearchStickyFooter
          origin={m.origin}
          destination={m.destination}
          date={m.date}
          roundTrip={m.roundTrip}
          returnDate={m.returnDate}
          canSearch={m.canPickTerminals}
          primaryLabelKey="search.pickTerminals"
          onSearch={m.handleGoToTerminalSelect}
        />
      ) : null}
    </motion.div>
  );
}
