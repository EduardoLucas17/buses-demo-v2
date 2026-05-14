import { useRef, useState, useCallback, useEffect } from 'react';
import type { Seat } from '@/src/domain/booking/types';
import { SEAT_LONG_PRESS_MS } from '@/src/features/seat-selection/constants';

type Options = {
  toggleSeat: (id: string) => void;
};

/**
 * Toque corto = alternar selección; pulsación larga = abrir detalle (modal).
 */
export function useSeatInteraction({ toggleSeat }: Options) {
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [detailSeatId, setDetailSeatId] = useState<string | null>(null);

  const clearSeatLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearSeatLongPressTimer();
  }, [clearSeatLongPressTimer]);

  const handleSeatPointerDown = useCallback(
    (seatId: string) => {
      longPressTriggeredRef.current = false;
      clearSeatLongPressTimer();
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressTriggeredRef.current = true;
        setDetailSeatId(seatId);
      }, SEAT_LONG_PRESS_MS);
    },
    [clearSeatLongPressTimer]
  );

  const handleSeatPointerEnd = useCallback(() => {
    clearSeatLongPressTimer();
  }, [clearSeatLongPressTimer]);

  const handleSeatClick = useCallback(
    (seat: Seat) => {
      if (longPressTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        return;
      }
      if (seat.status === 'occupied') return;
      toggleSeat(seat.id);
    },
    [toggleSeat]
  );

  return {
    detailSeatId,
    setDetailSeatId,
    handleSeatPointerDown,
    handleSeatPointerEnd,
    handleSeatClick,
  };
}
