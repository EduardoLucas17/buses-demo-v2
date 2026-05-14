import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { User, ChevronRight, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useViajeCommands } from '@/src/application/viaje/useViaje';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { useShallow } from 'zustand/react/shallow';
import { formatTime } from '@/src/domain/booking/formatTime';
import { ReservationCountdownCard } from '@/src/features/payment/components/PaymentCheckoutBlocks';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { useKioskDocumentStore } from '@/src/application/kiosk/kioskDocumentStore';
import type { Passenger } from '@/src/types';
import { formatTripDatesSummaryLine } from '@/src/domain/booking/tripSummaryText';
import { shellClasses } from '@/src/shared/layout/shellClasses';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { getSlideScreenMotionProps } from '@/src/shared/a11y/screenTransition';
import VirtualKeyboard from '@/src/components/ui/VirtualKeyboard';
import {
  documentDuplicateSeatIds,
  documentKeyboardMaxLength,
  documentKeyboardMode,
  isPassengerComplete,
  shouldTreatDniInputAsBarcodePayload,
  validateDocumentNumber,
} from '@/src/features/passenger-data/passengerValidation';
import {
  totalRoundTripSeatsEstimate,
  totalSeatSelectionEstimate,
} from '@/src/features/passenger-data/passengerPricing';
import { useHidDocumentScanCapture } from '@/src/features/passenger-data/useHidDocumentScanCapture';
import { PassengerTripSummarySection } from '@/src/features/passenger-data/components/PassengerTripSummarySection';
import { PassengerPassengerCard } from '@/src/features/passenger-data/components/PassengerPassengerCard';
import { AiFieldTarget } from '@/src/components/ui/m3';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';
import { useSyncVirtualKeyboardPresence } from '@/src/application/kiosk/useSyncVirtualKeyboardPresence';
import { usePassengerVoiceHints } from '@/src/features/passenger-data/hooks/usePassengerVoiceHints';
import { usePassengerDniInput } from '@/src/features/passenger-data/hooks/usePassengerDniInput';
import {
  kioskFooterBarClasses,
  kioskFooterPrimaryButtonClasses,
} from '@/src/shared/ui/kioskFooterClasses';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { KioskStaleHelpBand } from '@/src/features/kiosk-stale-help/KioskStaleHelpBand';

type KeyboardTarget = { passengerKey: string; field: 'dni' | 'nombre' | 'apellido' };

function ensurePassengerDoc(p: Passenger): Passenger {
  return { ...p, documentType: p.documentType ?? 'DNI' };
}

export default function PassengerData() {
  const port = useKioskBooking();
  const { dispatch, setScreen } = useViajeCommands();
  const {
    passengers,
    origin,
    destination,
    date,
    roundTrip,
    returnDate,
    outboundSelectedSeats,
    returnSelectedSeats,
    selectedBusOutbound,
    selectedBusReturn,
  } = useViajeStore(
    useShallow(s => ({
      passengers: s.passengers,
      origin: s.origin,
      destination: s.destination,
      date: s.date,
      roundTrip: s.roundTrip,
      returnDate: s.returnDate,
      outboundSelectedSeats: s.outboundSelectedSeats,
      returnSelectedSeats: s.returnSelectedSeats,
      selectedBusOutbound: s.selectedBusOutbound,
      selectedBusReturn: s.selectedBusReturn,
    }))
  );
  const timeLeft = useViajeStore(s => s.timeLeft);
  const { t } = useTranslation();
  const reducedMotion = usePrefersReducedMotion();
  const screenMotion = getSlideScreenMotionProps(reducedMotion);
  const tripSummaryAiHl = useKioskAiHighlight('passenger-trip-summary');
  const passengerFormGridAiHl = useKioskAiHighlight('passenger-form-grid');

  const documentConfig = useKioskDocumentStore(s => s.documentConfig);
  const loadError = useKioskDocumentStore(s => s.loadError);
  const loadDocumentConfig = useKioskDocumentStore(s => s.load);

  useEffect(() => {
    void loadDocumentConfig();
  }, [loadDocumentConfig]);

  const [localPassengers, setLocalPassengers] = useState<Passenger[]>(() => {
    const base =
      passengers.length > 0
        ? passengers
        : outboundSelectedSeats.map(s => ({
            outboundSeatId: s.id,
            returnSeatId: null,
            documentType: 'DNI' as const,
            dni: '',
            nombre: '',
            apellido: '',
          }));
    return base.map(ensurePassengerDoc);
  });

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useSyncVirtualKeyboardPresence(keyboardOpen);
  const [keyboardTarget, setKeyboardTarget] = useState<KeyboardTarget | null>(null);
  const [continueError, setContinueError] = useState<string | null>(null);

  const localPassengersRef = useRef(localPassengers);
  localPassengersRef.current = localPassengers;

  /** Evita repetir la misma consulta DNI|asiento; se invalida al fallar la petición. */
  const dniLookupFetched = useRef<Set<string>>(new Set());
  const [dniLookupLoadingBySeat, setDniLookupLoadingBySeat] = useState<Record<string, boolean>>({});

  const duplicateSeatIds = useMemo(
    () => documentDuplicateSeatIds(localPassengers, documentConfig),
    [localPassengers, documentConfig]
  );

  /**
   * Destino del lector HID: teclado abierto en DNI; si no, primero quien tiene documento duplicado o incompleto
   * (así con 2 pasajeros el segundo escaneo va al otro lado cuando el primero ya tiene 8 dígitos válidos).
   */
  const hidPassengerKey = useMemo(() => {
    if (keyboardOpen && keyboardTarget) {
      if (keyboardTarget.field === 'nombre' || keyboardTarget.field === 'apellido') return null;
      if (keyboardTarget.field === 'dni') return keyboardTarget.passengerKey;
    }
    for (const p of localPassengers) {
      if (duplicateSeatIds.has(p.outboundSeatId)) return p.outboundSeatId;
    }
    for (const p of localPassengers) {
      const dt = p.documentType ?? 'DNI';
      if (!validateDocumentNumber(dt, p.dni, documentConfig)) return p.outboundSeatId;
    }
    return localPassengers[0]?.outboundSeatId ?? null;
  }, [keyboardOpen, keyboardTarget, localPassengers, documentConfig, duplicateSeatIds]);

  const hidPassenger = useMemo(
    () => (hidPassengerKey ? localPassengers.find(p => p.outboundSeatId === hidPassengerKey) : null),
    [hidPassengerKey, localPassengers]
  );
  const hidDocType = hidPassenger?.documentType ?? 'DNI';
  const hidCaptureEnabled = hidPassengerKey != null;

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const payerSeatId = localPassengers[0]?.outboundSeatId;
      for (const p of localPassengers) {
        const docType = p.documentType ?? 'DNI';
        if (docType !== 'DNI' || p.dni.length !== 8) continue;
        const sig = `${p.outboundSeatId}|${p.dni}`;
        if (dniLookupFetched.current.has(sig)) continue;
        dniLookupFetched.current.add(sig);
        setDniLookupLoadingBySeat(prev => ({ ...prev, [p.outboundSeatId]: true }));
        void (async () => {
          try {
            const res = await port.passengerLookup({
              document_type: 'DNI',
              document_number: p.dni,
            });
            if (cancelled) return;
            if (!res.found) {
              dniLookupFetched.current.delete(sig);
              return;
            }
            const isPayer = payerSeatId != null && p.outboundSeatId === payerSeatId;
            const emailFromOdoo = res.email?.trim() ?? '';
            setLocalPassengers(prev =>
              prev.map(x => {
                if (x.outboundSeatId !== p.outboundSeatId || x.dni !== p.dni) return x;
                return {
                  ...x,
                  nombre: res.nombre || x.nombre,
                  apellido: res.apellido || x.apellido,
                  ...(isPayer && emailFromOdoo ? { email: emailFromOdoo } : {}),
                };
              })
            );
          } catch {
            dniLookupFetched.current.delete(sig);
          } finally {
            if (!cancelled) {
              setDniLookupLoadingBySeat(prev => ({ ...prev, [p.outboundSeatId]: false }));
            }
          }
        })();
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [localPassengers, port]);

  const activePassengerForKb = useMemo(
    () =>
      keyboardTarget
        ? localPassengers.find(p => p.outboundSeatId === keyboardTarget.passengerKey)
        : null,
    [keyboardTarget, localPassengers]
  );

  const keyboardValue = useMemo(() => {
    if (!keyboardTarget || !activePassengerForKb) return '';
    if (keyboardTarget.field === 'dni') return activePassengerForKb.dni;
    if (keyboardTarget.field === 'nombre') return activePassengerForKb.nombre;
    return activePassengerForKb.apellido;
  }, [keyboardTarget, activePassengerForKb]);

  const openKeyboard = (passengerKey: string, field: KeyboardTarget['field']) => {
    setKeyboardTarget({ passengerKey, field });
    setKeyboardOpen(true);
  };

  const closeKeyboard = () => {
    setKeyboardOpen(false);
    setKeyboardTarget(null);
  };

  const handleKeyboardAdvance = () => {
    if (!keyboardTarget) {
      closeKeyboard();
      return;
    }
    const list = localPassengersRef.current;
    const { passengerKey, field } = keyboardTarget;
    const idx = list.findIndex(p => p.outboundSeatId === passengerKey);
    const p = idx >= 0 ? list[idx] : null;
    if (!p) {
      closeKeyboard();
      return;
    }

    if (field === 'dni') {
      const docType = p.documentType ?? 'DNI';
      if (!validateDocumentNumber(docType, p.dni, documentConfig)) {
        closeKeyboard();
        return;
      }
      /** Si la consulta por DNI ya trajo datos (u otro flujo los completó), no abrir teclados de más. */
      const nombreOk = Boolean(p.nombre?.trim());
      const apellidoOk = Boolean(p.apellido?.trim());
      if (!nombreOk) {
        setKeyboardTarget({ passengerKey, field: 'nombre' });
        return;
      }
      if (!apellidoOk) {
        setKeyboardTarget({ passengerKey, field: 'apellido' });
        return;
      }
      if (idx < list.length - 1) {
        setKeyboardTarget({ passengerKey: list[idx + 1].outboundSeatId, field: 'dni' });
        return;
      }
      closeKeyboard();
      return;
    }

    if (field === 'nombre') {
      setKeyboardTarget({ passengerKey, field: 'apellido' });
      return;
    }

    if (field === 'apellido') {
      if (idx < list.length - 1) {
        setKeyboardTarget({ passengerKey: list[idx + 1].outboundSeatId, field: 'dni' });
        return;
      }
      closeKeyboard();
    }
  };

  useEffect(() => {
    if (!keyboardOpen || !keyboardTarget) return;
    const id = `passenger-kbd-${keyboardTarget.passengerKey}-${keyboardTarget.field}`;
    const scroll = () => document.getElementById(id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const raf = requestAnimationFrame(scroll);
    const t = window.setTimeout(scroll, 320);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [keyboardOpen, keyboardTarget]);

  const {
    duplicateMessage,
    handleDniChange,
    commitDniFromScan,
    handleDocumentTypeChange,
    showDuplicateToast,
  } = usePassengerDniInput({ t, setLocalPassengers, documentConfig });

  const flushHidScanToPassenger = useCallback(
    (raw: string) => {
      if (!hidPassengerKey) return;
      commitDniFromScan(hidPassengerKey, raw);
    },
    [hidPassengerKey, commitDniFromScan]
  );

  const { hidInputRef } = useHidDocumentScanCapture({
    enabled: Boolean(hidCaptureEnabled && hidPassengerKey),
    documentType: hidDocType,
    onFlushRaw: flushHidScanToPassenger,
    bufferResetKey: hidPassengerKey ?? '',
    skipPrimaryButtonSubstrings: ['Continuar'],
    focusDeps: [hidCaptureEnabled, hidPassengerKey],
  });

  const handleKeyboardInput = (value: string) => {
    if (!keyboardTarget) return;
    const { passengerKey, field } = keyboardTarget;
    if (field === 'dni') {
      handleDniChange(passengerKey, value);
    } else {
      const trimmed = value.slice(0, 80);
      handleNameChange(passengerKey, field, trimmed);
    }
  };

  const handleKeyboardBackspace = () => {
    if (!keyboardTarget || !activePassengerForKb) return;
    const { passengerKey, field } = keyboardTarget;
    if (field === 'dni') {
      handleDniChange(passengerKey, activePassengerForKb.dni.slice(0, -1));
    } else {
      const cur = activePassengerForKb[field];
      handleNameChange(passengerKey, field, cur.slice(0, -1));
    }
  };

  const handleNameChange = (passengerKey: string, field: 'nombre' | 'apellido', value: string) => {
    setLocalPassengers(prev =>
      prev.map(p => (p.outboundSeatId === passengerKey ? { ...p, [field]: value } : p))
    );
  };

  const passengerEffectivelyComplete = useCallback(
    (p: Passenger) =>
      isPassengerComplete(p, documentConfig) && !duplicateSeatIds.has(p.outboundSeatId),
    [documentConfig, duplicateSeatIds]
  );

  const allComplete = useMemo(
    () => localPassengers.every(p => passengerEffectivelyComplete(p)),
    [localPassengers, passengerEffectivelyComplete]
  );

  const canProceedPassenger = allComplete && timeLeft > 0;

  const passengerStaleBlockers = useMemo(
    () => [{ id: STALE_HELP_IDS.passengerForm, resolved: allComplete }],
    [allComplete]
  );

  useKioskStaleHelpRegistration({
    enabled: timeLeft > 0,
    screen: 'PASSENGER_DATA',
    canProceed: canProceedPassenger,
    blockers: passengerStaleBlockers,
  });

  const completeCount = useMemo(
    () => localPassengers.filter(p => passengerEffectivelyComplete(p)).length,
    [localPassengers, passengerEffectivelyComplete]
  );

  usePassengerVoiceHints({
    t,
    localPassengers,
    completeCount,
    allComplete,
    documentConfig,
    duplicateSeatIds,
  });

  const handleContinue = () => {
    setContinueError(null);
    const st = useViajeStore.getState();
    if (st.outboundHoldId == null) {
      setContinueError(t('passenger.errorNoHold'));
      return;
    }
    if (st.timeLeft <= 0) {
      setContinueError(t('passenger.errorExpired'));
      return;
    }
    if (roundTrip && st.returnHoldId == null) {
      setContinueError(t('passenger.errorNoReturnHold'));
      return;
    }
    dispatch({ type: 'SET_PASSENGERS', payload: localPassengers });
    setScreen('PAYMENT');
  };

  const getOutboundSeat = (outboundSeatId: string) =>
    outboundSelectedSeats.find(s => s.id === outboundSeatId);

  const getReturnSeat = (returnSeatId: string | null) =>
    returnSeatId ? returnSelectedSeats.find(s => s.id === returnSeatId) : undefined;

  const totalPrice = roundTrip
    ? totalRoundTripSeatsEstimate(outboundSelectedSeats, returnSelectedSeats)
    : totalSeatSelectionEstimate(outboundSelectedSeats);
  const tripDatesLine = useMemo(
    () =>
      formatTripDatesSummaryLine(date, roundTrip, returnDate, {
        outboundLabel: t('trip.outbound'),
        returnLabel: t('trip.return'),
      }),
    [date, roundTrip, returnDate, t]
  );

  const docLabelForKeyboard =
    activePassengerForKb &&
    documentConfig.document_types.find(t => t.code === (activePassengerForKb.documentType ?? 'DNI'))?.label;

  const kbDocType = activePassengerForKb?.documentType ?? 'DNI';

  return (
    <motion.div
      key="passenger-data"
      {...screenMotion}
      className="relative flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden"
    >
      {hidCaptureEnabled && hidPassengerKey ? (
        <>
          <label htmlFor="hid-passenger-doc-scan" className="sr-only">
            Entrada del lector de documento (código de barras o QR)
          </label>
          <input
            id="hid-passenger-doc-scan"
            ref={hidInputRef}
            type="text"
            inputMode={hidDocType.toLowerCase() === 'dni' ? 'numeric' : 'text'}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            tabIndex={0}
            aria-hidden
            className="sr-only"
            value={hidPassenger?.dni ?? ''}
            onChange={e => {
              const v = e.target.value;
              if (!hidPassengerKey) return;
              if (hidDocType.toLowerCase() === 'dni' && shouldTreatDniInputAsBarcodePayload(v)) {
                commitDniFromScan(hidPassengerKey, v);
                return;
              }
              handleDniChange(hidPassengerKey, v);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitDniFromScan(hidPassengerKey, (e.target as HTMLInputElement).value);
              }
            }}
          />
        </>
      ) : null}
      <main
        className={`scroll-y-touch flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-y-contain pb-10 sm:gap-6 sm:pb-12 ${shellClasses.mainPad}`}
      >
        <header className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-outline">{t('passenger.checkin')}</p>
          <h1 className="font-headline text-2xl font-extrabold text-primary sm:text-3xl md:text-4xl">
            {t('passenger.title')}
          </h1>
          <ReservationCountdownCard
            formatTime={formatTime}
            timeLeft={timeLeft}
            urgentHint={t('passenger.timerUrgent')}
          />
          {loadError ? (
            <p className="text-xs font-medium text-on-surface sm:text-sm" role="status" aria-live="polite">
              {t('passenger.catalogWarn')}
            </p>
          ) : null}
          {continueError ? (
            <p className="text-sm font-medium text-on-error-container" role="alert" aria-live="assertive">
              {continueError}
            </p>
          ) : null}
          <p className="flex max-w-prose flex-wrap items-start gap-2 text-pretty text-sm text-on-surface-variant sm:text-base">
            <User className="mt-0.5 shrink-0 text-secondary" size={18} />
            <span>
              {localPassengers.length === 1
                ? t('passenger.singleHint')
                : t('passenger.multiHint', { count: localPassengers.length })}
            </span>
          </p>
          {localPassengers.length > 1 && (
            <div className="mt-1 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3 text-xs text-on-surface-variant sm:text-sm">
                <span className="font-bold uppercase tracking-wider text-outline">{t('passenger.progress')}</span>
                <span className="font-headline font-bold tabular-nums text-primary">
                  {completeCount} / {localPassengers.length}
                </span>
              </div>
            
            </div>
          )}
        </header>

        <PassengerTripSummarySection
          origin={origin}
          destination={destination}
          tripDatesLine={tripDatesLine}
          seatCount={localPassengers.length}
          totalFormatted={totalPrice.toFixed(2)}
          aiVoiceHighlight={tripSummaryAiHl}
        />

        <KioskStaleHelpBand
          id={STALE_HELP_IDS.passengerForm}
          className={`grid gap-4 ${localPassengers.length === 1 ? 'max-w-2xl' : 'grid-cols-1 lg:grid-cols-2'} lg:gap-5 ${
            passengerFormGridAiHl
              ? 'rounded-lg border border-primary/30 bg-primary-fixed/40 p-3 ring-2 ring-primary/30 sm:p-4'
              : ''
          }`}
        >
          <AiFieldTarget fieldKey="passengers" className="contents">
            <div data-kiosk-ai-key="passenger-form-grid" className="contents">
            {localPassengers.map((passenger, index) => (
              <PassengerPassengerCard
                key={passenger.outboundSeatId}
                passenger={passenger}
                index={index}
                seatOutbound={getOutboundSeat(passenger.outboundSeatId)}
                seatReturn={getReturnSeat(passenger.returnSeatId)}
                roundTrip={roundTrip}
                documentConfig={documentConfig}
                onOpenKeyboard={openKeyboard}
                onDniChange={handleDniChange}
                onNameChange={handleNameChange}
                onDocumentTypeChange={handleDocumentTypeChange}
                dniLookupLoading={dniLookupLoadingBySeat[passenger.outboundSeatId] ?? false}
                documentDuplicate={duplicateSeatIds.has(passenger.outboundSeatId)}
              />
            ))}
            </div>
          </AiFieldTarget>
        </KioskStaleHelpBand>
      </main>

      {keyboardOpen && (
        <div className="flex shrink-0 justify-center border-t border-outline-variant/25 bg-surface-container-lowest px-3 py-1 sm:px-6">
          <div className="w-full min-w-0 max-w-[min(100%,90vw)] sm:max-w-[min(56rem,90vw)]">
            <VirtualKeyboard
              isOpen={keyboardOpen}
              onClose={closeKeyboard}
              onInput={handleKeyboardInput}
              onBackspace={handleKeyboardBackspace}
              onSubmit={handleKeyboardAdvance}
              title={
                keyboardTarget?.field === 'dni'
                  ? t('passenger.keyboardEnterDoc', {
                      label: docLabelForKeyboard ?? t('passenger.documentFallback'),
                    })
                  : keyboardTarget?.field === 'nombre'
                    ? t('passenger.keyboardFirstNames')
                    : keyboardTarget?.field === 'apellido'
                      ? t('passenger.keyboardLastNames')
                      : t('passenger.keyboardTitle')
              }
              inputValue={keyboardValue}
              maxLength={
                keyboardTarget?.field === 'dni'
                  ? documentKeyboardMaxLength(kbDocType, documentConfig)
                  : 80
              }
              type={
                keyboardTarget?.field === 'dni'
                  ? documentKeyboardMode(kbDocType, documentConfig)
                  : 'alpha'
              }
            />
          </div>
        </div>
      )}

      {duplicateMessage ? (
        <div
          role="alert"
          aria-live="assertive"
          className="pointer-events-none fixed left-1/2 z-voice-modal max-w-[min(92vw,24rem)] -translate-x-1/2 px-3 sm:max-w-md"
          style={{ bottom: 'max(6.25rem, calc(env(safe-area-inset-bottom, 0px) + 5rem))' }}
        >
          <div className="pointer-events-auto flex items-start gap-3 rounded-2xl border-2 border-secondary bg-secondary-fixed px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-secondary" aria-hidden />
            <p className="min-w-0 font-headline text-sm font-bold leading-snug text-on-surface sm:text-base">
              {duplicateMessage}
            </p>
          </div>
        </div>
      ) : null}

      <div className={`${kioskFooterBarClasses} sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 ${
              allComplete ? 'bg-primary' : 'bg-surface-dim'
            }`}
          >
            <User size={22} className={allComplete ? 'text-white' : 'text-outline'} />
          </div>
          <div className="min-w-0">
            <p className="font-headline text-sm font-bold text-primary sm:text-base">
              {t('passenger.progressCount', { complete: completeCount, total: localPassengers.length })}
            </p>
            {!allComplete && (
              <p className="truncate text-xs text-on-surface-variant sm:text-sm">
                {duplicateSeatIds.size > 0
                  ? t('passenger.footerDuplicate')
                  : t('passenger.footerIncomplete')}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!allComplete || timeLeft <= 0}
          onClick={handleContinue}
          className={`${kioskFooterPrimaryButtonClasses(allComplete && timeLeft > 0)} sm:min-w-[16rem]`}
        >
          {timeLeft <= 0 ? t('passenger.expired') : t('passenger.continue')}
          <ChevronRight size={22} />
        </button>
      </div>
    </motion.div>
  );
}
