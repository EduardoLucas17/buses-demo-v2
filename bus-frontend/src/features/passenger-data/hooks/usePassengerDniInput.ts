import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { TFunction } from 'i18next';
import type { Passenger } from '@/src/domain/booking/types';
import type { KioskDocumentConfig } from '@/src/application/kiosk/kioskDocumentStore';
import {
  normalizeDocumentInput,
  normalizeScanToDocument,
  validateDocumentNumber,
  wouldDuplicateDocument,
} from '@/src/features/passenger-data/passengerValidation';

/**
 * Estado y handlers del input de documento en `PassengerData`:
 * normaliza la entrada tipeada, la del lector HID (PDF417 / OCR del
 * reverso), detecta duplicados contra los otros pasajeros del mismo
 * viaje y muestra un toast breve ("ya cargaste ese DNI").
 *
 * Extraído del screen como parte de la continuación de H6 del audit
 * ruflo — el screen alojaba ~80 LoC de handlers enlazados con un toast
 * timer suelto. Ahora la lógica de input vive junta y el screen solo
 * usa los handlers.
 */

export interface UsePassengerDniInputParams {
  t: TFunction;
  setLocalPassengers: Dispatch<SetStateAction<Passenger[]>>;
  documentConfig: KioskDocumentConfig;
}

export interface UsePassengerDniInputResult {
  duplicateMessage: string | null;
  handleDniChange: (passengerKey: string, dni: string) => void;
  /** Pegado / lector con payload largo (PDF417). */
  commitDniFromScan: (passengerKey: string, raw: string) => void;
  handleDocumentTypeChange: (passengerKey: string, code: string) => void;
  /** Para disparar el toast desde fuera (p. ej. cuando el screen detecta duplicado por su cuenta). */
  showDuplicateToast: (text?: string) => void;
}

export function usePassengerDniInput(
  params: UsePassengerDniInputParams
): UsePassengerDniInputResult {
  const { t, setLocalPassengers, documentConfig } = params;

  const [duplicateMessage, setDuplicateMessage] = useState<string | null>(null);
  const dupToastTimerRef = useRef<number | null>(null);

  const showDuplicateToast = useCallback(
    (text?: string) => {
      if (dupToastTimerRef.current != null) window.clearTimeout(dupToastTimerRef.current);
      setDuplicateMessage(text ?? t('passenger.duplicateDocToast'));
      dupToastTimerRef.current = window.setTimeout(() => {
        setDuplicateMessage(null);
        dupToastTimerRef.current = null;
      }, 5500);
    },
    [t]
  );

  /** Timer del toast: cleanup al desmontar el screen. */
  useEffect(
    () => () => {
      if (dupToastTimerRef.current != null) window.clearTimeout(dupToastTimerRef.current);
    },
    []
  );

  const handleDniChange = useCallback(
    (passengerKey: string, dni: string) => {
      setLocalPassengers(prev => {
        const target = prev.find(p => p.outboundSeatId === passengerKey);
        if (!target) return prev;
        const docType = target.documentType ?? 'DNI';
        const clean = normalizeDocumentInput(docType, dni, documentConfig);
        if (
          validateDocumentNumber(docType, clean, documentConfig) &&
          wouldDuplicateDocument(passengerKey, clean, prev, documentConfig)
        ) {
          queueMicrotask(() => showDuplicateToast());
          return prev.map(p =>
            p.outboundSeatId !== passengerKey ? p : { ...p, dni: '' }
          );
        }
        return prev.map(p =>
          p.outboundSeatId !== passengerKey ? p : { ...p, dni: clean }
        );
      });
    },
    [documentConfig, setLocalPassengers, showDuplicateToast]
  );

  const commitDniFromScan = useCallback(
    (passengerKey: string, raw: string) => {
      setLocalPassengers(prev => {
        const target = prev.find(p => p.outboundSeatId === passengerKey);
        if (!target) return prev;
        const docType = target.documentType ?? 'DNI';
        const clean = normalizeScanToDocument(docType, raw, documentConfig);
        if (
          validateDocumentNumber(docType, clean, documentConfig) &&
          wouldDuplicateDocument(passengerKey, clean, prev, documentConfig)
        ) {
          queueMicrotask(() => showDuplicateToast());
          return prev.map(p =>
            p.outboundSeatId !== passengerKey ? p : { ...p, dni: '' }
          );
        }
        return prev.map(p =>
          p.outboundSeatId !== passengerKey ? p : { ...p, dni: clean }
        );
      });
    },
    [documentConfig, setLocalPassengers, showDuplicateToast]
  );

  const handleDocumentTypeChange = useCallback(
    (passengerKey: string, code: string) => {
      setLocalPassengers(prev =>
        prev.map(p =>
          p.outboundSeatId !== passengerKey
            ? p
            : { ...p, documentType: code, dni: '' }
        )
      );
    },
    [setLocalPassengers]
  );

  return {
    duplicateMessage,
    handleDniChange,
    commitDniFromScan,
    handleDocumentTypeChange,
    showDuplicateToast,
  };
}
