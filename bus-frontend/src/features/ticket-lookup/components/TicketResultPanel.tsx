import type { TFunction } from 'i18next';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle,
  Clock,
  Calendar,
  DoorOpen,
  User,
  Bus,
  Armchair,
  MapPin,
  ArrowRight,
  RotateCcw,
  Printer,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import type { TicketInfo } from '@/src/features/ticket-lookup/types';
import { seatTypeColors, seatTypeLabels } from '@/src/features/ticket-lookup/seatDisplay';

type Props = {
  ticket: TicketInfo;
  onNewQueryClick: () => void;
  onPrint: () => void;
  printLoading?: boolean;
};

function nz(s: string | undefined, fallback = '—'): string {
  const t = s?.trim();
  return t ? t : fallback;
}

function ticketSeatTypeLabel(seatType: string, tr: TFunction): string {
  const k = seatType.toLowerCase();
  if (k === 'standard') return tr('ticketLookup.seatType.standard');
  if (k === 'premium' || k === 'vip') return tr('ticketLookup.seatType.premium');
  if (k === 'economy' || k === 'economico') return tr('ticketLookup.seatType.economy');
  return seatTypeLabels[seatType as keyof typeof seatTypeLabels] ?? seatType;
}

export function TicketResultPanel({ ticket, onNewQueryClick, onPrint, printLoading = false }: Props) {
  const { t } = useTranslation();
  return (
    <motion.div
      key="result"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className="overflow-hidden rounded-lg border-2 border-outline-variant/12 bg-white sm:rounded-xl"
    >
      <div
        className={`border-b-2 border-white/20 px-5 py-5 sm:px-8 sm:py-6 ${
          ticket.status === 'confirmed' ? 'bg-primary' : 'bg-secondary'
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle size={28} className="mt-0.5 shrink-0 text-on-primary" strokeWidth={2} />
            <div>
              <p className="font-headline text-lg font-bold text-on-primary sm:text-xl">
                {ticket.status === 'confirmed'
                  ? t('ticketLookup.statusConfirmed')
                  : t('ticketLookup.statusPending')}
              </p>
              <p className="mt-1 text-sm text-on-primary/80 sm:text-base">
                {ticket.status === 'confirmed' ? t('ticketLookup.hintConfirmed') : t('ticketLookup.hintPending')}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-on-primary/80">
              {t('ticketLookup.refDoc')}
            </p>
            <p className="font-headline text-xl font-black text-on-primary sm:text-2xl">
              {t('payment.dniLabel')} {nz(ticket.dni)}
            </p>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-8">
        <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-outline-variant/15 bg-surface-container-low/80 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-secondary/20 bg-secondary/15">
              <Clock className="text-secondary" size={24} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-outline">{t('ticketLookup.departure')}</p>
              <p className="font-headline text-2xl font-black text-secondary sm:text-3xl">{nz(ticket.departureTime)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-sm text-on-surface-variant sm:justify-end">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/15 bg-white px-3 py-1.5">
              <Calendar size={14} />
              {nz(ticket.departureDate)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/15 bg-white px-3 py-1.5">
              <DoorOpen size={14} />
              {ticket.gate ? t('ticketLookup.gate', { gate: ticket.gate }) : t('ticketLookup.gateUnknown')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/15 bg-white px-3 py-1.5">
              <Clock size={14} />
              {nz(ticket.duration)}
            </span>
          </div>
        </div>

        <div className="mb-6 flex items-center gap-4 border-b border-outline-variant/15 pb-6">
          <div className="flex shrink-0 flex-col items-center py-1">
            <div className="h-3 w-3 rounded-full bg-secondary" />
            <div className="my-1 min-h-[3rem] w-0.5 bg-gradient-to-b from-secondary to-outline-variant/40 sm:min-h-[4rem]" />
            <div className="h-3 w-3 rounded-full border-[3px] border-secondary bg-white" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-outline">{t('ticketLookup.origin')}</p>
              <p className="font-headline text-2xl font-black text-on-surface sm:text-3xl">{nz(ticket.origin)}</p>
            </div>
            <ArrowRight className="mx-1 hidden shrink-0 text-outline sm:block" size={28} />
            <div className="min-w-0 text-left sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-outline">
                {t('ticketLookup.destination')}
              </p>
              <p className="font-headline text-2xl font-black text-on-surface sm:text-3xl">{nz(ticket.destination)}</p>
            </div>
          </div>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-2xl border border-outline-variant/10 bg-surface-container-low/60 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white">
              <User size={22} className="text-on-surface-variant" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase text-outline">{t('ticketLookup.passenger')}</p>
              <p className="truncate font-headline text-base font-bold text-on-surface sm:text-lg">
                {nz(ticket.passengerName)}
              </p>
              <p className="text-xs text-outline">
                {t('payment.dniLabel')} {nz(ticket.dni)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-outline-variant/10 bg-surface-container-low/60 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white">
              <Bus size={22} className="text-on-surface-variant" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase text-outline">{t('ticketLookup.company')}</p>
              <p className="truncate font-headline text-base font-bold text-on-surface sm:text-lg">{nz(ticket.busCompany)}</p>
              <p className="text-xs text-outline">
                {t('ticketLookup.plate')} {nz(ticket.busPlate)}
              </p>
            </div>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-outline-variant/12 bg-surface-container-low/50 p-4 text-center">
            <Armchair size={22} className="mx-auto mb-2 text-secondary" />
            <p className="text-[10px] font-bold uppercase text-outline">{t('ticketLookup.seat')}</p>
            <p className="font-headline text-xl font-black text-on-surface">
              {t('ticketLookup.seatNo', { n: nz(ticket.seatNumber) })}
            </p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-outline-variant/12 bg-surface-container-low/50 p-4 text-center">
            <span
              className={`mb-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${seatTypeColors[ticket.seatType]}`}
            >
              {ticketSeatTypeLabel(ticket.seatType, t)}
            </span>
            <p className="text-[10px] font-bold uppercase text-outline">{t('ticketLookup.category')}</p>
          </div>
          <div className="rounded-2xl border border-outline-variant/12 bg-surface-container-low/50 p-4 text-center">
            <DoorOpen size={22} className="mx-auto mb-2 text-secondary" />
            <p className="text-[10px] font-bold uppercase text-outline">{t('ticketLookup.boarding')}</p>
            <p className="font-headline text-xl font-black text-on-surface">{nz(ticket.gate)}</p>
          </div>
        </div>

        <div className="mb-8 flex items-center justify-between gap-4 rounded-2xl border border-primary/20 bg-primary-fixed/50 px-5 py-4 sm:py-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-outline">{t('ticketLookup.eta')}</p>
            <p className="font-headline text-2xl font-black text-primary sm:text-3xl">{nz(ticket.arrivalTime)}</p>
            <p className="mt-0.5 text-sm text-on-surface-variant">{nz(ticket.destination)}</p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-white/80">
            <MapPin size={26} className="text-primary" />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <button
            type="button"
            onClick={onNewQueryClick}
            className="flex h-14 min-h-[3.5rem] shrink-0 items-center justify-center gap-2 rounded-full border-2 border-outline-variant/25 font-headline font-bold text-on-surface-variant transition-all hover:border-secondary hover:text-secondary sm:h-auto sm:px-8"
          >
            <RotateCcw size={20} />
            {t('ticketLookup.newQuery')}
          </button>
          <button
            type="button"
            onClick={onPrint}
            disabled={printLoading}
            className={`flex min-h-[4.25rem] flex-1 items-center justify-center gap-3 rounded-full bg-secondary px-6 font-headline text-lg font-extrabold text-on-secondary transition-all hover:brightness-110 active:scale-[0.99] sm:min-h-[5rem] sm:text-2xl ${
              printLoading ? 'cursor-wait opacity-90' : ''
            }`}
          >
            {printLoading ? (
              <Loader2 size={28} className="animate-spin" aria-hidden />
            ) : (
              <Printer size={28} aria-hidden />
            )}
            {printLoading ? t('ticketLookup.printSending') : t('ticketLookup.print')}
            {!printLoading ? <ChevronRight size={28} className="opacity-90" aria-hidden /> : null}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
