import { useEffect, useState } from 'react';

/**
 * Cuenta atrás post-pago: muestra el overlay de éxito durante `seconds`
 * segundos y luego dispara `onDone()`. Se reinicia a `seconds` cada vez
 * que `active` pasa a `false` (por si el usuario vuelve a la pantalla).
 *
 * Extraído de `Payment.tsx` (C3 del audit ruflo) — el screen tenía
 * este timer inline junto al resto del hervidero del checkout.
 */
export function usePaymentSuccessCountdown(params: {
  active: boolean;
  seconds: number;
  onDone: () => void;
}): number {
  const { active, seconds, onDone } = params;
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    if (!active) {
      setRemaining(seconds);
      return;
    }
    const interval = setInterval(() => {
      setRemaining(prev => {
        if (prev <= 1) {
          onDone();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [active, seconds, onDone]);

  return remaining;
}
