import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { Passenger } from '@/src/domain/booking/types';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { isValidPaymentEmail } from '@/src/domain/booking/paymentContactValidation';
import type { ViajeAction } from '@/src/domain/booking/types';

/**
 * Coordina el correo del pagador en la pantalla de pago:
 *
 *  1) **Hidratación** desde `passengers[0]` al entrar (email + factura).
 *     Se hace una sola vez para no pisar ediciones del usuario.
 *  2) **Autofill** si el perfil del pagador tiene email pero el usuario
 *     vació el campo local (caso de volver atrás y re-entrar).
 *  3) **Persistencia** del email válido (debounced 500 ms) al perfil
 *     del pasajero pagador vía `UPDATE_PASSENGER`.
 *
 * Extraído de `Payment.tsx` (C3 del audit ruflo) — tres useEffect
 * enlazados y un ref de "hydrated" vivían en el screen.
 */
export function usePaymentContactEmail(params: {
  passengers: Passenger[];
  dispatch: (action: ViajeAction) => void;
  /** Callbacks para que el caller refleje el payload del perfil en sus propios states. */
  onHydrateWantsInvoice?: (v: boolean) => void;
  onHydrateInvoiceVat?: (v: string) => void;
  onHydrateInvoiceBusinessName?: (v: string) => void;
}): [string, Dispatch<SetStateAction<string>>] {
  const {
    passengers,
    dispatch,
    onHydrateWantsInvoice,
    onHydrateInvoiceVat,
    onHydrateInvoiceBusinessName,
  } = params;

  const initialEmail = (passengers[0]?.email ?? '').trim();
  const [contactEmail, setContactEmail] = useState(initialEmail);
  const paymentContactHydrated = useRef(false);

  useEffect(() => {
    const p0 = passengers[0];
    if (!p0) return;
    if (!paymentContactHydrated.current) {
      if (p0.email?.trim()) setContactEmail(p0.email.trim());
      if (p0.wantsInvoice) onHydrateWantsInvoice?.(true);
      if (p0.invoiceVat) onHydrateInvoiceVat?.(p0.invoiceVat);
      if (p0.invoiceBusinessName) onHydrateInvoiceBusinessName?.(p0.invoiceBusinessName);
      paymentContactHydrated.current = true;
      return;
    }
    const fromProfile = p0.email?.trim() ?? '';
    if (fromProfile && contactEmail.trim() === '') {
      setContactEmail(fromProfile);
    }
  }, [
    passengers,
    contactEmail,
    onHydrateWantsInvoice,
    onHydrateInvoiceVat,
    onHydrateInvoiceBusinessName,
  ]);

  /** Email válido → guardar en el perfil (para próxima compra). */
  useEffect(() => {
    const email = contactEmail.trim();
    if (!isValidPaymentEmail(email)) return;
    const p0 = passengers[0];
    if (!p0) return;
    if ((p0.email ?? '').trim() === email) return;
    let cancelled = false;
    const tid = window.setTimeout(() => {
      if (cancelled) return;
      const latest = contactEmail.trim();
      if (!isValidPaymentEmail(latest)) return;
      const z = useViajeStore.getState().passengers[0];
      if (!z || z.outboundSeatId !== p0.outboundSeatId) return;
      if ((z.email ?? '').trim() === latest) return;
      dispatch({
        type: 'UPDATE_PASSENGER',
        payload: { ...z, email: latest },
      });
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
  }, [contactEmail, passengers, dispatch]);

  return [contactEmail, setContactEmail];
}
