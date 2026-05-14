import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useViaje } from '@/src/application/viaje/useViaje';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import type { TicketInfo, TicketLookupView } from '@/src/features/ticket-lookup/types';
import type { KioskTicketLookupRow } from '@/src/domain/booking/kioskDtos';
import { TicketSearchPanel } from '@/src/features/ticket-lookup/components/TicketSearchPanel';
import { TicketResultPanel } from '@/src/features/ticket-lookup/components/TicketResultPanel';
import { TicketNotFoundPanel } from '@/src/features/ticket-lookup/components/TicketNotFoundPanel';
import { TicketNewQueryDialog, TicketPrintDialog } from '@/src/features/ticket-lookup/components/TicketLookupDialogs';
import VirtualKeyboard from '@/src/components/ui/VirtualKeyboard';
import { useKioskDocumentStore } from '@/src/application/kiosk/kioskDocumentStore';
import {
  normalizeScanToDocument,
  shouldTreatDniInputAsBarcodePayload,
} from '@/src/features/passenger-data/passengerValidation';
import { useHidDocumentScanCapture } from '@/src/features/passenger-data/useHidDocumentScanCapture';
import { STALE_HELP_IDS } from '@/src/application/kiosk/kioskStaleHelpIds';
import { useKioskStaleHelpRegistration } from '@/src/features/kiosk-stale-help/useKioskStaleHelpRegistration';
import { KioskStaleHelpBand } from '@/src/features/kiosk-stale-help/KioskStaleHelpBand';

function toTicketInfo(row: KioskTicketLookupRow): TicketInfo {
  return {
    dni: row.dni,
    passengerName: row.passengerName,
    origin: row.origin,
    destination: row.destination,
    departureTime: row.departureTime,
    arrivalTime: row.arrivalTime,
    departureDate: row.departureDate,
    seatNumber: row.seatNumber,
    seatType: row.seatType,
    busCompany: row.busCompany,
    busPlate: row.busPlate,
    gate: row.gate,
    duration: row.duration,
    status: row.status === 'confirmed' ? 'confirmed' : 'pending',
  };
}

export default function TicketLookup() {
  const { t } = useTranslation();
  const port = useKioskBooking();
  const { setScreen } = useViaje();
  const documentConfig = useKioskDocumentStore(s => s.documentConfig);
  const loadDocumentConfig = useKioskDocumentStore(s => s.load);

  useEffect(() => {
    void loadDocumentConfig();
  }, [loadDocumentConfig]);

  const [documentNumber, setDocumentNumber] = useState('');
  const [lookupDocumentType, setLookupDocumentType] = useState('DNI');
  const [ticket, setTicket] = useState<TicketInfo | null>(null);
  const [view, setView] = useState<TicketLookupView>('search');
  const [searching, setSearching] = useState(false);
  const [printSuccess, setPrintSuccess] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const actionErrTimerRef = useRef<number | null>(null);
  const ticketLookupInFlightRef = useRef(false);
  /** Solo volver a inicio cuando el 0 viene de la cuenta atrás real (no de un countdown=0 residual al activar impresión). */
  const hadTickDownSincePrintSuccessRef = useRef(false);
  const [showNewQueryModal, setShowNewQueryModal] = useState(false);
  const [countdown, setCountdown] = useState(5);

  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const closeKeyboard = useCallback(() => {
    setKeyboardOpen(false);
  }, []);

  const openKeyboard = useCallback(() => {
    if (view !== 'search' || searching) return;
    setKeyboardOpen(true);
  }, [view, searching]);

  const ticketDocDigits = useMemo(
    () => documentNumber.replace(/\D/g, '').length,
    [documentNumber]
  );
  const canProceedTicketLookupSearch = ticketDocDigits >= 7;

  const ticketLookupStaleBlockers = useMemo(
    () => [{ id: STALE_HELP_IDS.ticketDoc, resolved: canProceedTicketLookupSearch }],
    [canProceedTicketLookupSearch]
  );

  useKioskStaleHelpRegistration({
    enabled: view === 'search' && !searching && !printSuccess,
    screen: 'TICKET_LOOKUP',
    canProceed: canProceedTicketLookupSearch,
    blockers: ticketLookupStaleBlockers,
  });

  const handleKeyboardInput = useCallback((value: string) => {
    setDocumentNumber(value.replace(/\D/g, '').slice(0, 8));
  }, []);

  const handleKeyboardBackspace = useCallback(() => {
    setDocumentNumber(d => d.slice(0, -1));
  }, []);

  /** Cuenta atrás tras impresión. Nunca actualizar el store global (setScreen) dentro del updater de setCountdown. */
  useEffect(() => {
    if (!printSuccess) {
      hadTickDownSincePrintSuccessRef.current = false;
      setCountdown(5);
      return;
    }
    hadTickDownSincePrintSuccessRef.current = false;
    setCountdown(5);
    const interval = window.setInterval(() => {
      setCountdown(c => {
        if (c > 0) {
          hadTickDownSincePrintSuccessRef.current = true;
        }
        return Math.max(0, c - 1);
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [printSuccess]);

  useEffect(() => {
    if (!printSuccess || countdown !== 0) return;
    if (!hadTickDownSincePrintSuccessRef.current) return;
    const id = window.setTimeout(() => {
      setPrintSuccess(false);
      setScreen('WELCOME');
      setCountdown(5);
    }, 0);
    return () => window.clearTimeout(id);
  }, [printSuccess, countdown, setScreen]);

  useEffect(() => {
    if (view !== 'search') closeKeyboard();
  }, [view, closeKeyboard]);

  useEffect(
    () => () => {
      if (actionErrTimerRef.current != null) window.clearTimeout(actionErrTimerRef.current);
    },
    []
  );

  const keyboardPreview = useMemo(() => documentNumber, [documentNumber]);

  const runTicketLookup = useCallback(
    (documentOverride?: string) => {
      if (view !== 'search') return;
      const doc = (documentOverride ?? documentNumber).replace(/\D/g, '').slice(0, 8);
      if (doc.length < 7) return;
      if (ticketLookupInFlightRef.current) return;

      ticketLookupInFlightRef.current = true;
      closeKeyboard();
      setSearching(true);
      setLookupDocumentType('DNI');
      void (async () => {
        try {
          const row = await port.ticketLookup({
            document_type: 'DNI',
            document_number: doc,
          });
          if (row) {
            setTicket(toTicketInfo(row));
            setView('result');
          } else {
            setView('notfound');
          }
        } catch {
          setView('notfound');
        } finally {
          ticketLookupInFlightRef.current = false;
          setSearching(false);
        }
      })();
    },
    [view, documentNumber, closeKeyboard, port]
  );

  const hidLookupEnabled = view === 'search' && !searching;

  const commitTicketDniFromScan = useCallback(
    (raw: string) => {
      const clean = normalizeScanToDocument('DNI', raw, documentConfig).replace(/\D/g, '').slice(0, 8);
      setDocumentNumber(clean);
      if (clean.length >= 7) {
        runTicketLookup(clean);
      }
    },
    [documentConfig, runTicketLookup]
  );

  const { hidInputRef } = useHidDocumentScanCapture({
    enabled: hidLookupEnabled,
    documentType: 'DNI',
    onFlushRaw: commitTicketDniFromScan,
    bufferResetKey: view,
    skipPrimaryButtonSubstrings: ['Continuar', 'Buscar ticket', 'Continue', 'Search ticket'],
    focusDeps: [view, searching],
  });

  const showActionError = useCallback((msg: string) => {
    if (actionErrTimerRef.current != null) window.clearTimeout(actionErrTimerRef.current);
    setActionError(msg);
    actionErrTimerRef.current = window.setTimeout(() => {
      setActionError(null);
      actionErrTimerRef.current = null;
    }, 6000);
  }, []);

  const handlePrint = () => {
    if (!ticket) return;
    const docNum = ticket.dni.replace(/\D/g, '').slice(0, 8);
    if (docNum.length < 8) {
      showActionError(t('ticketLookup.errorInvalidDoc'));
      return;
    }
    setPrintLoading(true);
    void (async () => {
      try {
        const res = await port.ticketPrint({
          document_type: lookupDocumentType,
          document_number: docNum,
        });
        if (res.ok) {
          setPrintSuccess(true);
        } else if (res.error === 'no_ticket') {
          showActionError(t('ticketLookup.errorNoTicket'));
        } else {
          showActionError(t('ticketLookup.errorPrintRegister'));
        }
      } catch {
        showActionError(t('ticketLookup.errorOffline'));
      } finally {
        setPrintLoading(false);
      }
    })();
  };

  const handleReset = () => {
    setShowNewQueryModal(false);
    setTicket(null);
    setDocumentNumber('');
    setView('search');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="relative flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden bg-surface"
    >
      {hidLookupEnabled ? (
        <>
          <label htmlFor="hid-ticket-lookup-scan" className="sr-only">
            {t('ticketLookup.hidScanLabel')}
          </label>
          <input
            id="hid-ticket-lookup-scan"
            ref={hidInputRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            tabIndex={0}
            aria-hidden
            className="sr-only"
            value={documentNumber}
            onChange={e => {
              const v = e.target.value;
              const isPayload = shouldTreatDniInputAsBarcodePayload(v);
              let normalized: string;
              if (isPayload) {
                normalized = normalizeScanToDocument('DNI', v, documentConfig).replace(/\D/g, '').slice(0, 8);
              } else {
                normalized = v.replace(/\D/g, '').slice(0, 8);
              }
              setDocumentNumber(normalized);
              if (isPayload && normalized.length >= 7) {
                runTicketLookup(normalized);
              }
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const v = (e.target as HTMLInputElement).value;
                const normalized = normalizeScanToDocument('DNI', v, documentConfig).replace(/\D/g, '').slice(0, 8);
                setDocumentNumber(normalized);
                runTicketLookup(normalized);
              }
            }}
          />
        </>
      ) : null}
      <div className="scroll-y-touch mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col justify-center overflow-y-auto overscroll-y-contain px-4 py-[1.8rem] sm:px-8 sm:py-[2.25rem]">
        <AnimatePresence mode="wait">
          {view === 'search' && (
            <KioskStaleHelpBand id={STALE_HELP_IDS.ticketDoc}>
              <TicketSearchPanel
                documentNumber={documentNumber}
                onDocumentChange={setDocumentNumber}
                onSearch={() => runTicketLookup()}
                searching={searching}
                kioskKeyboard
                onOpenKeyboard={openKeyboard}
              />
            </KioskStaleHelpBand>
          )}
          {view === 'result' && ticket && (
            <TicketResultPanel
              ticket={ticket}
              onNewQueryClick={() => setShowNewQueryModal(true)}
              onPrint={handlePrint}
              printLoading={printLoading}
            />
          )}
          {view === 'notfound' && <TicketNotFoundPanel onRetry={handleReset} />}
        </AnimatePresence>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="pointer-events-none fixed left-1/2 z-voice-modal max-w-[min(92vw,24rem)] -translate-x-1/2 px-3 sm:max-w-md"
          style={{ bottom: 'max(6.25rem, calc(env(safe-area-inset-bottom, 0px) + 5rem))' }}
        >
          <div className="pointer-events-auto flex items-start gap-3 rounded-2xl border-2 border-error/35 bg-error-container px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-error" aria-hidden />
            <p className="min-w-0 font-headline text-sm font-bold leading-snug text-on-error-container sm:text-base">{actionError}</p>
          </div>
        </div>
      ) : null}

      {view === 'search' && keyboardOpen && (
        <div className="flex shrink-0 justify-center border-t border-outline-variant/25 bg-surface-container-lowest px-3 py-1 sm:px-6">
          <div className="w-full min-w-0 max-w-[min(100%,90vw)] sm:max-w-[min(56rem,90vw)]">
            <VirtualKeyboard
              isOpen={keyboardOpen}
              onClose={closeKeyboard}
              onInput={handleKeyboardInput}
              onBackspace={handleKeyboardBackspace}
              onSubmit={closeKeyboard}
              title={t('ticketLookup.keyboardTitle')}
              inputValue={keyboardPreview}
              maxLength={8}
              type="numeric"
            />
          </div>
        </div>
      )}

      <TicketNewQueryDialog
        open={showNewQueryModal}
        onCancel={() => setShowNewQueryModal(false)}
        onConfirm={handleReset}
      />

      <TicketPrintDialog
        open={printSuccess}
        countdown={countdown}
        onClose={() => setPrintSuccess(false)}
        documentNumber={
          ticket?.dni
            ? t('ticketLookup.docPrefix', { n: ticket.dni.replace(/\D/g, '') })
            : undefined
        }
        passengerName={ticket?.passengerName}
      />
    </motion.div>
  );
}
