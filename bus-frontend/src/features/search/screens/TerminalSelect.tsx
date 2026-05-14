import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MapPin, Bus, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { useViaje } from '@/src/application/viaje/useViaje';
import { useKioskLoadingSource } from '@/src/application/kiosk/useKioskLoadingSource';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { getSlideScreenMotionProps } from '@/src/shared/a11y/screenTransition';
import { shellClasses } from '@/src/shared/layout/shellClasses';
import { useKioskCatalogQuery } from '@/src/application/kiosk/query/useKioskCatalogQuery';
import { getKioskExtendedErrorReport } from '@/src/application/kiosk/kioskUserFacingError';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { CalendarModal } from '@/src/features/booking/components/CalendarModal';
import { formatDateInfoLabel, dateInfoToDate } from '@/src/domain/booking/dateInfo';
import { SearchDepartureDatesBlock } from '@/src/features/search/components/SearchDepartureDatesBlock';
import { AiFieldTarget } from '@/src/components/ui/m3';
import { SearchReturnDatesBlock } from '@/src/features/search/components/SearchReturnDatesBlock';
import { SearchStickyFooter } from '@/src/features/search/components/SearchStickyFooter';
import { SearchRoundTripBlock } from '@/src/features/search/components/SearchRoundTripBlock';
import { TerminalStopsList } from '@/src/features/search/components/TerminalStopsList';
import { useTerminalSearchTrips } from '@/src/features/search/hooks/useTerminalSearchTrips';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { KioskStaleHelpBand } from '@/src/features/kiosk-stale-help/KioskStaleHelpBand';

export default function TerminalSelect() {
  const { t } = useTranslation();
  const port = useKioskBooking();
  const { setOrigin, setDestination, setScreen, setDate, setReturnDate, setRoundTrip, state } = useViaje();
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const screenMotion = getSlideScreenMotionProps(reducedMotion);

  const catalogQuery = useKioskCatalogQuery();
  const catalog = catalogQuery.data ?? null;
  const catalogLoading = catalogQuery.isPending && !catalogQuery.data;
  const catalogError = catalogQuery.isError
    ? getKioskExtendedErrorReport(t, catalogQuery.error, 'search.catalogLoadError')
    : null;

  const {
    originZoneId,
    destinationZoneId,
    date,
    roundTrip,
    returnDate,
    origin,
    destination,
    screen,
  } = state;

  const originZone = useMemo(
    () => catalog?.location_zones?.find(z => z.id === originZoneId),
    [catalog, originZoneId]
  );
  const destZone = useMemo(
    () => catalog?.location_zones?.find(z => z.id === destinationZoneId),
    [catalog, destinationZoneId]
  );

  const originStops = originZone?.stops ?? [];
  const destStops = destZone?.stops ?? [];

  const [originStopId, setOriginStopIdLocal] = useState<number | null>(null);
  const [destStopId, setDestStopIdLocal] = useState<number | null>(null);

  /**
   * El voice bot lee `state.originStopId` y `state.destinationStopId` para saber
   * qué ya eligió el usuario en pantalla. Antes esos campos solo se escribían
   * al pulsar «Buscar viajes», así que Rumi volvía a pedir la terminal incluso
   * después de tocarla. Sincronizamos apenas hay selección local.
   */
  const setOriginStopId = useCallback(
    (id: number | null) => {
      setOriginStopIdLocal(id);
      if (id == null) return;
      const stop = originStops.find(s => s.id === id);
      if (stop) setOrigin({ name: stop.name, stopId: stop.id });
    },
    [originStops, setOrigin]
  );
  const setDestStopId = useCallback(
    (id: number | null) => {
      setDestStopIdLocal(id);
      if (id == null) return;
      const stop = destStops.find(s => s.id === id);
      if (stop) setDestination({ name: stop.name, stopId: stop.id });
    },
    [destStops, setDestination]
  );

  const [showDepartureCalendar, setShowDepartureCalendar] = useState(false);
  const [showReturnCalendar, setShowReturnCalendar] = useState(false);

  const closeKeyboard = useCallback(() => {}, []);

  const applyDepartureDate = useCallback(
    (day: number, monthIndex: number) => {
      setDate(formatDateInfoLabel(day, monthIndex));
    },
    [setDate]
  );

  const applyReturnDateCal = useCallback(
    (day: number, monthIndex: number) => {
      const candidate = formatDateInfoLabel(day, monthIndex);
      if (date && dateInfoToDate(candidate).getTime() < dateInfoToDate(date).getTime()) {
        return;
      }
      setReturnDate(candidate);
    },
    [date, setReturnDate]
  );

  const trySetReturnFromQuick = useCallback(
    (d: { label: string; day: string; month: string }) => {
      if (!date) {
        setShowReturnCalendar(true);
        return;
      }
      const candidate = { label: d.label, day: d.day, month: d.month };
      const tR = dateInfoToDate(candidate).getTime();
      const tD = dateInfoToDate(date).getTime();
      if (tR < tD) {
        setShowReturnCalendar(true);
        return;
      }
      setReturnDate(candidate);
    },
    [date, setReturnDate]
  );

  /** Si faltan ciudades en el store, volver al paso anterior. */
  useEffect(() => {
    if (!catalogQuery.data) return;
    if (originZoneId != null && destinationZoneId != null) return;
    setScreen('SEARCH');
  }, [catalogQuery.data, originZoneId, destinationZoneId, setScreen]);

  /** Preseleccionar terminal del tótem (Odoo) en la lista de origen. */
  useEffect(() => {
    if (!catalog?.default_origin?.id || originStops.length === 0) return;
    const def = catalog.default_origin.id;
    if (originStops.some(s => s.id === def)) {
      setOriginStopId(def);
    }
  }, [catalog, originStops, setOriginStopId]);


  useEffect(() => {
    if (date != null) return;
    const now = new Date();
    setDate(formatDateInfoLabel(now.getDate(), now.getMonth()));
  }, [date, setDate]);

  useKioskLoadingSource(
    'search-catalog',
    catalogLoading && !catalogError,
    t('kiosk.loadingSplash.TERMINAL_SELECT.title'),
    t('kiosk.loadingSplash.TERMINAL_SELECT.hint')
  );

  const canSearch =
    originStopId != null &&
    destStopId != null &&
    date != null &&
    (!roundTrip || returnDate != null);

  const staleHelpEnabled = Boolean(
    !catalogLoading && !catalogError && catalog && originZone && destZone
  );

  const staleHelpBlockers = useMemo(
    () => [
      { id: STALE_HELP_IDS.terminalOriginStop, resolved: originStopId != null },
      { id: STALE_HELP_IDS.terminalDestStop, resolved: destStopId != null },
      { id: STALE_HELP_IDS.terminalDepartureDate, resolved: date != null },
      {
        id: STALE_HELP_IDS.terminalReturnDate,
        resolved: !roundTrip || returnDate != null,
      },
    ],
    [originStopId, destStopId, date, roundTrip, returnDate]
  );

  useKioskStaleHelpRegistration({
    enabled: staleHelpEnabled,
    screen,
    canProceed: canSearch,
    blockers: staleHelpBlockers,
  });

  const {
    searchBusy,
    serviceSearchError,
    handleSearchTrips,
  } = useTerminalSearchTrips({
    port,
    t,
    canSearch,
    date,
    returnDate,
    roundTrip,
    originStopId,
    destStopId,
    originStops,
    destStops,
    setOrigin,
    setDestination,
    setScreen,
  });

  useGSAP(
    () => {
      if (!containerRef.current || reducedMotion) return;
      gsap.fromTo(
        '.terminal-select-header',
        { y: -24, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out' }
      );
      gsap.fromTo(
        '.terminal-select-field',
        { y: 36, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', stagger: 0.06 }
      );
    },
    { scope: containerRef, dependencies: [reducedMotion] }
  );

  const originCityHeading = originZone?.city_label ?? originZone?.name ?? '';
  const destCityHeading = destZone?.city_label ?? destZone?.name ?? '';

  return (
    <motion.div
      key="terminal-select"
      {...screenMotion}
      data-kiosk-ai-key="screen-terminal-select"
      className="relative flex h-full min-h-0 min-w-0 w-full flex-1 basis-0 flex-col overflow-hidden"
    >
      <main
        ref={containerRef}
        className={`scroll-y-touch relative mx-auto flex min-h-0 w-full max-w-full flex-1 basis-0 flex-col gap-4 overflow-y-auto overscroll-y-contain pb-10 sm:gap-5 sm:pb-12 md:gap-6 md:pb-14 ${shellClasses.mainPad}`}
      >
        {!catalogLoading && serviceSearchError ? (
          <div
            className="w-full max-w-full rounded-2xl border-2 border-error/35 bg-error-container/95 px-4 py-4 text-left"
            role="alert"
            aria-live="assertive"
          >
            <p className="font-headline text-base font-bold text-on-error-container">{t('search.serviceSearchErrorTitle')}</p>
            <p className="mt-2 text-sm font-medium text-on-error-container sm:text-base">{serviceSearchError}</p>
          </div>
        ) : null}

        {!catalogLoading && catalogError ? (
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
              {catalogError}
            </pre>
          </div>
        ) : null}

        {!catalogLoading && !catalogError && catalog && originZone && destZone ? (
          <div className="flex min-h-0 w-full flex-1 flex-col gap-5 md:gap-6">
            <header className="terminal-select-header shrink-0 space-y-3 sm:space-y-4">
              <p className="font-sans text-[10px] font-bold uppercase tracking-[0.28em] text-secondary sm:text-[11px]">
                {t('terminal.stepEyebrow')}
              </p>
              <h1 className="font-headline text-3xl font-extrabold leading-tight text-primary sm:text-4xl md:text-5xl">
                {t('terminal.pickStopsTitle')}
              </h1>
              <p className="max-w-prose text-base leading-relaxed text-on-surface-variant sm:text-lg">{t('terminal.pickStopsSubtitle')}</p>

              <div className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary-fixed/55 via-white to-secondary-fixed/30 p-4 sm:rounded-3xl sm:p-5">
                <p className="text-center font-sans text-[10px] font-bold uppercase tracking-[0.22em] text-primary sm:text-xs">
                  {t('search.routePreviewLabel')}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 gap-y-2 font-headline text-lg font-bold text-on-surface sm:text-xl md:text-2xl">
                  <span className="min-w-0 text-center">{originCityHeading}</span>
                  <ArrowRight className="h-6 w-6 shrink-0 text-primary sm:h-7 sm:w-7" strokeWidth={2.25} aria-hidden />
                  <span className="min-w-0 text-center">{destCityHeading}</span>
                </div>
              </div>
            </header>

            <div className="terminal-select-field grid min-h-0 flex-1 grid-cols-1 gap-[18px] md:min-h-[min(50vh,576px)] md:grid-cols-2 md:items-stretch md:gap-[1.35rem]">
              <KioskStaleHelpBand
                id={STALE_HELP_IDS.terminalOriginStop}
                className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border-2 border-outline-variant/12 bg-white p-2.5 sm:min-h-[288px] sm:rounded-xl sm:p-3.5"
              >
                <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden rounded-lg border border-outline-variant/15 bg-gradient-to-br from-secondary-fixed/38 via-white to-white px-4 py-3.5 sm:gap-[18px] sm:rounded-lg sm:px-5 sm:py-[18px]">
                  <div className="shrink-0">
                    <span className="mb-2.5 inline-flex items-center rounded-full border border-secondary/30 bg-secondary/18 px-3 py-1.5 font-sans text-[9px] font-black uppercase tracking-[0.2em] text-secondary">
                      {t('terminal.columnBadgeOrigin')}
                    </span>
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-secondary/20 sm:rounded-lg">
                        <MapPin className="text-secondary" size={22} aria-hidden />
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-outline">
                          {t('search.routePreviewFrom')}
                        </p>
                        <p className="font-headline text-lg font-bold leading-tight text-on-surface sm:text-xl md:text-2xl">
                          {originCityHeading}
                        </p>
                        <p className="mt-1 font-sans text-[11px] font-semibold text-on-surface-variant sm:text-xs">
                          {t('terminal.originStopsHeading', { city: originCityHeading })}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2.5 font-sans text-[10px] leading-snug text-on-surface-variant sm:text-[11px]">
                      {t('terminal.stopsPanelHint')}
                    </p>
                  </div>
                  <TerminalStopsList
                    stops={originStops}
                    selectedId={originStopId}
                    onSelect={setOriginStopId}
                    accent="secondary"
                    variant="split"
                  />
                </div>
              </KioskStaleHelpBand>

              <KioskStaleHelpBand
                id={STALE_HELP_IDS.terminalDestStop}
                className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border-2 border-outline-variant/12 bg-white p-2.5 sm:min-h-[288px] sm:rounded-xl sm:p-3.5"
              >
                <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden rounded-lg border border-outline-variant/15 bg-gradient-to-br from-primary-fixed/45 via-white to-white px-4 py-3.5 sm:gap-[18px] sm:rounded-lg sm:px-5 sm:py-[18px]">
                  <div className="shrink-0">
                    <span className="mb-2.5 inline-flex items-center rounded-full border border-primary/25 bg-primary/12 px-3 py-1.5 font-sans text-[9px] font-black uppercase tracking-[0.2em] text-primary">
                      {t('terminal.columnBadgeDest')}
                    </span>
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary/12 sm:rounded-lg">
                        <Bus className="text-primary" size={22} aria-hidden />
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-outline">
                          {t('search.routePreviewTo')}
                        </p>
                        <p className="font-headline text-lg font-bold leading-tight text-on-surface sm:text-xl md:text-2xl">
                          {destCityHeading}
                        </p>
                        <p className="mt-1 font-sans text-[11px] font-semibold text-on-surface-variant sm:text-xs">
                          {t('terminal.destStopsHeading', { city: destCityHeading })}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2.5 font-sans text-[10px] leading-snug text-on-surface-variant sm:text-[11px]">
                      {t('terminal.stopsPanelHint')}
                    </p>
                  </div>
                  {destStops.length === 0 ? (
                    <p className="rounded-md border border-dashed border-outline-variant/30 bg-surface-container-low/80 px-3.5 py-7 text-center text-[0.8125rem] text-on-surface-variant">
                      {t('terminal.noStopsInCity')}
                    </p>
                  ) : (
                    <TerminalStopsList
                      stops={destStops}
                      selectedId={destStopId}
                      onSelect={setDestStopId}
                      accent="primary"
                      variant="split"
                    />
                  )}
                </div>
              </KioskStaleHelpBand>
            </div>

            {/* Sin clase terminal-select-field: evita animación GSAP que parece «resaltar» el toggle ida/vuelta */}
            <div className="w-full min-w-0">
              <SearchRoundTripBlock roundTrip={roundTrip} onSetRoundTrip={setRoundTrip} />
            </div>

            <div
              className={
                roundTrip
                  ? 'terminal-select-field grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 md:items-start'
                  : 'terminal-select-field w-full min-w-0'
              }
            >
              <KioskStaleHelpBand id={STALE_HELP_IDS.terminalDepartureDate} className="min-w-0">
                <AiFieldTarget fieldKey="date">
                  <SearchDepartureDatesBlock
                    date={date}
                    onSelectQuickDate={d => setDate({ label: d.label, day: d.day, month: d.month })}
                    onOpenCalendar={() => setShowDepartureCalendar(true)}
                    closeKeyboard={closeKeyboard}
                    onClearDepartureDate={() => setDate(null)}
                    variant={roundTrip ? 'split' : 'full'}
                  />
                </AiFieldTarget>
              </KioskStaleHelpBand>
              {roundTrip ? (
                <KioskStaleHelpBand id={STALE_HELP_IDS.terminalReturnDate} className="min-w-0">
                  <SearchReturnDatesBlock
                    date={date}
                    returnDate={returnDate}
                    onQuickPick={trySetReturnFromQuick}
                    onOpenCalendar={() => setShowReturnCalendar(true)}
                    closeKeyboard={closeKeyboard}
                    onClearReturnDate={() => setReturnDate(null)}
                    variant="split"
                  />
                </KioskStaleHelpBand>
              ) : null}
            </div>
          </div>
        ) : null}
      </main>

      {!catalogLoading && !catalogError && catalog && originZone && destZone ? (
        <SearchStickyFooter
          origin={origin || originCityHeading}
          destination={destination || destCityHeading}
          date={date}
          roundTrip={roundTrip}
          returnDate={returnDate}
          canSearch={canSearch}
          searchBusy={searchBusy}
          primaryLabelKey="search.searchTrips"
          onSearch={() => void handleSearchTrips()}
        />
      ) : null}

      <CalendarModal
        isOpen={showDepartureCalendar}
        onClose={() => setShowDepartureCalendar(false)}
        onSelect={applyDepartureDate}
        title={t('search.calendarDepartureTitle')}
        initialViewDate={date ? dateInfoToDate(date) : null}
      />

      <CalendarModal
        isOpen={showReturnCalendar}
        onClose={() => setShowReturnCalendar(false)}
        onSelect={applyReturnDateCal}
        title={t('search.calendarReturnTitle')}
        minDate={date ? dateInfoToDate(date) : null}
        initialViewDate={
          returnDate ? dateInfoToDate(returnDate) : date ? dateInfoToDate(date) : null
        }
      />
    </motion.div>
  );
}
