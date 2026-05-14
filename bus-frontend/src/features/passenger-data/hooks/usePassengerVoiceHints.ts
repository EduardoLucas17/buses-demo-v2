import { useCallback, useEffect, useRef } from 'react';
import type { TFunction } from 'i18next';
import type { Passenger } from '@/src/domain/booking/types';
import type { KioskDocumentConfig } from '@/src/application/kiosk/kioskDocumentStore';
import { isPassengerComplete } from '@/src/features/passenger-data/passengerValidation';
import { KIOSK_VOICE_PASSENGER_HINT } from '@/src/shared/events/kioskVoiceEvents';

/**
 * Publica pistas de voz para Rumi cuando el usuario termina de cargar un
 * pasajero y cuando termina de cargarlos a todos. Extraído de
 * `PassengerData` (H6 del audit ruflo): dos `useEffect` con refs y
 * lógica de foco vivían incrustados en el screen.
 */

export interface UsePassengerVoiceHintsParams {
  t: TFunction;
  localPassengers: Passenger[];
  completeCount: number;
  allComplete: boolean;
  documentConfig: KioskDocumentConfig;
  duplicateSeatIds: Set<string>;
}

export function usePassengerVoiceHints({
  t,
  localPassengers,
  completeCount,
  allComplete,
  documentConfig,
  duplicateSeatIds,
}: UsePassengerVoiceHintsParams): void {
  const dispatchHint = useCallback((speech: string) => {
    window.dispatchEvent(
      new CustomEvent(KIOSK_VOICE_PASSENGER_HINT, { detail: { speech } })
    );
  }, []);

  const prevCompleteCountRef = useRef<number | null>(null);
  useEffect(() => {
    if (localPassengers.length <= 1) {
      prevCompleteCountRef.current = completeCount;
      return;
    }
    if (prevCompleteCountRef.current === null) {
      prevCompleteCountRef.current = completeCount;
      return;
    }
    if (
      completeCount > prevCompleteCountRef.current &&
      completeCount < localPassengers.length
    ) {
      dispatchHint(t('voiceAssistant.passengerVoice.nextDocument'));
      queueMicrotask(() => {
        const next = localPassengers.find(
          p =>
            !isPassengerComplete(p, documentConfig) ||
            duplicateSeatIds.has(p.outboundSeatId)
        );
        if (!next) return;
        document.getElementById(`passenger-kbd-${next.outboundSeatId}-dni`)?.focus();
      });
    }
    prevCompleteCountRef.current = completeCount;
  }, [
    completeCount,
    dispatchHint,
    documentConfig,
    duplicateSeatIds,
    localPassengers,
    t,
  ]);

  const prevAllCompleteRef = useRef(false);
  useEffect(() => {
    if (allComplete && !prevAllCompleteRef.current) {
      dispatchHint(t('voiceAssistant.passengerVoice.tapContinueToPay'));
    }
    prevAllCompleteRef.current = allComplete;
  }, [allComplete, dispatchHint, t]);
}
