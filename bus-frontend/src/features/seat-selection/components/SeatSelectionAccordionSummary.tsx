import { useEffect, useId, useState } from 'react';
import { ChevronUp, X, Armchair } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Seat } from '@/src/domain/booking/types';
import { seatDisplayPricePen } from '@/src/domain/booking/seatPricing';

type Props = {
  visible: boolean;
  origin: string;
  destination: string;
  selectedSeats: Seat[];
  totalPrice: number;
  onRemoveSeat: (id: string) => void;
  onMainPanelOpenChange?: (open: boolean) => void;
};

export function SeatSelectionAccordionSummary({
  visible,
  selectedSeats,
  totalPrice,
  onRemoveSeat,
  onMainPanelOpenChange,
}: Props) {
  const panelId = useId();
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    onMainPanelOpenChange?.(panelOpen);
  }, [panelOpen, onMainPanelOpenChange]);

  useEffect(() => {
    if (selectedSeats.length === 0) setPanelOpen(false);
  }, [selectedSeats.length]);

  const countLabel = selectedSeats.length === 1 ? '1 asiento' : `${selectedSeats.length} asientos`;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ type: 'spring', stiffness: 340, damping: 32 }}
          className="mx-auto w-full max-w-[min(100%,42rem)] border-t border-primary/15 bg-white/95 px-4 shadow-[0_-6px_18px_-6px_rgba(26,24,21,0.12)] backdrop-blur-md sm:px-5"
        >
          <button
            type="button"
            id={`${panelId}-toggle`}
            aria-expanded={panelOpen}
            aria-controls={`${panelId}-panel`}
            onClick={() => setPanelOpen(o => !o)}
            className="flex w-full items-center gap-3 py-2.5 text-left active:opacity-80 sm:py-3"
          >
            {/* Ícono + badge contador */}
            <div className="relative shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-[0_2px_6px_rgba(26,24,21,0.25)] sm:h-10 sm:w-10">
                <Armchair size={16} className="text-on-primary" strokeWidth={2} />
              </div>
              <motion.span
                key={selectedSeats.length}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                className="absolute -right-1.5 -top-1.5 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-secondary px-1 font-headline text-[10px] font-black text-primary shadow-[0_1px_4px_rgba(254,184,0,0.4)]"
              >
                {selectedSeats.length}
              </motion.span>
            </div>

            {/* Texto principal + chips */}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-headline text-sm font-extrabold text-primary sm:text-base">
                {countLabel} · tap para detalles
              </span>
              <div className="flex min-w-0 flex-wrap gap-1 overflow-hidden">
                <AnimatePresence mode="popLayout">
                  {selectedSeats.map(s => (
                    <motion.span
                      key={s.id}
                      layout
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.6, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="inline-flex items-center gap-0.5 rounded-md border border-primary/20 bg-primary-fixed/50 px-1.5 py-0.5 font-headline text-[10px] font-black tabular-nums text-primary"
                    >
                      {s.id}
                      <span className="text-[8px] font-bold opacity-60">P{s.floor}</span>
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            </div>

            {/* Chevron */}
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/15 bg-primary-fixed/50 transition-transform duration-200 sm:h-8 sm:w-8"
              style={{ transform: panelOpen ? 'rotate(0deg)' : 'rotate(180deg)' }}
            >
              <ChevronUp size={15} strokeWidth={2.5} className="text-primary" aria-hidden />
            </div>
          </button>

          {/* ── Panel expandible ── */}
          <AnimatePresence initial={false}>
            {panelOpen && (
              <motion.div
                key="detail"
                id={`${panelId}-panel`}
                role="region"
                aria-labelledby={`${panelId}-toggle`}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="max-h-[min(36vh,18rem)] overflow-y-auto overscroll-y-contain pb-3 pt-1 no-scrollbar scroll-y-touch">
                  {/* Lista de asientos */}
                  <ul className="flex flex-col gap-1.5">
                    {selectedSeats.map((seat, index) => {
                      const price = seatDisplayPricePen(seat);
                      return (
                        <motion.li
                          key={seat.id}
                          layout
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 6, scale: 0.95 }}
                          transition={{ delay: index * 0.035, duration: 0.16 }}
                          className="flex items-center gap-3 rounded-xl border border-primary/10 bg-white px-3 py-2 shadow-[0_1px_4px_rgba(26,24,21,0.05)]"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary-fixed/60 font-headline text-sm font-black text-primary">
                            {seat.id}
                          </div>
                          <span className="min-w-0 flex-1 text-xs font-bold uppercase tracking-widest text-primary/60">
                            Piso {seat.floor}
                          </span>
                          <span className="shrink-0 font-headline text-sm font-black tabular-nums text-on-surface">
                            S/ {price.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveSeat(seat.id)}
                            aria-label={`Quitar asiento ${seat.id}`}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-outline-variant/30 text-outline transition-colors hover:border-error/35 hover:bg-error-container/40 hover:text-error"
                          >
                            <X size={13} strokeWidth={2.5} aria-hidden />
                          </button>
                        </motion.li>
                      );
                    })}
                  </ul>

                  <div className="mt-2.5 flex items-center justify-between rounded-lg border border-secondary/25 bg-secondary-fixed/40 px-3 py-2">
                    <span className="text-xs font-semibold text-outline">
                      {selectedSeats.length}/5 asientos · máx. por reserva
                    </span>
                    <motion.span
                      key={totalPrice}
                      initial={{ opacity: 0, y: -3 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="font-headline text-base font-black tabular-nums text-primary"
                    >
                      S/ {totalPrice.toFixed(2)}
                    </motion.span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}