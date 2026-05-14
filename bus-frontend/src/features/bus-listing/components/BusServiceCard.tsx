import {
  Bus,
  ArrowRight,
  Star,
  MapPin,
  Sparkles,
  Armchair,
  Luggage,
  UtensilsCrossed,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Bus as BusType } from '@/src/types';
import { resolveAmenity } from '@/src/features/bus-listing/amenityChips';
import { seatFillPct } from '@/src/features/bus-listing/busListingUtils';
import {
  busFloorLabel,
  busPricesAreSingleTier,
  formatBusMoney,
} from '@/src/features/bus-listing/busPriceDisplay';

type Props = {
  bus: BusType;
  index: number;
  roundTrip: boolean;
  onSelect: (bus: BusType) => void;
  /** Feedback inmediato al pulsar (transición al mapa de asientos). */
  selecting?: boolean;
  /** Desactiva otras tarjetas mientras una está en curso. */
  disabled?: boolean;
  /**
   * Por defecto la tarjeta es un `<li>` para `<ul>`.
   * Pasar `false` si va dentro de otro `<li>` o de un wrapper (p. ej. ayuda kiosk).
   */
  asListItem?: boolean;
};

export function BusServiceCard({
  bus,
  index,
  roundTrip,
  onSelect,
  selecting = false,
  disabled = false,
  asListItem = true,
}: Props) {
  const fill = seatFillPct(bus.seatsAvailable ?? 0, bus.totalSeats ?? 1);
  const isFull = typeof bus.seatsAvailable === 'number' && bus.seatsAvailable <= 0;
  const lowSeats = !isFull && fill > 0 && fill < 25;
  const isHighlight = bus.rating != null && bus.rating >= 4.85;
  const floorLine = busFloorLabel(bus.layout?.floorCount);
  const platformText = bus.platform?.trim();
  const baggageText = bus.baggage?.trim();
  const showRating = bus.rating != null && bus.rating > 0;
  const showReviews = bus.reviewsCount != null && bus.reviewsCount > 0;
  const singlePrice = busPricesAreSingleTier(bus.price.standard, bus.price.premium);
  const currency = bus.currency;

  const shellBase = `w-full min-w-0 overflow-hidden rounded-lg border-2 bg-gradient-to-br from-white via-white to-surface-container-low/40 transition-[border-color,transform,opacity] touch-manipulation sm:rounded-xl ${
    selecting ? 'border-primary/45' : isHighlight ? 'border-secondary/45' : 'border-outline-variant/12'
  } ${disabled ? 'opacity-50' : ''}`;

  const cardInner = (
    <div className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md sm:h-12 sm:w-12 sm:rounded-lg ${
              isHighlight ? 'border border-secondary/25 bg-secondary/15' : 'border border-primary/15 bg-primary-fixed/85'
            }`}
          >
            <Bus className="text-primary" size={24} aria-hidden />
            {isHighlight && (
              <Sparkles
                className="absolute -right-0.5 -top-0.5 text-secondary [width:0.9rem] [height:0.9rem] sm:[width:1rem] sm:[height:1rem]"
                aria-hidden
              />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-headline text-lg font-black text-primary sm:text-xl">{bus.id}</span>
              {bus.direct && (
                <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                  Directo
                </span>
              )}
              {isFull && (
                <span className="rounded-full border-2 border-outline-variant/25 bg-surface-container-high px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                  Completo
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm font-semibold text-on-surface sm:text-base">{bus.company}</p>
            {floorLine && (
              <p className="mt-1 text-xs font-medium text-on-surface-variant">{floorLine}</p>
            )}
            {showRating && bus.rating != null && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant sm:text-sm">
                <Star className="text-secondary" size={14} fill="currentColor" />
                <span className="font-bold text-on-surface">{bus.rating.toFixed(1)}</span>
                {showReviews && (
                  <span className="text-outline">({bus.reviewsCount} opiniones)</span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 rounded-xl border border-outline-variant/18 bg-white px-3 py-2.5 text-right sm:px-4 sm:py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Salida → Llegada</p>
          <div className="mt-0.5 flex items-center justify-end gap-1 font-headline text-base font-black tabular-nums text-primary sm:text-lg">
            <span>{bus.departureTime}</span>
            <ArrowRight className="text-outline" size={14} />
            <span>{bus.arrivalTime}</span>
          </div>
          <p className="mt-0.5 text-[11px] font-medium text-on-surface-variant">{bus.duration}</p>
        </div>
      </div>

      {(platformText || baggageText) && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-outline-variant/10 pt-4">
          {platformText && (
            <div className="flex min-w-0 flex-1 items-start gap-2 rounded-xl border border-outline-variant/18 bg-white px-3 py-2.5 sm:items-center sm:gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-secondary sm:mt-0 sm:h-[18px] sm:w-[18px]" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-outline">Embarque</p>
                <p className="text-sm font-semibold leading-snug text-on-surface">{platformText}</p>
              </div>
            </div>
          )}
          {baggageText && (
            <div className="flex min-w-0 flex-1 items-start gap-2 rounded-xl border border-outline-variant/18 bg-white px-3 py-2.5 sm:items-center sm:gap-2.5">
              <Luggage className="mt-0.5 h-4 w-4 shrink-0 text-secondary sm:mt-0 sm:h-[18px] sm:w-[18px]" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-outline">Equipaje</p>
                <p className="text-sm font-medium leading-snug text-on-surface">{baggageText}</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5">
          <Armchair className="h-4 w-4 text-primary" />
          <span className="text-xs font-bold text-on-surface sm:text-sm">
            {bus.seatsAvailable ?? '—'} de {bus.totalSeats ?? '—'} asientos
          </span>
        </div>
        {bus.snackIncluded && (
          <div className="flex items-center gap-1 rounded-lg border border-secondary/35 bg-secondary-fixed/90 px-2 py-1 text-[11px] font-semibold text-on-surface sm:text-xs">
            <UtensilsCrossed className="h-3.5 w-3.5" />
            Snack incluido
          </div>
        )}
      </div>

      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
        role="progressbar"
        aria-valuenow={bus.seatsAvailable}
        aria-valuemin={0}
        aria-valuemax={bus.totalSeats}
        aria-label="Asientos libres respecto al total"
      >
        <div
          className={`h-full rounded-full transition-colors ${lowSeats ? 'bg-secondary' : isFull ? 'bg-outline-variant/40' : 'bg-primary'}`}
          style={{ width: `${fill}%` }}
        />
      </div>
      {lowSeats && (
        <p className="mt-1.5 text-[11px] font-semibold text-on-surface">Quedan pocas asientos en este servicio.</p>
      )}

      {bus.amenities.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {bus.amenities.map((raw, i) => {
            const { icon, label } = resolveAmenity(raw);
            return (
              <span
                key={`${raw}-${i}`}
                className="inline-flex items-center gap-1 rounded-full border border-outline-variant/20 bg-surface-container-lowest px-2.5 py-1 text-[11px] font-semibold text-on-surface sm:text-xs"
              >
                {icon}
                {label}
              </span>
            );
          })}
        </div>
      )}

      <div className="mt-4 border-t border-outline-variant/10 pt-4">
        <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-outline">
          Pasaje ida (por persona)
        </p>
        {!singlePrice && (
          <p className="mb-2 text-[10px] leading-snug text-on-surface-variant">
            Tarifas por categoría de asiento
            {bus.layout?.floorCount === 1
              ? ' · mismo vehículo, una sola planta'
              : bus.layout?.floorCount != null && bus.layout.floorCount >= 2
                ? ' · el vehículo tiene varias plantas'
                : ''}
            .
          </p>
        )}
        <div className="flex flex-wrap gap-2 sm:gap-3">
          {singlePrice ? (
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary-fixed/60 px-3.5 py-3">
              <span className="text-xs font-bold text-primary-container">Tarifa</span>
              <span className="font-headline text-xl font-black tabular-nums text-primary sm:text-2xl">
                {formatBusMoney(bus.price.standard, currency)}
              </span>
            </div>
          ) : (
            <>
              <div className="flex min-w-[9rem] flex-1 items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary-fixed/60 px-3.5 py-3 sm:min-w-0">
                <span className="text-xs font-bold text-primary-container">Estándar</span>
                <span className="font-headline text-xl font-black tabular-nums text-primary sm:text-2xl">
                  {formatBusMoney(bus.price.standard, currency)}
                </span>
              </div>
              <div className="flex min-w-[9rem] flex-1 items-center justify-between gap-2 rounded-md border border-secondary/35 bg-secondary-fixed/40 px-3.5 py-3 sm:min-w-0">
                <span className="text-xs font-bold text-on-surface">Premium</span>
                <span className="font-headline text-xl font-black tabular-nums text-primary sm:text-2xl">
                  {formatBusMoney(bus.price.premium, currency)}
                </span>
              </div>
            </>
          )}
        </div>
        {roundTrip && (
          <p className="mt-2 text-[11px] leading-snug text-on-surface-variant">
            Ida y vuelta: el precio de regreso se confirma al elegir fechas de vuelta disponibles.
          </p>
        )}
      </div>

      {isFull ? (
        <div className="mt-4 rounded-xl border border-outline-variant/25 bg-surface-container-high/95 px-4 py-4 text-center">
          <p className="font-headline text-sm font-bold text-on-surface">Servicio completo</p>
          <p className="mt-0.5 text-xs text-on-surface-variant">No hay asientos libres en este horario.</p>
        </div>
      ) : (
        <div
          className="pointer-events-none mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-primary/35 bg-primary py-4 font-headline text-base font-extrabold text-on-primary transition-[border-color,filter] group-hover:border-primary sm:py-[1.125rem] sm:text-lg sm:group-hover:brightness-110"
          aria-hidden
        >
          Elegir asientos
          <ArrowRight size={20} className="transition-transform group-hover:translate-x-0.5" />
        </div>
      )}
    </div>
  );

  const enterMotion = {
    initial: { opacity: 0, y: 14 } as const,
    animate: { opacity: 1, y: 0 },
    transition: { delay: index * 0.05 },
  };

  const body =
    isFull ? (
      <div
        className={`${shellBase} cursor-not-allowed opacity-[0.92]`}
        aria-disabled="true"
        aria-label={`Servicio ${bus.id}, completo, sin asientos libres`}
      >
        {cardInner}
      </div>
    ) : (
      <button
        type="button"
        onClick={() => onSelect(bus)}
        disabled={disabled || selecting}
        aria-busy={selecting}
        className={`${shellBase} group text-left text-inherit motion-safe:active:scale-[0.99] hover:border-primary/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none`}
        aria-label={`Elegir servicio ${bus.id}, ${bus.company}, salida ${bus.departureTime}`}
      >
        {cardInner}
      </button>
    );

  if (asListItem) {
    return (
      <motion.li {...enterMotion} className="list-none min-w-0">
        {body}
      </motion.li>
    );
  }

  return (
    <motion.div {...enterMotion} className="w-full min-w-0">
      {body}
    </motion.div>
  );
}
