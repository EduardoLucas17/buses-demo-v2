import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';

/**
 * Busca razón social por RUC (11 dígitos) mientras el usuario tipea.
 * Odoo primero, MIGO como fallback. Debounced 450 ms; cancela en vuelo
 * con un `runId`.
 *
 * Extraído de `Payment.tsx` (C3 del audit ruflo). El screen ya no
 * carga el pipeline manualmente — pasa los refs que no queremos
 * remountar.
 */
export function useInvoiceRucLookup(params: {
  port: KioskBookingPort;
  wantsInvoice: boolean;
  invoiceVat: string;
  invoiceVatRef: MutableRefObject<string>;
  invoiceBusinessNameRef: MutableRefObject<string>;
  onResolveBusinessName: (name: string) => void;
}): { rucLookupBusy: boolean } {
  const {
    port,
    wantsInvoice,
    invoiceVat,
    invoiceVatRef,
    invoiceBusinessNameRef,
    onResolveBusinessName,
  } = params;
  const [rucLookupBusy, setRucLookupBusy] = useState(false);
  const rucLookupRunIdRef = useRef(0);

  useEffect(() => {
    if (!wantsInvoice) {
      rucLookupRunIdRef.current += 1;
      setRucLookupBusy(false);
      return;
    }
    const v = invoiceVat.replace(/\D/g, '');
    if (v.length !== 11) {
      rucLookupRunIdRef.current += 1;
      return;
    }

    const runId = ++rucLookupRunIdRef.current;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (runId !== rucLookupRunIdRef.current) return;
        const latest = invoiceVatRef.current.replace(/\D/g, '');
        if (latest.length !== 11) return;
        if (invoiceBusinessNameRef.current.trim() !== '') return;

        setRucLookupBusy(true);
        try {
          const res = await port.rucLookup({ ruc: latest });
          if (runId !== rucLookupRunIdRef.current) return;
          if (res.found && res.business_name && invoiceBusinessNameRef.current.trim() === '') {
            onResolveBusinessName(res.business_name);
          }
        } catch {
          /* sin bloquear el flujo */
        } finally {
          if (runId === rucLookupRunIdRef.current) {
            setRucLookupBusy(false);
          }
        }
      })();
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    invoiceVat,
    wantsInvoice,
    port,
    invoiceVatRef,
    invoiceBusinessNameRef,
    onResolveBusinessName,
  ]);

  return { rucLookupBusy };
}
