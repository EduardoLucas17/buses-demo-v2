import { Calendar } from 'lucide-react';

type Props = {
  origin: string;
  destination: string;
  datesLine: string;
  /** Si true, muestra ruta de vuelta (destino → origen) y etiqueta “Vuelta”. */
  returnLeg?: boolean;
};

export function SeatTripSummaryCard({ origin, destination, datesLine, returnLeg }: Props) {
  const from = returnLeg ? destination : origin;
  const to = returnLeg ? origin : destination;

  return (
    <section className="w-full max-w-none shrink-0 rounded-lg border-2 border-outline-variant/12 bg-white p-4 sm:rounded-xl sm:p-5">
      <p className="mb-1.5 font-sans text-[10px] font-bold uppercase tracking-[0.22em] text-outline sm:text-[11px]">
        {returnLeg ? 'Asientos · vuelta' : 'Tu viaje'}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-headline text-xl font-extrabold leading-tight text-primary sm:text-2xl md:text-[1.75rem]">
            {from} → {to}
          </h1>
        </div>
        <div className="rounded-md border border-outline-variant/12 bg-surface-container-low px-3.5 py-2.5 sm:shrink-0 sm:text-right">
          <p className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-outline sm:justify-end">
            <Calendar size={12} className="text-secondary" />
            Fechas
          </p>
          <p className="font-headline text-sm font-bold text-on-surface sm:text-base">{datesLine}</p>
        </div>
      </div>
    </section>
  );
}
