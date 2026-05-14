import {
  Clock,
  Smartphone,
  CreditCard,
  Bus,
  ArrowRight,
  Calendar,
  MapPin,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import type { DateInfo, Passenger, Seat } from '@/src/domain/booking/types';
import { formatPen, seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import { formatTripDatesSummaryLine } from '@/src/domain/booking/tripSummaryText';
import { useTranslation } from 'react-i18next';
import { isPremiumStyledCategory, labelForSeatCategory } from '@/src/features/seat-selection/seatCategories';
import { PAYMENT_TIMER_INITIAL_SECONDS } from '@/src/application/viaje/viajeReducer';

function passengerDisplayName(p: { nombre: string; apellido: string }): string {
  const s = `${p.nombre?.trim() ?? ''} ${p.apellido?.trim() ?? ''}`.trim();
  return s || '—';
}

function translatedSeatCategory(type: string, t: TFunction): string {
  const k = type.toLowerCase();
  if (k === 'standard') return t('ticketLookup.seatType.standard');
  if (k === 'premium' || k === 'vip') return t('ticketLookup.seatType.premium');
  if (k === 'economy' || k === 'economico') return t('ticketLookup.seatType.economy');
  return labelForSeatCategory(type);
}

type RouteSummaryProps = {
  origin: string;
  destination: string;
  date: DateInfo | null;
  roundTrip: boolean;
  returnDate: DateInfo | null;
  passengers: Passenger[];
  outboundSelectedSeats: Seat[];
  returnSelectedSeats: Seat[];
};

type StickyReviewProps = {
  origin: string;
  destination: string;
  date: DateInfo | null;
  roundTrip: boolean;
  returnDate: DateInfo | null;
  outboundSeatLabels: string[];
  returnSeatLabels: string[];
  totalPen: number;
  /** null = aún no abrió Yape ni tarjeta */
  selectedPaymentMethod: null | 'yape' | 'card';
};

/** Resumen compacto visible al hacer scroll: ruta, fechas, asientos, total y método. */
export function PaymentStickyReviewBar({
  origin,
  destination,
  date,
  roundTrip,
  returnDate,
  outboundSeatLabels,
  returnSeatLabels,
  totalPen,
  selectedPaymentMethod,
}: StickyReviewProps) {
  const { t } = useTranslation();
  const dateLine = formatTripDatesSummaryLine(date, roundTrip, returnDate, {
    emptyLabel: '—',
    outboundLabel: t('trip.outbound'),
    returnLabel: t('trip.return'),
  });
  const totalStr = totalPen.toFixed(2);
  const seatsLine =
    roundTrip && returnSeatLabels.length > 0
      ? t('payment.stickySeatsRound', {
          outbound: outboundSeatLabels.join(', '),
          return: returnSeatLabels.join(', '),
        })
      : t('payment.stickySeatsOne', { seats: outboundSeatLabels.join(', ') });
  const methodLine =
    selectedPaymentMethod === 'yape'
      ? t('payment.stickyMethodYape')
      : selectedPaymentMethod === 'card'
        ? t('payment.stickyMethodCard')
        : t('payment.stickyMethodPending');

  return (
    <section
      className="sticky top-0 z-[8] -mx-4 border-b-2 border-primary/15 bg-surface/95 px-4 py-3 backdrop-blur-md sm:-mx-8 sm:px-8 md:-mx-12 md:px-12 lg:-mx-16 lg:px-16"
      aria-label={t('payment.stickyReviewAria')}
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-headline text-base font-extrabold text-primary sm:text-lg">
        <span className="min-w-0 text-on-surface">{origin}</span>
        <ArrowRight className="size-4 shrink-0 text-outline sm:size-5" aria-hidden />
        <span className="min-w-0 text-on-surface">{destination}</span>
      </p>
      <p className="mt-1 max-w-prose text-pretty text-xs font-medium text-on-surface-variant sm:text-sm">{dateLine}</p>
      <p className="mt-1.5 text-xs font-semibold text-on-surface sm:text-sm">{seatsLine}</p>
      <p className="mt-2 border-t border-outline-variant/15 pt-2 font-headline text-sm font-black tabular-nums text-primary sm:text-base">
        {t('payment.stickyTotalLine', { total: totalStr })} · {methodLine}
      </p>
    </section>
  );
}

/** Cuenta atrás compartida: datos del pasajero y pago (mismo hold Odoo). */
export function ReservationCountdownCard({
  formatTime,
  timeLeft,
  urgentHint,
}: {
  formatTime: (s: number) => string;
  timeLeft: number;
  /** Texto bajo la barra cuando queda poco tiempo (pago vs datos). */
  urgentHint: string;
}) {
  const { t } = useTranslation();
  const pct = Math.min(100, Math.max(0, (timeLeft / PAYMENT_TIMER_INITIAL_SECONDS) * 100));
  const urgent = timeLeft <= 60;

  return (
    <div
      className={`overflow-hidden rounded-2xl border-2 bg-white px-4 py-3.5 sm:rounded-lg sm:px-5 sm:py-4 ${
        urgent ? 'border-secondary/55 ring-1 ring-secondary/35' : 'border-outline-variant/12'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Clock className="shrink-0 text-secondary" size={22} />
        <p className="text-sm font-medium text-on-surface sm:text-lg">
          {t('payment.reservationExpires')}{' '}
          <span
            className={`font-headline font-black tabular-nums ${urgent ? 'text-secondary' : 'text-primary'}`}
          >
            {formatTime(timeLeft)}
          </span>
        </p>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
        role="progressbar"
        aria-valuenow={timeLeft}
        aria-valuemin={0}
        aria-valuemax={PAYMENT_TIMER_INITIAL_SECONDS}
        aria-label={t('payment.timerAria')}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-700 ease-linear ${
            urgent ? 'bg-secondary' : 'bg-primary'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {urgent ? (
        <p className="mt-2 text-xs font-semibold text-on-surface sm:text-sm">{urgentHint}</p>
      ) : null}
    </div>
  );
}

export function PaymentHeaderAndTimer({
  formatTime,
  timeLeft,
}: {
  formatTime: (s: number) => string;
  timeLeft: number;
}) {
  const { t } = useTranslation();
  return (
    <header className="flex flex-col gap-3">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-outline">{t('payment.eyebrow')}</p>
      <h1 className="font-headline text-2xl font-extrabold tracking-tight text-primary sm:text-3xl md:text-4xl">
        {t('payment.title')}
      </h1>
      <ReservationCountdownCard
        formatTime={formatTime}
        timeLeft={timeLeft}
        urgentHint={t('payment.urgentPay')}
      />
    </header>
  );
}

function seatAmount(s: Seat | undefined): number {
  if (!s) return 0;
  return seatDisplayPricePen(s);
}

export function PaymentRouteSummary({
  origin,
  destination,
  date,
  roundTrip,
  returnDate,
  passengers,
  outboundSelectedSeats,
  returnSelectedSeats,
}: RouteSummaryProps) {
  const { t } = useTranslation();
  const seatOut = (id: string) => outboundSelectedSeats.find(s => s.id === id);
  const seatRet = (id: string | null) => (id ? returnSelectedSeats.find(s => s.id === id) : undefined);

  const lineTotal = (p: (typeof passengers)[0]) => {
    const o = seatOut(p.outboundSeatId);
    const r = p.returnSeatId ? seatRet(p.returnSeatId) : undefined;
    return (seatAmount(o) + seatAmount(r)).toFixed(2);
  };

  const subtotalOutbound = passengers.reduce((sum, p) => sum + seatAmount(seatOut(p.outboundSeatId)), 0);
  const subtotalReturn = passengers.reduce(
    (sum, p) => sum + seatAmount(p.returnSeatId ? seatRet(p.returnSeatId) : undefined),
    0
  );

  const total = (subtotalOutbound + subtotalReturn).toFixed(2);

  const dateLineFull = () =>
    formatTripDatesSummaryLine(date, roundTrip, returnDate, {
      year: 2026,
      emptyLabel: '—',
      outboundLabel: t('trip.outbound'),
      returnLabel: t('trip.return'),
    });

  const showTwoLegCards = roundTrip && returnDate;

  const LegPassengerRow = ({
    p,
    leg,
    tr,
  }: {
    p: Passenger;
    leg: 'outbound' | 'return';
    tr: TFunction;
  }) => {
    const seat = leg === 'outbound' ? seatOut(p.outboundSeatId) : seatRet(p.returnSeatId);
    const isVip = seat ? isPremiumStyledCategory(seat.type) : false;
    const amount = seatAmount(seat).toFixed(2);
    const seatLabel = leg === 'outbound' ? p.outboundSeatId : p.returnSeatId ?? '—';

    return (
      <li
        className={`flex flex-col gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-3.5 sm:py-3 ${
          isVip
            ? 'border-secondary/25 bg-white/80 ring-1 ring-secondary/10'
            : 'border-outline-variant/10 bg-white/90'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-headline text-xs font-black text-white sm:h-11 sm:w-11 sm:text-sm ${
              isVip ? 'bg-primary' : 'bg-surface-dim'
            }`}
          >
            {seatLabel}
            {isVip && (
              <Sparkles
                className="absolute -right-0.5 -top-0.5 text-secondary [width:0.75rem] [height:0.75rem] sm:[width:0.85rem] sm:[height:0.85rem]"
                aria-hidden
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-headline text-sm font-bold capitalize text-primary sm:text-base">
              {passengerDisplayName(p)}
            </p>
            <p className="text-[11px] text-on-surface-variant sm:text-xs">
              {tr('payment.dniLabel')} {p.dni || '—'}
            </p>
            {seat?.floor != null && (
              <p className="text-[10px] font-semibold text-outline">
                {tr('payment.floor', { floor: seat.floor })}
              </p>
            )}
            <p className="mt-0.5 text-[11px] font-semibold text-outline">
              {seat
                ? `${translatedSeatCategory(seat.type, tr)} · S/ ${formatPen(seatDisplayPricePen(seat))}`
                : '—'}
            </p>
          </div>
        </div>
        <p className="shrink-0 text-right font-headline text-base font-black tabular-nums text-primary sm:text-lg">
          S/ {amount}
        </p>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5 rounded-2xl border-2 border-outline-variant/15 bg-gradient-to-b from-surface-container-low to-white p-5 sm:rounded-lg sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-outline">{t('payment.summaryYourTrip')}</p>

      {showTwoLegCards ? (
        <>
          <p className="text-sm text-on-surface-variant">
            <MapPin size={14} className="mr-1 inline-block shrink-0 text-secondary align-text-bottom" />
            {t('payment.summaryRoundTripHint')}
          </p>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section
              className="flex flex-col rounded-2xl border-2 border-secondary/45 bg-gradient-to-b from-secondary-fixed/95 to-white p-4 sm:p-5"
              aria-labelledby="payment-leg-outbound"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-secondary/25 pb-3">
                <div>
                  <p id="payment-leg-outbound" className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-container">
                    {t('payment.legOutbound')}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-headline text-lg font-extrabold text-primary sm:text-xl">
                    <Bus className="shrink-0 text-secondary" size={20} />
                    <span>{origin}</span>
                    <ArrowRight className="shrink-0 text-outline" size={16} />
                    <span>{destination}</span>
                  </div>
                </div>
                <div className="rounded-lg border border-secondary/30 bg-white/90 px-3 py-2 text-right">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-outline">{t('payment.departure')}</p>
                  <p className="font-headline text-xs font-bold text-on-surface sm:text-sm">
                    {date ? `${date.day} ${date.month} 2026` : '—'}
                  </p>
                </div>
              </div>
              <ul className="flex flex-col gap-2">
                {passengers.map(p => (
                  <LegPassengerRow key={`out-${p.outboundSeatId}`} p={p} leg="outbound" tr={t} />
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between border-t border-secondary/30 pt-3">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  {t('payment.subtotalOutbound')}
                </span>
                <span className="font-headline text-lg font-black tabular-nums text-primary">S/ {subtotalOutbound.toFixed(2)}</span>
              </div>
            </section>

            <section
              className="flex flex-col rounded-2xl border-2 border-primary/35 bg-gradient-to-b from-primary-fixed/95 to-white p-4 sm:p-5"
              aria-labelledby="payment-leg-return"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-primary/20 pb-3">
                <div>
                  <p id="payment-leg-return" className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-container">
                    {t('payment.legReturn')}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-headline text-lg font-extrabold text-primary sm:text-xl">
                    <Bus className="shrink-0 text-primary" size={20} />
                    <span>{destination}</span>
                    <ArrowRight className="shrink-0 text-outline" size={16} />
                    <span>{origin}</span>
                  </div>
                </div>
                <div className="rounded-lg border border-primary/25 bg-white/90 px-3 py-2 text-right">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-outline">{t('payment.returnShort')}</p>
                  <p className="font-headline text-xs font-bold text-on-surface sm:text-sm">
                    {returnDate ? `${returnDate.day} ${returnDate.month} 2026` : '—'}
                  </p>
                </div>
              </div>
              <ul className="flex flex-col gap-2">
                {passengers.map(p => (
                  <LegPassengerRow key={`ret-${p.outboundSeatId}`} p={p} leg="return" tr={t} />
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between border-t border-primary/25 pt-3">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  {t('payment.subtotalReturn')}
                </span>
                <span className="font-headline text-lg font-black tabular-nums text-primary">S/ {subtotalReturn.toFixed(2)}</span>
              </div>
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-4 border-b border-outline-variant/10 pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2 font-headline text-xl font-extrabold text-primary sm:text-2xl md:text-3xl">
                <Bus className="shrink-0 text-secondary" size={22} />
                <span className="min-w-0">{origin}</span>
                <ArrowRight className="shrink-0 text-outline" size={18} />
                <span className="min-w-0">{destination}</span>
              </div>
              <p className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant sm:text-sm">
                <MapPin size={12} className="shrink-0 text-secondary" />
                {t('payment.amountsByCategory')}
              </p>
            </div>
            <div className="shrink-0 rounded-xl border border-outline-variant/10 bg-white/90 px-4 py-3 sm:text-right">
              <p className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-outline sm:justify-end">
                <Calendar size={12} className="text-secondary" />
                {t('payment.dateSingle')}
              </p>
              <p className="font-headline text-sm font-bold text-on-surface sm:text-base">{dateLineFull()}</p>
            </div>
          </div>

          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-outline">
              <Bus size={14} className="text-secondary" />
              {t('payment.passengersAndAmounts')}
            </p>
            <ul className="flex flex-col gap-2.5">
              {passengers.map(p => {
                const mo = seatOut(p.outboundSeatId);
                const isVip = mo ? isPremiumStyledCategory(mo.type) : false;
                return (
                  <li
                    key={p.outboundSeatId}
                    className={`flex flex-col gap-3 rounded-xl border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3.5 ${
                      isVip
                        ? 'border-secondary/30 bg-secondary/5 ring-1 ring-secondary/15'
                        : 'border-outline-variant/10 bg-white/90'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-headline text-sm font-black text-white sm:h-12 sm:w-12 sm:text-base ${
                          isVip ? 'bg-primary' : 'bg-surface-dim'
                        }`}
                      >
                        {p.outboundSeatId}
                        {isVip && (
                          <Sparkles
                            className="absolute -right-0.5 -top-0.5 text-secondary [width:0.85rem] [height:0.85rem] sm:[width:1rem] sm:[height:1rem]"
                            aria-hidden
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-headline text-sm font-bold capitalize text-primary sm:text-base">
                          {passengerDisplayName(p)}
                        </p>
                        <p className="text-xs text-on-surface-variant sm:text-sm">
                          {t('payment.dniLabel')} {p.dni || '—'}
                          {mo?.floor != null && (
                            <span className="ml-2 rounded-md bg-surface-container-low px-1.5 py-0.5 font-headline text-[10px] font-bold text-primary">
                              {t('payment.floor', { floor: mo.floor })}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-outline sm:text-xs">
                          {mo
                            ? `${translatedSeatCategory(mo.type, t)} · S/ ${formatPen(seatDisplayPricePen(mo))}`
                            : '—'}
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 font-headline text-lg font-black tabular-nums text-primary sm:text-xl">
                      S/ {lineTotal(p)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      <div className="flex items-end justify-between rounded-2xl border border-primary/15 bg-primary-fixed/40 px-4 py-4 sm:rounded-lg sm:px-5 sm:py-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-outline sm:text-xs">
            {t('payment.totalToPay')}
          </p>
          <p className="font-headline text-3xl font-black tabular-nums text-primary sm:text-4xl">S/ {total}</p>
          {showTwoLegCards && (
            <p className="mt-1 text-[11px] text-on-surface-variant sm:text-xs">
              {t('payment.twoLegTotalHint', { count: passengers.length })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

type MethodsProps = {
  onPhone: () => void;
  onCard: () => void;
  /** Desactiva los métodos hasta tener correo (y datos de factura si aplica) válidos. */
  methodsDisabled?: boolean;
};

export function PaymentMethodTiles({ onPhone, onCard, methodsDisabled }: MethodsProps) {
  const { t } = useTranslation();
  return (
    <section className="rounded-lg border-2 border-outline-variant/15 bg-gradient-to-b from-white to-surface-container-low/80 p-5 sm:rounded-xl sm:p-8">
      <div className="mb-6 text-center sm:mb-8 sm:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-outline sm:text-sm">
          {t('payment.methodsEyebrow')}
        </p>
        <h2 className="mt-2 font-headline text-2xl font-extrabold leading-tight text-primary sm:text-4xl md:text-5xl">
          {t('payment.methodsTitle')}
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-base text-on-surface-variant sm:mx-0 sm:text-lg">
          {t('payment.methodsSubtitle')}
        </p>
      </div>

      <div className="flex flex-col gap-4 sm:gap-5 lg:grid lg:grid-cols-2">
        <button
          type="button"
          onClick={onPhone}
          disabled={methodsDisabled}
          aria-disabled={methodsDisabled}
          className="group relative flex min-h-[7.5rem] w-full items-center gap-5 rounded-lg border-2 border-outline-variant/20 bg-white px-5 py-5 text-left transition-all hover:border-secondary hover:bg-secondary/5 active:scale-[0.99] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[8.5rem] sm:gap-6 sm:rounded-lg sm:px-7 sm:py-7"
        >
          <div className="flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-2xl border-2 border-secondary/25 bg-secondary text-on-secondary sm:h-24 sm:w-24 sm:rounded-3xl">
            <Smartphone className="h-10 w-10 sm:h-12 sm:w-12" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <span className="font-headline block text-2xl font-extrabold text-primary sm:text-3xl">
              {t('payment.methodPhone')}
            </span>
            <span className="mt-1 block text-sm leading-snug text-on-surface-variant sm:text-base">
              {t('payment.methodPhoneHint')}
            </span>
          </div>
          <ChevronRight className="h-8 w-8 shrink-0 text-outline transition-transform group-hover:translate-x-1 group-hover:text-secondary sm:h-10 sm:w-10" aria-hidden />
        </button>

        <button
          type="button"
          onClick={onCard}
          disabled={methodsDisabled}
          aria-disabled={methodsDisabled}
          className="group relative flex min-h-[7.5rem] w-full items-center gap-5 rounded-lg border-2 border-outline-variant/20 bg-white px-5 py-5 text-left transition-all hover:border-primary hover:bg-primary-fixed/30 active:scale-[0.99] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[8.5rem] sm:gap-6 sm:rounded-lg sm:px-7 sm:py-7"
        >
          <div className="flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-2xl border-2 border-primary/25 bg-primary text-on-primary sm:h-24 sm:w-24 sm:rounded-3xl">
            <CreditCard className="h-10 w-10 sm:h-12 sm:w-12" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <span className="font-headline block text-2xl font-extrabold text-primary sm:text-3xl">
              {t('payment.methodCard')}
            </span>
            <span className="mt-1 block text-sm leading-snug text-on-surface-variant sm:text-base">
              {t('payment.methodCardHint')}
            </span>
          </div>
          <ChevronRight className="h-8 w-8 shrink-0 text-outline transition-transform group-hover:translate-x-1 group-hover:text-primary sm:h-10 sm:w-10" aria-hidden />
        </button>
      </div>
    </section>
  );
}
