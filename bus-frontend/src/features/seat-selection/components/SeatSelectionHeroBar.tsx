import { Bus, Calendar, CornerUpLeft } from 'lucide-react';

type Props = {
  origin: string;
  destination: string;
  datesLine: string;
  /** Si true, muestra ruta de vuelta (destino → origen) y chip "Vuelta". */
  returnLeg?: boolean;
};

/**
 * Barra compacta con info del viaje — reemplaza al antiguo SeatTripSummaryCard
 * + SeatMapSubheader. Objetivo: ceder el protagonismo visual al chasis del bus.
 */
export function SeatSelectionHeroBar({ origin, destination, datesLine, returnLeg }: Props) {
  const from = returnLeg ? destination : origin;
  const to = returnLeg ? origin : destination;

  return (
    <section
      className="flex w-full shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full bg-white px-4 py-2.5 shadow-[0_4px_16px_rgba(26,24,21,0.06)] ring-1 ring-primary/10 sm:gap-x-4 sm:px-5 sm:py-3"
      aria-label={returnLeg ? 'Resumen del viaje de vuelta' : 'Resumen del viaje de ida'}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary sm:h-9 sm:w-9">
        <Bus size={18} aria-hidden />
      </span>

      <p className="min-w-0 flex-1 truncate font-headline text-base font-extrabold leading-tight text-primary sm:text-lg">
        {from} <span className="text-primary/60">→</span> {to}
      </p>

      <span className="hidden h-5 w-px bg-outline-variant/35 sm:inline-block" aria-hidden />

      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-on-surface-variant sm:text-sm">
        <Calendar size={13} className="text-secondary" aria-hidden />
        {datesLine}
      </span>

      {returnLeg ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-0.5 font-headline text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-primary">
          <CornerUpLeft size={11} aria-hidden />
          Vuelta
        </span>
      ) : null}
    </section>
  );
}
