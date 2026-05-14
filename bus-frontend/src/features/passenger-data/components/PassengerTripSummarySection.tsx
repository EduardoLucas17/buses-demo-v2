import { Bus, ArrowRight, MapPin, Calendar } from 'lucide-react';

type Props = {
  origin: string;
  destination: string;
  tripDatesLine: string;
  seatCount: number;
  totalFormatted: string;
  /** Resaltado suave cuando el asistente de voz guía esta zona. */
  aiVoiceHighlight?: boolean;
};

export function PassengerTripSummarySection({
  origin,
  destination,
  tripDatesLine,
  seatCount,
  totalFormatted,
  aiVoiceHighlight = false,
}: Props) {
  return (
    <section
      data-kiosk-ai-key="passenger-trip-summary"
      className={`w-full rounded-2xl border p-5 sm:rounded-lg sm:p-6 ${
        aiVoiceHighlight
          ? 'border-primary/40 bg-primary-fixed/70 ring-2 ring-primary/35'
          : 'border-outline-variant/12 bg-white'
      }`}
    >
      <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.2em] text-outline">Tu viaje</p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 font-headline text-xl font-extrabold text-primary sm:text-2xl md:text-3xl">
            <Bus className="shrink-0 text-secondary" size={22} />
            <span className="min-w-0">{origin}</span>
            <ArrowRight className="shrink-0 text-outline" size={18} />
            <span className="min-w-0">{destination}</span>
          </div>
        </div>
        <div className="shrink-0 rounded-xl border border-outline-variant/10 bg-surface-container-low px-4 py-3 sm:text-right">
          <p className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-outline sm:justify-end">
            <Calendar size={12} className="text-secondary" />
            Fechas
          </p>
          <p className="font-headline text-sm font-bold text-on-surface sm:text-base">{tripDatesLine}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-outline-variant/10 pt-4 text-xs text-on-surface-variant sm:text-sm">
        <MapPin size={14} className="shrink-0 text-secondary" />
        <span>
          <span className="font-bold text-on-surface">{seatCount}</span> asiento
          {seatCount !== 1 ? 's' : ''} · Monto estimado{' '}
          <span className="font-headline font-black text-primary">S/ {totalFormatted}</span>
        </span>
      </div>
    </section>
  );
}
