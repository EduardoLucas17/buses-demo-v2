import { useRef, useMemo, useState } from 'react';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { KioskStaleHelpBand } from '@/src/features/kiosk-stale-help/KioskStaleHelpBand';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useKioskLoadingSource } from '@/src/application/kiosk/useKioskLoadingSource';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { getSlideScreenMotionProps } from '@/src/shared/a11y/screenTransition';
import { useViaje } from '@/src/application/viaje/useViaje';
import { useBusListingData } from '@/src/application/kiosk/useBusListingData';
import { shellClasses } from '@/src/shared/layout/shellClasses';
import { BusListingTripSection } from '@/src/features/bus-listing/components/BusListingTripSection';
import { BusServiceCard } from '@/src/features/bus-listing/components/BusServiceCard';
import { ScrollMoreHint } from '@/src/components/ui/ScrollMoreHint';
import type { Bus as BusType } from '@/src/types';
import {
  getTripArrivalDateTime,
  getTripDepartureDateTime,
} from '@/src/domain/booking/tripSchedule';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Bus, Undo } from 'lucide-react';

export default function BusListing() {
  const { t } = useTranslation();
  const [selectingBusId, setSelectingBusId] = useState<string | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const { state, dispatch, handleBack } = useViaje();
  const {
    origin,
    destination,
    date,
    roundTrip,
    returnDate,
    bookingLeg,
    selectedBusOutbound,
  } = state;
  const { buses, loading, error } = useBusListingData();
  const reducedMotion = usePrefersReducedMotion();
  const screenMotion = getSlideScreenMotionProps(reducedMotion);

  const isReturnLeg = bookingLeg === 'return';

  const visibleBuses = useMemo(() => {
    if (
      !isReturnLeg ||
      !roundTrip ||
      !selectedBusOutbound ||
      !date ||
      !returnDate
    ) {
      return buses;
    }
    const outboundArrival = getTripArrivalDateTime(date, selectedBusOutbound);
    return buses.filter(bus => {
      const retDepart = getTripDepartureDateTime(returnDate, bus);
      return retDepart.getTime() >= outboundArrival.getTime();
    });
  }, [
    isReturnLeg,
    roundTrip,
    selectedBusOutbound,
    date,
    returnDate,
    buses,
  ]);

  const returnFilteredOut =
    isReturnLeg &&
    roundTrip &&
    !loading &&
    !error &&
    buses.length > 0 &&
    visibleBuses.length === 0;

  const useVirtualList = visibleBuses.length >= 12;
  const rowVirtualizer = useVirtualizer({
    count: useVirtualList ? visibleBuses.length : 0,
    getScrollElement: () => mainScrollRef.current,
    estimateSize: () => 188,
    overscan: 4,
  });

  const handleSelectBus = (bus: BusType) => {
    if (selectingBusId) return;
    setSelectingBusId(bus.id);
    dispatch({ type: 'SELECT_BUS_FOR_LEG', payload: { leg: bookingLeg, bus } });
  };

  const showLoadingOverlay = loading && !error;

  const canProceedBusListing = Boolean(
    error || returnFilteredOut || visibleBuses.length === 0
  );

  const busListingBlockers = useMemo(
    () => [
      {
        id: STALE_HELP_IDS.busListingList,
        resolved: canProceedBusListing,
      },
    ],
    [canProceedBusListing]
  );

  useKioskStaleHelpRegistration({
    enabled: !showLoadingOverlay,
    screen: 'BUS_LISTING',
    canProceed: canProceedBusListing,
    blockers: busListingBlockers,
  });

  useKioskLoadingSource(
    'bus-listing',
    showLoadingOverlay,
    t('kiosk.loadingSplash.BUS_LISTING.title'),
    t('kiosk.loadingSplash.BUS_LISTING.hint')
  );

  return (
    <motion.div
      key="bus-listing"
      {...screenMotion}
      className="relative flex h-full min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden"
    >
      {showLoadingOverlay ? null : (
        <main
          ref={mainScrollRef}
          className={`scroll-y-touch flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto overflow-x-hidden overscroll-y-contain pb-10 sm:gap-6 md:gap-7 sm:pb-14 ${shellClasses.mainPad}`}
        >
          <header className="bus-listing-header shrink-0 space-y-3 sm:space-y-4">
            <p className="font-sans text-[10px] font-bold uppercase tracking-[0.28em] text-secondary sm:text-[11px]">
              {isReturnLeg ? t('busListing.eyebrowReturn') : t('busListing.eyebrowResults')}
            </p>
            <h1 className="font-headline text-3xl font-extrabold leading-tight text-primary sm:text-4xl md:text-[2.75rem]">
              {isReturnLeg ? t('busListing.titleReturn') : t('busListing.titleOutbound')}
            </h1>
            {error ? (
              <p className="max-w-prose text-pretty text-sm text-on-surface-variant sm:text-base">{t('busListing.errorLead')}</p>
            ) : (
              <p className="max-w-prose text-pretty text-sm text-on-surface-variant sm:text-base">
                {isReturnLeg
                  ? returnFilteredOut
                    ? t('busListing.returnFiltered')
                    : t('busListing.returnHint', { count: visibleBuses.length })
                  : t('busListing.outboundHint', { count: buses.length })}
              </p>
            )}
          </header>

          {error ? (
            <div
              role="alert"
              aria-live="assertive"
              className="shrink-0 rounded-lg border-2 border-error/35 bg-error-container/95 p-5 sm:rounded-xl sm:p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
                <AlertCircle className="mx-auto h-11 w-11 shrink-0 text-error sm:mx-0 sm:h-12 sm:w-12" strokeWidth={2} aria-hidden />
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <p className="font-headline text-lg font-bold text-on-error-container sm:text-xl">{t('busListing.errorBannerTitle')}</p>
                  <p className="mt-2 text-sm leading-relaxed text-on-error-container sm:text-base">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleBack}
                className="mt-6 flex w-full touch-manipulation items-center justify-center gap-2 rounded-xl border-2 border-error/40 bg-white px-5 py-4 font-headline text-base font-bold text-error transition-colors hover:bg-white sm:mx-auto sm:w-auto sm:min-w-[14rem] sm:rounded-2xl sm:py-3.5"
              >
                <Undo className="h-6 w-6 shrink-0" aria-hidden />
                {t('busListing.tryAgainBack')}
              </button>
            </div>
          ) : null}

          <BusListingTripSection
            origin={origin}
            destination={destination}
            date={date}
            roundTrip={roundTrip}
            returnDate={returnDate}
            leg={bookingLeg}
          />

          {returnFilteredOut ? (
            <section
              className="shrink-0 rounded-lg border-2 border-secondary/35 bg-secondary-fixed/35 px-5 py-5 text-center sm:rounded-xl sm:p-6 sm:text-left"
              role="status"
            >
              <p className="text-sm leading-relaxed text-on-surface sm:text-base">{t('kiosk.returnFilteredDetail')}</p>
              <button
                type="button"
                onClick={handleBack}
                className="mt-5 flex w-full touch-manipulation items-center justify-center gap-2 rounded-xl border-2 border-secondary/50 bg-white px-5 py-4 font-headline text-base font-bold text-on-surface transition-colors hover:bg-white sm:mx-auto sm:inline-flex sm:w-auto sm:min-w-[14rem] sm:rounded-2xl sm:py-3.5"
              >
                <Undo className="h-6 w-6 shrink-0 text-secondary" aria-hidden />
                {t('busListing.tryAgainBack')}
              </button>
            </section>
          ) : null}

          {useVirtualList ? (
            <div
              data-ai-glow-target="bus"
              className="relative mb-10 min-w-0"
              role="list"
              aria-label={t('busListing.listAria')}
              style={{ height: rowVirtualizer.getTotalSize() }}
            >
              {rowVirtualizer.getVirtualItems().map(virtualRow => {
                const bus = visibleBuses[virtualRow.index]!;
                const isFirst = virtualRow.index === 0;
                const card = (
                  <BusServiceCard
                    bus={bus}
                    index={virtualRow.index}
                    roundTrip={roundTrip}
                    onSelect={handleSelectBus}
                    selecting={selectingBusId === bus.id}
                    disabled={selectingBusId !== null && selectingBusId !== bus.id}
                    asListItem={false}
                  />
                );
                return (
                  <div
                    key={bus.id}
                    role="listitem"
                    className="absolute left-0 top-0 w-full min-w-0 pb-3 sm:pb-4"
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                    data-index={virtualRow.index}
                  >
                    {isFirst ? (
                      <KioskStaleHelpBand id={STALE_HELP_IDS.busListingList} className="block w-full min-w-0">
                        {card}
                      </KioskStaleHelpBand>
                    ) : (
                      card
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <ul data-ai-glow-target="bus" className="mb-10 flex list-none flex-col gap-3 sm:gap-4" aria-label={t('busListing.listAria')}>
              {visibleBuses.map((bus, index) => {
                const shared = {
                  bus,
                  index,
                  roundTrip,
                  onSelect: handleSelectBus,
                  selecting: selectingBusId === bus.id,
                  disabled: selectingBusId !== null && selectingBusId !== bus.id,
                };
                if (index === 0) {
                  return (
                    <li key={bus.id} className="list-none">
                      <KioskStaleHelpBand id={STALE_HELP_IDS.busListingList} className="block w-full min-w-0">
                        <BusServiceCard {...shared} asListItem={false} />
                      </KioskStaleHelpBand>
                    </li>
                  );
                }
                return <BusServiceCard key={bus.id} {...shared} />;
              })}
            </ul>
          )}

          {!error && !returnFilteredOut && visibleBuses.length === 0 ? (
            <section
              className="mx-auto w-full max-w-lg shrink-0 rounded-lg border-2 border-dashed border-outline-variant/30 bg-surface-container-low/95 px-6 py-10 text-center sm:rounded-xl sm:px-8 sm:py-12"
              role="status"
              aria-labelledby="bus-listing-empty-title"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-secondary/35 bg-secondary/12 sm:h-[4.5rem] sm:w-[4.5rem]">
                <Bus className="text-secondary" size={34} strokeWidth={2} aria-hidden />
              </div>
              <h2 id="bus-listing-empty-title" className="mt-5 font-headline text-xl font-bold leading-tight text-on-surface sm:text-2xl">
                {isReturnLeg ? t('busListing.noReturnTitle') : t('busListing.noOutboundTitle')}
              </h2>
              <p className="mt-3 text-pretty text-sm leading-relaxed text-on-surface-variant sm:text-base">
                {isReturnLeg ? t('busListing.emptyReturn') : t('busListing.emptyOutbound')}
              </p>
              <button
                type="button"
                onClick={handleBack}
                className="mt-8 flex w-full touch-manipulation items-center justify-center gap-2 rounded-xl border-2 border-primary bg-primary px-6 py-4 font-headline text-base font-extrabold text-on-primary transition-colors hover:border-primary-container hover:bg-primary-container motion-safe:active:scale-[0.99] sm:rounded-2xl sm:py-[1.125rem] sm:text-lg"
              >
                <Undo className="h-6 w-6 shrink-0" aria-hidden />
                {t('busListing.backToAdjust')}
              </button>
              <p className="mt-4 text-xs leading-snug text-on-surface-variant sm:text-sm">{t('busListing.emptyBackHint')}</p>
            </section>
          ) : null}
        </main>
      )}

      {!showLoadingOverlay ? (
        <ScrollMoreHint
          containerRef={mainScrollRef}
          active={!loading && !error && visibleBuses.length > 4}
          message={t('busListing.scrollMoreSchedules')}
        />
      ) : null}
    </motion.div>
  );
}
