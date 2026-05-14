import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useKioskLoadingSource } from '@/src/application/kiosk/useKioskLoadingSource';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useViajeCommands } from '@/src/application/viaje/useViaje';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { useShallow } from 'zustand/react/shallow';
import {
  selectBookingLeg,
  selectDate,
  selectDestination,
  selectOrigin,
  selectReturnDate,
  selectRoundTrip,
  selectSeatTotalPen,
  selectSeats,
  selectSelectedSeatCount,
  selectSelectedSeats,
} from '@/src/application/viaje/viajeSelectors';
import { shellClasses } from '@/src/shared/layout/shellClasses';
import { kioskFixedFooterMainBottomPad } from '@/src/shared/ui/kioskFooterClasses';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { getSlideScreenMotionProps } from '@/src/shared/a11y/screenTransition';
import type { Seat } from '@/src/domain/booking/types';
import { isStairSeatId } from '@/src/domain/booking/seatMapIdentity';
import { useSeatUiMeta } from '@/src/features/seat-selection/hooks/useSeatUiMeta';
import { useSeatCategoryFilter } from '@/src/features/seat-selection/hooks/useSeatCategoryFilter';
import { getSeatButtonClassName } from '@/src/features/seat-selection/seatButtonClass';
import { formatTripDatesSummaryLine } from '@/src/domain/booking/tripSummaryText';
import { formatPen, seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import { useSeatMapLoader } from '@/src/application/kiosk/useSeatMapLoader';
import { useSeatInteraction } from '@/src/features/seat-selection/useSeatInteraction';
import { SeatSelectionHeroBar } from '@/src/features/seat-selection/components/SeatSelectionHeroBar';
import { SeatFloorCategoryPanel } from '@/src/features/seat-selection/components/SeatFloorCategoryPanel';
import { SeatLegendAndHint } from '@/src/features/seat-selection/components/SeatLegendAndHint';
import { SeatMapMallaScrollArea } from '@/src/features/seat-selection/components/SeatMapMallaScrollArea';
import { SeatDetailModal } from '@/src/features/seat-selection/components/SeatDetailModal';
import { SeatSelectionAccordionSummary } from '@/src/features/seat-selection/components/SeatSelectionAccordionSummary';
import { SeatSelectionFooter } from '@/src/features/seat-selection/components/SeatSelectionFooter';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { combinedHoldTimeLeftSeconds } from '@/src/domain/booking/holdReservation';
import {
  KIOSK_VOICE_SEAT_HINT,
  type KioskVoiceSeatHintDetail,
} from '@/src/shared/events/kioskVoiceEvents';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';
import type { KioskHoldCreateResult } from '@/src/domain/booking/kioskDtos';
import type { KioskSeatMallaNormalized } from '@/src/domain/booking/seatMapMallaNormalized';

export default function SeatSelection() {
  const { t } = useTranslation();
  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const userChoseFloorRef = useRef(false);
  const voiceHighlightClearRef = useRef<number | null>(null);
  const { seatMapLoading, seatMapLoadFailure } = useSeatMapLoader();
  useKioskLoadingSource(
    'seat-map',
    seatMapLoading,
    t('kiosk.loadingSplash.SEAT_SELECTION.title'),
    t('kiosk.loadingSplash.SEAT_SELECTION.hint')
  );
  const reducedMotion = usePrefersReducedMotion();
  const screenMotion = getSlideScreenMotionProps(reducedMotion);
  const seatMapAiHl = useKioskAiHighlight('seat-map-area');
  const port = useKioskBooking();
  const { toggleSeat, dispatch } = useViajeCommands();
  const {
    seats,
    seatMapMalla,
    selectedSeats,
    origin,
    destination,
    date,
    roundTrip,
    returnDate,
    bookingLeg,
    selectedBusOutbound,
    selectedBusReturn,
    passengerCount,
    totalPrice,
    seatCount,
  } = useViajeStore(
    useShallow(s => ({
      seats: selectSeats(s),
      seatMapMalla: s.seatMapMalla,
      selectedSeats: selectSelectedSeats(s),
      origin: selectOrigin(s),
      destination: selectDestination(s),
      date: selectDate(s),
      roundTrip: selectRoundTrip(s),
      returnDate: selectReturnDate(s),
      bookingLeg: selectBookingLeg(s),
      selectedBusOutbound: s.selectedBusOutbound,
      selectedBusReturn: s.selectedBusReturn,
      passengerCount: s.passengers.length,
      totalPrice: selectSeatTotalPen(s),
      seatCount: selectSelectedSeatCount(s),
    }))
  );

  const selectedBus = bookingLeg === 'return' ? selectedBusReturn : selectedBusOutbound;

  const { floorCount, floorsDetail, floorHints, hasStructuredMap } = useSeatUiMeta(seatMapMalla, seats);

  const seatMapReady = Boolean(seatMapMalla?.has_template && seatMapMalla.floors?.length && !seatMapLoadFailure);

  const seatsById = useMemo(() => {
    const m = new Map<string, Seat>();
    for (const s of seats) {
      m.set(String(s.id).trim(), s);
    }
    return m;
  }, [seats]);

  const {
    categoryOptions,
    sortedCategoryKeys,
    legendCategories,
    categoryHighlight,
    toggleCategoryHighlight,
  } = useSeatCategoryFilter({ seats, selectedBus });

  const isReturnLeg = bookingLeg === 'return';
  const canConfirmReturn =
    !roundTrip || !isReturnLeg || (passengerCount > 0 && seatCount === passengerCount);
  const canConfirmOutbound = seatCount > 0;

  const [activeFloor, setActiveFloor] = useState(1);
  const [holdBusy, setHoldBusy] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [voiceSeatHighlightIds, setVoiceSeatHighlightIds] = useState<ReadonlySet<string>>(() => new Set());
  const [selectionSummaryOpen, setSelectionSummaryOpen] = useState(false);

  /** Menor PEN del piso actual entre asientos tabulares (precio base del piso para comparar en el mapa). */
  const floorBasePricePen = useMemo(() => {
    const bookable = seats.filter(s => s.floor === activeFloor && !isStairSeatId(s.id));
    if (!bookable.length) return null;
    const vals = bookable.map(s => seatDisplayPricePen(s)).filter(Number.isFinite);
    if (!vals.length) return null;
    return Math.min(...vals);
  }, [seats, activeFloor]);

  useEffect(() => {
    userChoseFloorRef.current = false;
  }, [selectedBus?.id, bookingLeg]);

  useEffect(() => {
    const orderedFloors = floorsDetail.map(d => d.floorNumber).sort((a, b) => a - b);
    const firstFloor = orderedFloors[0] ?? 1;

    if (floorCount === 1) {
      setActiveFloor(firstFloor);
      return;
    }
    if (seats.length === 0 || userChoseFloorRef.current) return;

    let target = firstFloor;
    for (const fn of orderedFloors) {
      const hasAvail = seats.some(
        s => s.floor === fn && s.status === 'available' && !isStairSeatId(s.id)
      );
      if (hasAvail) {
        target = fn;
        break;
      }
    }
    setActiveFloor(target);
  }, [floorCount, floorsDetail, seats, selectedBus?.id, bookingLeg]);

  const handleFloorChange = useCallback((floor: number) => {
    userChoseFloorRef.current = true;
    setActiveFloor(floor);
  }, []);

  useEffect(() => {
    const onHint = (ev: Event) => {
      const d = (ev as CustomEvent<KioskVoiceSeatHintDetail>).detail;
      if (!d?.seatIds?.length) return;
      if (voiceHighlightClearRef.current != null) window.clearTimeout(voiceHighlightClearRef.current);
      setVoiceSeatHighlightIds(new Set(d.seatIds));
      handleFloorChange(d.floor);
      window.setTimeout(() => {
        const first = d.seatIds[0];
        if (!first || !mapScrollRef.current) return;
        const safe = typeof CSS !== 'undefined' && 'escape' in CSS ? CSS.escape(first) : first.replace(/"/g, '\\"');
        const el = mapScrollRef.current.querySelector(`[data-seat-id="${safe}"]`);
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 220);
      voiceHighlightClearRef.current = window.setTimeout(() => {
        setVoiceSeatHighlightIds(new Set());
        voiceHighlightClearRef.current = null;
      }, 12000);
    };
    window.addEventListener(KIOSK_VOICE_SEAT_HINT, onHint);
    return () => {
      window.removeEventListener(KIOSK_VOICE_SEAT_HINT, onHint);
      if (voiceHighlightClearRef.current != null) window.clearTimeout(voiceHighlightClearRef.current);
    };
  }, [handleFloorChange]);

  const {
    detailSeatId,
    setDetailSeatId,
    handleSeatPointerDown,
    handleSeatPointerEnd,
    handleSeatClick,
  } = useSeatInteraction({ toggleSeat });

  const detailSeat = useMemo(
    () => (detailSeatId ? seats.find(s => s.id === detailSeatId) ?? null : null),
    [detailSeatId, seats]
  );

  const getSeatClassName = useCallback(
    (seat: Seat) => getSeatButtonClassName(seat, categoryHighlight, sortedCategoryKeys),
    [categoryHighlight, sortedCategoryKeys]
  );


  const datesLine = useMemo(
    () =>
      isReturnLeg && returnDate
        ? t('trip.returnLegSummary', {
            day: returnDate.day,
            month: returnDate.month,
            year: new Date().getFullYear(),
          })
        : formatTripDatesSummaryLine(date, roundTrip, returnDate, {
            emptyLabel: t('search.emptyDate'),
            outboundLabel: t('trip.outbound'),
            returnLabel: t('trip.return'),
          }),
    [date, roundTrip, returnDate, isReturnLeg, t]
  );

  const handleConfirmSeats = () => {
    void (async () => {
      if (roundTrip && bookingLeg === 'outbound') {
        dispatch({ type: 'COMMIT_OUTBOUND_SEAT_SELECTION' });
        return;
      }

      setHoldError(null);
      setHoldBusy(true);
      try {
        await port.ensureSession();
        const st = useViajeStore.getState();
        const outSvc = st.selectedBusOutbound?.serviceId ?? st.selectedBusOutbound?.id;
        if (!outSvc) {
          throw new Error(t('seat.selection.errNoOutboundService'));
        }

        const outSeatIds =
          roundTrip && bookingLeg === 'return'
            ? st.outboundSelectedSeats.map(s => s.id)
            : st.selectedSeats.map(s => s.id);
        if (outSeatIds.length === 0) {
          throw new Error(t('seat.selection.errNoOutboundSeats'));
        }

        const outboundHold = await port.holdCreate({
          service_id: Number(outSvc),
          seat_ids: outSeatIds,
          ttl_seconds: 300,
        });

        let returnHoldResult: KioskHoldCreateResult | null = null;
        if (roundTrip && bookingLeg === 'return') {
          const retSvc = st.selectedBusReturn?.serviceId ?? st.selectedBusReturn?.id;
          const retSeatIds = st.selectedSeats.map(s => s.id);
          if (!retSvc) {
            await port.holdRelease(outboundHold.hold_id);
            throw new Error(t('seat.selection.errNoReturnService'));
          }
          if (retSeatIds.length !== st.passengers.length) {
            await port.holdRelease(outboundHold.hold_id);
            throw new Error(t('seat.selection.errReturnSeatPerPassenger'));
          }
          try {
            returnHoldResult = await port.holdCreate({
              service_id: Number(retSvc),
              seat_ids: retSeatIds,
              ttl_seconds: 300,
            });
          } catch (e) {
            await port.holdRelease(outboundHold.hold_id);
            throw e;
          }
        }

        const timeLeftSec = combinedHoldTimeLeftSeconds(outboundHold, returnHoldResult);
        dispatch({
          type: 'SET_HOLD_IDS',
          payload: {
            outbound: outboundHold.hold_id,
            return: returnHoldResult ? returnHoldResult.hold_id : null,
          },
        });
        dispatch({ type: 'SET_TIME_LEFT', payload: timeLeftSec });

        if (roundTrip && bookingLeg === 'return') {
          dispatch({ type: 'COMMIT_RETURN_SEAT_SELECTION' });
        } else {
          dispatch({ type: 'COMMIT_OUTBOUND_SEAT_SELECTION' });
        }
      } catch (e) {
        setHoldError(e instanceof Error ? e.message : t('seat.holdError'));
      } finally {
        setHoldBusy(false);
      }
    })();
  };

  const footerDisabled =
    holdBusy || (isReturnLeg && roundTrip ? !canConfirmReturn : !canConfirmOutbound);

  const canProceedSeatSelection = Boolean(
    (holdError || !footerDisabled) && !seatMapLoadFailure
  );

  const seatSelectionBlockers = useMemo(
    () => [{ id: STALE_HELP_IDS.seatMap, resolved: canProceedSeatSelection }],
    [canProceedSeatSelection]
  );

  useKioskStaleHelpRegistration({
    enabled: !seatMapLoading,
    screen: 'SEAT_SELECTION',
    canProceed: canProceedSeatSelection,
    blockers: seatSelectionBlockers,
  });

  const footerConfirmLabel = (() => {
    if (isReturnLeg && roundTrip) {
      return seatCount === 0
        ? t('seat.selection.pickReturnSeats')
        : seatCount < passengerCount
          ? t('seat.selection.needMoreSeats', { current: seatCount, total: passengerCount })
          : t('seat.selection.continuePassengers');
    }
    if (roundTrip && !isReturnLeg) {
      return seatCount === 0 ? t('seat.selection.pickOutboundSeats') : t('seat.selection.chooseReturnBus');
    }
    return undefined;
  })();

  const seatSelectionMainBottomPad = useMemo(() => {
    if (seatCount === 0) return kioskFixedFooterMainBottomPad;
    return selectionSummaryOpen ? 'pb-80 sm:pb-96' : 'pb-60 sm:pb-64';
  }, [seatCount, selectionSummaryOpen]);

  return (
    <motion.div
      key="seats"
      {...screenMotion}
      className="relative flex h-full min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden"
    >
      {seatMapLoading ? null : (
        <main
          className={`flex min-h-0 w-full max-w-none flex-1 flex-col gap-4 overflow-x-hidden overflow-y-hidden sm:gap-5 ${shellClasses.mainPadTopSides} ${seatSelectionMainBottomPad}`}
        >
          <SeatSelectionHeroBar
            origin={origin}
            destination={destination}
            datesLine={datesLine}
            returnLeg={isReturnLeg}
          />

          {holdError ? (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-2xl border-2 border-error/25 bg-error-container px-4 py-3 text-sm font-medium text-on-error-container"
            >
              {holdError}
            </div>
          ) : null}

          {seatMapLoadFailure === 'malla' ? (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-2xl border-2 border-error/25 bg-error-container px-4 py-3 text-sm font-medium text-on-error-container"
            >
              {t('seat.selection.errMallaRequired')}
            </div>
          ) : null}

          {seatMapLoadFailure === 'network' ? (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-2xl border-2 border-error/25 bg-error-container px-4 py-3 text-sm font-medium text-on-error-container"
            >
              {t('seat.selection.loadError')}
            </div>
          ) : null}

          {!seatMapLoadFailure ? (
            <section className="flex min-h-0 min-w-0 flex-1 basis-0 flex-col items-stretch">
              <div
                className={`relative mx-auto flex min-h-0 w-full max-w-[min(100%,37.26rem)] flex-1 flex-col overflow-hidden sm:max-w-[min(100%,40rem)] md:max-w-[min(100%,42rem)] ${
                  seatMapAiHl ? 'rounded-xl ring-2 ring-inset ring-primary/35' : ''
                }`}
              >
                <SeatLegendAndHint categories={legendCategories} />

                <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                  <div
                    data-kiosk-ai-key="seat-map-area"
                    data-ai-glow-target="seats"
                    className="flex min-h-0 flex-1 basis-0 flex-col overflow-hidden"
                  >
                    {seatMapReady && seatMapMalla ? (
                      <SeatMapMallaScrollArea
                        ref={mapScrollRef}
                        seatMapMalla={seatMapMalla}
                        activeFloor={activeFloor}
                        floorBasePricePen={floorBasePricePen}
                        seatsById={seatsById}
                        getSeatClassName={getSeatClassName}
                        onSeatClick={handleSeatClick}
                        onSeatPointerDown={handleSeatPointerDown}
                        onSeatPointerEnd={handleSeatPointerEnd}
                        voiceHighlightSeatIds={voiceSeatHighlightIds}
                      />
                    ) : null}
                  </div>
                </div>

                {/* Tabs de piso + categorías debajo del bus — accesibles para personas de baja estatura */}
                <SeatFloorCategoryPanel
                  activeFloor={activeFloor}
                  floorsDetail={floorsDetail}
                  categoryOptions={categoryOptions}
                  sortedCategoryKeys={sortedCategoryKeys}
                  categoryHighlight={categoryHighlight}
                  onFloorChange={handleFloorChange}
                  onToggleCategoryHighlight={toggleCategoryHighlight}
                />
              </div>
            </section>
          ) : null}
        </main>
      )}

      <SeatDetailModal
        detailSeat={detailSeat}
        selectedSeatCount={selectedSeats.length}
        onClose={() => setDetailSeatId(null)}
        onToggleSeat={toggleSeat}
      />

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col">
        <div className="pointer-events-auto">
          <SeatSelectionAccordionSummary
            visible={seatCount > 0}
            origin={origin}
            destination={destination}
            selectedSeats={selectedSeats}
            totalPrice={totalPrice}
            onRemoveSeat={toggleSeat}
            onMainPanelOpenChange={setSelectionSummaryOpen}
          />
        </div>
        <div className="pointer-events-auto">
          <SeatSelectionFooter
            embedded
            flatTop={seatCount > 0}
            seatCount={seatCount}
            totalPrice={totalPrice}
            confirmLabel={holdBusy ? t('seat.reservingHold') : footerConfirmLabel}
            disabled={footerDisabled}
            onConfirm={handleConfirmSeats}
          />
        </div>
      </div>
    </motion.div>
  );
}
