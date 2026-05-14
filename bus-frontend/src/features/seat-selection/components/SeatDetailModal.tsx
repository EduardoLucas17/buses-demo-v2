import { X, Sparkles, Armchair } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Seat } from '@/src/domain/booking/types';
import { formatPen, seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import { getSeatCategoryMeta, isPremiumStyledCategory } from '@/src/features/seat-selection/seatCategories';
import { BusSeatSvg, type SeatSvgVariant } from './BusSeatSvg';

const MAX_SEATS = 5;

type Props = {
  detailSeat: Seat | null;
  selectedSeatCount: number;
  onClose: () => void;
  onToggleSeat: (id: string) => void;
};

function heroVariantFor(seat: Seat): SeatSvgVariant {
  if (seat.status === 'occupied') return 'occupied';
  if (seat.status === 'selected') return 'selected';
  if (isPremiumStyledCategory(seat.type)) return 'premium';
  return 'standard';
}

function statusCopy(seat: Seat): string | null {
  if (seat.status === 'occupied') return 'Asiento ocupado';
  if (seat.status === 'selected') return 'En tu selección';
  return null;
}

export function SeatDetailModal({ detailSeat, selectedSeatCount, onClose, onToggleSeat }: Props) {
  return (
    <AnimatePresence>
      {detailSeat && (
        <motion.div
          key={detailSeat.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-modal-backdrop flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="max-h-[min(92dvh,42rem)] w-full max-w-[min(520px,calc(100vw-0px))] overflow-y-auto overscroll-y-contain rounded-t-[2rem] border-2 border-primary/15 bg-white sm:max-h-[min(88vh,40rem)] sm:rounded-xl"
            onClick={e => e.stopPropagation()}
          >
            {/* Hero de marca — muestra el asiento en grande con gradiente verde Moquegua */}
            <div className="relative aspect-[5/3] w-full shrink-0 overflow-hidden bg-gradient-to-br from-primary-fixed via-white to-surface-container-low">
              {/* Patrón decorativo sutil: franja amarilla + puntos */}
              <div className="absolute inset-x-0 top-0 h-1.5 bg-secondary" aria-hidden />
              <div
                className="absolute inset-0 opacity-[0.06]"
                aria-hidden
                style={{
                  backgroundImage: 'radial-gradient(#1A1815 1px, transparent 1.5px)',
                  backgroundSize: '18px 18px',
                }}
              />

              {/* Asiento en grande */}
              <div className="relative flex h-full w-full items-center justify-center p-6">
                <div className="h-[84%] w-auto" style={{ aspectRatio: '7 / 8' }}>
                  <BusSeatSvg
                    variant={heroVariantFor(detailSeat)}
                    label={String(detailSeat.id)}
                    showSparkle={isPremiumStyledCategory(detailSeat.type) && detailSeat.status !== 'occupied'}
                    personOnly={detailSeat.status === 'occupied'}
                  />
                </div>
              </div>

              {/* Botón cerrar */}
              <button
                type="button"
                onClick={onClose}
                className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/25 bg-white text-outline shadow-sm transition-colors hover:bg-surface-container-low sm:right-4 sm:top-4 sm:h-12 sm:w-12"
                aria-label="Cerrar"
              >
                <X size={22} />
              </button>

              {/* Chips inferiores: categoría + estado */}
              <div className="absolute bottom-3 left-3 right-14 flex flex-wrap items-end gap-2 sm:bottom-4 sm:left-4">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-headline text-xs font-bold ring-1 ring-on-surface/10 sm:text-sm ${
                    isPremiumStyledCategory(detailSeat.type)
                      ? 'bg-secondary text-on-secondary'
                      : 'bg-white text-primary'
                  }`}
                >
                  {isPremiumStyledCategory(detailSeat.type) ? <Sparkles size={13} /> : <Armchair size={13} />}
                  {getSeatCategoryMeta(detailSeat.type).badge}
                </span>
                {statusCopy(detailSeat) && (
                  <span
                    className={`rounded-full px-3 py-1 font-headline text-xs font-bold sm:text-sm ${
                      detailSeat.status === 'occupied'
                        ? 'bg-black/70 text-white backdrop-blur-sm'
                        : 'bg-amber-50 text-amber-900 ring-1 ring-amber-500/40'
                    }`}
                  >
                    {statusCopy(detailSeat)}
                  </span>
                )}
              </div>
            </div>

            {/* Cuerpo del modal */}
            <div className="px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-outline">Asiento</p>
                  <h2 className="font-headline text-3xl font-black text-primary sm:text-4xl">
                    {detailSeat.id}
                    <span className="ml-2 text-lg font-bold text-on-surface-variant sm:text-xl">
                      · P{detailSeat.floor}
                    </span>
                  </h2>
                </div>
                <p className="font-headline text-3xl font-black tabular-nums text-primary sm:text-4xl">
                  S/ {formatPen(seatDisplayPricePen(detailSeat))}
                </p>
              </div>

              <h3 className="mt-4 font-headline text-lg font-bold text-on-surface sm:text-xl">
                {getSeatCategoryMeta(detailSeat.type).title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-on-surface-variant sm:text-base">
                {getSeatCategoryMeta(detailSeat.type).description}
              </p>

              {detailSeat.status === 'occupied' ? (
                <p className="mt-4 rounded-xl border border-outline-variant/20 bg-surface-container-low px-4 py-3 text-sm text-on-surface-variant">
                  Este asiento no está disponible. Elige otro en el mapa.
                </p>
              ) : null}

              {detailSeat.status !== 'occupied' &&
              selectedSeatCount >= MAX_SEATS &&
              detailSeat.status !== 'selected' ? (
                <p className="mt-4 rounded-xl border border-secondary/35 bg-secondary-fixed px-4 py-3 text-sm font-medium text-on-surface">
                  Ya tienes {MAX_SEATS} asientos (máximo por reserva). Quita uno en tu selección para añadir este.
                </p>
              ) : null}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {detailSeat.status === 'occupied' ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex h-14 w-full items-center justify-center rounded-full bg-primary font-headline text-base font-extrabold text-on-primary transition-colors hover:brightness-110 sm:h-[3.25rem]"
                  >
                    Entendido
                  </button>
                ) : detailSeat.status === 'selected' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleSeat(detailSeat.id);
                        onClose();
                      }}
                      className="flex h-14 w-full items-center justify-center rounded-full border-2 border-outline-variant/30 bg-white font-headline text-base font-extrabold text-primary transition-colors hover:bg-surface-container-low sm:flex-1"
                    >
                      Quitar de la selección
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex h-14 w-full items-center justify-center rounded-full bg-secondary font-headline text-base font-extrabold text-on-secondary transition-colors hover:brightness-110 sm:flex-1"
                    >
                      Cerrar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={selectedSeatCount >= MAX_SEATS}
                      onClick={() => {
                        onToggleSeat(detailSeat.id);
                        onClose();
                      }}
                      className={`flex h-14 w-full items-center justify-center rounded-full font-headline text-base font-extrabold transition-all sm:flex-1 ${
                        selectedSeatCount >= MAX_SEATS
                          ? 'cursor-not-allowed border border-outline-variant/20 bg-surface-container-highest text-outline'
                          : 'bg-primary text-on-primary hover:brightness-110'
                      }`}
                    >
                      Seleccionar asiento
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex h-14 w-full items-center justify-center rounded-full border-2 border-outline-variant/25 bg-white font-headline text-base font-extrabold text-primary transition-colors hover:bg-surface-container-low sm:flex-1"
                    >
                      Cancelar
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
