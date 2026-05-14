import { useState } from 'react';
import { AlertTriangle, Bus, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { dispatchViaje, useViajeStore } from '@/src/application/viaje/viajeStore';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';

/**
 * Bloquea el flujo cuando la reserva temporal (hold) llega a 0 s en pasajeros o pago.
 * Ofrece recuperación en un paso manteniendo origen, destino y fechas.
 */
export function ReservationExpiredModal() {
  const { t } = useTranslation();
  const screen = useViajeStore(s => s.screen);
  const timeLeft = useViajeStore(s => s.timeLeft);
  const paymentSuccess = useViajeStore(s => s.paymentSuccess);
  const open =
    timeLeft === 0 && (screen === 'PASSENGER_DATA' || screen === 'PAYMENT') && !paymentSuccess;

  const [busy, setBusy] = useState<'BUS_LISTING' | 'SEAT_SELECTION' | null>(null);

  if (!open) return null;

  const recover = (nextScreen: 'BUS_LISTING' | 'SEAT_SELECTION') => {
    if (busy) return;
    setBusy(nextScreen);
    void (async () => {
      try {
        const port = kioskPortAsync();
        const st = useViajeStore.getState();
        if (st.outboundHoldId != null) await port.holdRelease(st.outboundHoldId);
        if (st.returnHoldId != null) await port.holdRelease(st.returnHoldId);
      } catch {
        /* best-effort */
      }
      dispatchViaje({ type: 'RECOVER_FROM_EXPIRED_HOLD', payload: { nextScreen } });
      setBusy(null);
    })();
  };

  return (
    <div
      className="fixed inset-0 z-modal-backdrop flex items-end justify-center bg-black/55 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="kiosk-expired-title"
      aria-describedby="kiosk-expired-desc"
    >
      <div className="w-full max-w-lg rounded-lg border-2 border-secondary/45 bg-white px-5 py-6 sm:rounded-xl sm:px-8 sm:py-8">
        <div className="flex gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary-fixed text-secondary">
            <AlertTriangle size={28} aria-hidden />
          </div>
          <div className="min-w-0">
            <h2
              id="kiosk-expired-title"
              className="font-headline text-xl font-black text-primary sm:text-2xl"
            >
              {t('kiosk.reservationExpiredTitle')}
            </h2>
            <p
              id="kiosk-expired-desc"
              className="mt-2 max-w-prose text-pretty text-sm leading-relaxed text-on-surface-variant sm:text-base"
            >
              {t('kiosk.reservationExpiredBody')}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:gap-4">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => recover('BUS_LISTING')}
            className="flex min-h-[3.25rem] flex-1 items-center justify-center gap-2 rounded-full border-2 border-primary/30 bg-primary px-5 font-headline text-base font-extrabold text-on-primary transition-opacity disabled:opacity-60 sm:min-h-14 sm:text-lg"
          >
            <Bus size={22} aria-hidden />
            {busy === 'BUS_LISTING' ? t('kiosk.recoverLoading') : t('kiosk.expiredGoToServices')}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => recover('SEAT_SELECTION')}
            className="flex min-h-[3.25rem] flex-1 items-center justify-center gap-2 rounded-full border-2 border-outline-variant/25 bg-surface-container-low px-5 font-headline text-base font-bold text-primary transition-opacity disabled:opacity-60 sm:min-h-14 sm:text-lg"
          >
            <MapPin size={22} aria-hidden />
            {busy === 'SEAT_SELECTION' ? t('kiosk.recoverLoading') : t('kiosk.expiredGoToSeats')}
          </button>
        </div>
      </div>
    </div>
  );
}
