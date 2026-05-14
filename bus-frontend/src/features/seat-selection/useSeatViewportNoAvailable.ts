import { useCallback, useEffect, useState, type RefObject } from 'react';
import type { Seat } from '@/src/domain/booking/types';
import type { SeatMapRowStructured } from '@/src/domain/booking/seatMapLayout';
import { isStairSeatId } from '@/src/domain/booking/seatMapIdentity';

/**
 * True si en la zona visible del scroll no hay ningún asiento disponible (solo ocupados)
 * y aún hay contenido por debajo — para mostrar la pista sin esperar los 5s.
 */
export function useSeatViewportNoAvailable(
  scrollRef: RefObject<HTMLDivElement | null>,
  rows: SeatMapRowStructured[],
  approxRowPx = 100
): boolean {
  const [noAvailableInView, setNoAvailableInView] = useState(false);

  const run = useCallback(() => {
    const el = scrollRef.current;
    if (!el || rows.length === 0) {
      setNoAvailableInView(false);
      return;
    }
    const { scrollTop, clientHeight, scrollHeight } = el;
    if (scrollHeight <= clientHeight + 24) {
      setNoAvailableInView(false);
      return;
    }

    const first = Math.max(0, Math.floor(scrollTop / approxRowPx));
    const lastIdx = Math.min(
      rows.length - 1,
      Math.max(first, Math.ceil((scrollTop + clientHeight) / approxRowPx) - 1)
    );

    const inView: Seat[] = [];
    for (let i = first; i <= lastIdx; i++) {
      const r = rows[i];
      inView.push(...r.leftSeats, ...r.rightSeats);
    }

    if (inView.length === 0) {
      setNoAvailableInView(false);
      return;
    }

    const selectable = inView.filter(s => !isStairSeatId(s.id));
    if (selectable.length === 0) {
      setNoAvailableInView(false);
      return;
    }
    const anyAvailable = selectable.some(s => s.status === 'available');
    setNoAvailableInView(!anyAvailable);
  }, [scrollRef, rows, approxRowPx]);

  useEffect(() => {
    run();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => run());
    ro.observe(el);
    el.addEventListener('scroll', run, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', run);
    };
  }, [run, scrollRef]);

  return noAvailableInView;
}
