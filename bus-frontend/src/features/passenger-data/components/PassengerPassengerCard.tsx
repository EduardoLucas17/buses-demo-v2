import { IdCard, CheckCircle, UserCheck, CircleAlert, Sparkles, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import type { Passenger, Seat } from '@/src/types';
import type { KioskDocumentConfig } from '@/src/application/kiosk/kioskDocumentStore';
import { formatPen, seatDisplayPricePen } from '@/src/domain/booking/seatPricing';
import { isPremiumStyledCategory, labelForSeatCategory } from '@/src/features/seat-selection/seatCategories';
import {
  getDocumentRule,
  isPassengerComplete,
  validateDocumentNumber,
} from '@/src/features/passenger-data/passengerValidation';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';
type Props = {
  passenger: Passenger;
  index: number;
  seatOutbound: Seat | undefined;
  seatReturn: Seat | undefined;
  roundTrip: boolean;
  documentConfig: KioskDocumentConfig;
  dniLookupLoading?: boolean;
  /** Mismo documento que otro pasajero (DNI/pasaporte repetido). */
  documentDuplicate?: boolean;
  onOpenKeyboard: (passengerKey: string, field: 'dni' | 'nombre' | 'apellido') => void;
  onDniChange: (passengerKey: string, value: string) => void;
  onNameChange: (passengerKey: string, field: 'nombre' | 'apellido', value: string) => void;
  onDocumentTypeChange: (passengerKey: string, documentTypeCode: string) => void;
};

export function PassengerPassengerCard({
  passenger,
  index,
  seatOutbound,
  seatReturn,
  roundTrip,
  onOpenKeyboard,
  onDniChange,
  onNameChange,
  documentConfig,
  onDocumentTypeChange,
  dniLookupLoading = false,
  documentDuplicate = false,
}: Props) {
  const aiCardHl = useKioskAiHighlight(`passenger-card-${index}`);
  const aiDocHl = useKioskAiHighlight(`passenger-doc-area-${index}`);
  const key = passenger.outboundSeatId;
  const docTypeCode = passenger.documentType ?? 'DNI';
  const docTypeLabel =
    documentConfig.document_types.find(t => t.code === docTypeCode)?.label ?? docTypeCode;
  const docRule = getDocumentRule(docTypeCode, documentConfig);
  const docFormatOk = validateDocumentNumber(docTypeCode, passenger.dni, documentConfig);
  const complete = isPassengerComplete(passenger, documentConfig);
  const isVipOut = seatOutbound ? isPremiumStyledCategory(seatOutbound.type) : false;
  const isVipRet = seatReturn ? isPremiumStyledCategory(seatReturn.type) : false;

  const priceLine = (() => {
    if (!roundTrip || !seatReturn) {
      return seatOutbound ? `S/ ${formatPen(seatDisplayPricePen(seatOutbound))}` : 'S/ —';
    }
    const o = seatOutbound ? seatDisplayPricePen(seatOutbound) : 0;
    const r = seatReturn ? seatDisplayPricePen(seatReturn) : 0;
    return `Ida S/ ${formatPen(o)} · Vuelta S/ ${formatPen(r)}`;
  })();

  const categoryBadge = (() => {
    if (!roundTrip || !seatReturn) {
      return seatOutbound ? labelForSeatCategory(seatOutbound.type) : '—';
    }
    const a = seatOutbound ? labelForSeatCategory(seatOutbound.type) : '—';
    const b = seatReturn ? labelForSeatCategory(seatReturn.type) : '—';
    return `Ida ${a} · Vue ${b}`;
  })();

  return (
    <div
      data-passenger-card
      data-kiosk-ai-key={`passenger-card-${index}`}
      className={`flex flex-col gap-4 rounded-2xl border bg-white p-5 sm:rounded-lg sm:p-6 ${
        documentDuplicate
          ? 'border-error/40 ring-1 ring-error/25'
          : aiCardHl
            ? 'border-primary/40 bg-primary-fixed/55 ring-2 ring-primary/40'
            : isVipOut || isVipRet
              ? 'border-secondary/35 ring-1 ring-secondary/20'
              : 'border-outline-variant/12'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-headline text-lg font-black text-white sm:h-14 sm:w-14 sm:text-xl ${
              isVipOut ? 'bg-primary' : 'bg-surface-dim'
            }`}
          >
            {passenger.outboundSeatId}
            {(isVipOut || isVipRet) && (
              <Sparkles
                className="absolute -right-1 -top-1 text-secondary [width:clamp(0.85rem,3vw,1.1rem)] [height:clamp(0.85rem,3vw,1.1rem)]"
                aria-hidden
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold uppercase tracking-widest text-outline">
              <span>Pasajero {index + 1}</span>
              {seatOutbound && (
                <span className="rounded-md bg-surface-container-low px-2 py-0.5 font-headline text-[10px] font-bold normal-case tracking-normal text-primary">
                  Ida piso {seatOutbound.floor}
                  {roundTrip && seatReturn ? ` · Vue piso ${seatReturn.floor}` : ''}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-on-surface-variant sm:text-xs">
              {roundTrip && passenger.returnSeatId
                ? `Ida ${passenger.outboundSeatId} · Vuelta ${passenger.returnSeatId}`
                : `Asiento ${passenger.outboundSeatId}`}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-headline text-lg font-bold text-primary sm:text-xl">
              <span>{categoryBadge}</span>
              <span className="text-on-surface-variant">·</span>
              <span>{priceLine}</span>
            </p>
          </div>
        </div>
        {complete && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary">
            <CheckCircle size={22} className="text-white" />
          </div>
        )}
      </div>

      <div className="h-px bg-outline-variant/15" />

      <div
        data-kiosk-ai-key={`passenger-doc-area-${index}`}
        className={`flex flex-col gap-2 ${
          aiDocHl ? 'rounded-2xl border border-primary/30 bg-primary-fixed/45 p-3 ring-2 ring-primary/28 sm:p-4' : ''
        }`}
      >
        {documentConfig.document_types.length > 1 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-outline">Tipo de documento</p>
            <div className="flex flex-wrap gap-2">
              {documentConfig.document_types.map(dt => {
                const active = dt.code === docTypeCode;
                return (
                  <button
                    key={dt.code}
                    type="button"
                    onClick={() => onDocumentTypeChange(key, dt.code)}
                    className={`rounded-full border-2 px-4 py-2 font-headline text-sm font-bold transition-colors ${
                      active
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline-variant/25 bg-surface-container-low text-on-surface-variant hover:border-primary/35'
                    }`}
                  >
                    {dt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm font-bold text-on-surface sm:text-base">
          <IdCard size={18} className="text-secondary" aria-hidden />
          {docTypeLabel}
        </label>
        {docRule?.description ? (
          <p className="text-xs leading-snug text-on-surface-variant sm:text-sm">{docRule.description}</p>
        ) : null}
        <div className="relative">
          <input
            id={`passenger-kbd-${key}-dni`}
            type="text"
            inputMode="none"
            autoComplete="off"
            readOnly
            value={passenger.dni ?? ''}
            onChange={e => onDniChange(key, e.target.value)}
            onClick={() => onOpenKeyboard(key, 'dni')}
            onFocus={e => {
              e.preventDefault();
              onOpenKeyboard(key, 'dni');
            }}
            placeholder={`Toca para ingresar ${docTypeLabel}`}
            aria-label={`${docTypeLabel} del pasajero, abre teclado en pantalla`}
            className={`h-12 w-full cursor-pointer rounded-xl border-2 px-4 pr-12 font-headline text-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/25 sm:h-14 sm:rounded-2xl sm:text-xl ${
              complete
                ? 'border-primary bg-primary-fixed/85'
                : docFormatOk
                  ? 'border-secondary bg-secondary-fixed/70'
                  : 'border-outline-variant/25 bg-surface-container-low focus:border-primary'
            }`}
          />
          {complete && (
            <CheckCircle size={22} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-primary" />
          )}
          {docFormatOk && !complete && !dniLookupLoading && !documentDuplicate && (
            <CircleAlert
              size={22}
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-secondary"
              aria-hidden
            />
          )}
        </div>
        {documentDuplicate && docFormatOk ? (
          <p className="text-xs font-semibold text-error sm:text-sm">
            Este documento ya está en otro pasajero; usa un número distinto.
          </p>
        ) : null}
        {dniLookupLoading && docTypeCode === 'DNI' && (
          <div className="flex items-center gap-3 rounded-2xl border border-secondary/25 bg-gradient-to-r from-secondary/10 to-primary/5 px-4 py-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline-variant/20 bg-white">
              <Loader2 className="h-6 w-6 animate-spin text-secondary" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="font-headline text-sm font-bold text-primary">Consultando datos…</p>
              <p className="text-xs text-on-surface-variant">
                Buscando en el sistema y en fuentes externas.
              </p>
            </div>
          </div>
        )}
      </div>

      {docFormatOk && !complete && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-bold text-primary">Nombres</label>
            <input
              id={`passenger-kbd-${key}-nombre`}
              type="text"
              inputMode="none"
              readOnly
              value={passenger.nombre ?? ''}
              onChange={e => onNameChange(key, 'nombre', e.target.value)}
              onClick={() => onOpenKeyboard(key, 'nombre')}
              onFocus={e => {
                e.preventDefault();
                onOpenKeyboard(key, 'nombre');
              }}
              placeholder="Toca para escribir nombres"
              aria-label="Nombres, teclado en pantalla"
              className="h-12 w-full cursor-pointer rounded-xl border-2 border-outline-variant/25 bg-surface-container-low px-4 font-headline text-base outline-none transition-colors focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 sm:h-12 sm:text-lg"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-bold text-primary">Apellidos</label>
            <input
              id={`passenger-kbd-${key}-apellido`}
              type="text"
              inputMode="none"
              readOnly
              value={passenger.apellido ?? ''}
              onChange={e => onNameChange(key, 'apellido', e.target.value)}
              onClick={() => onOpenKeyboard(key, 'apellido')}
              onFocus={e => {
                e.preventDefault();
                onOpenKeyboard(key, 'apellido');
              }}
              placeholder="Toca para escribir apellidos"
              aria-label="Apellidos, teclado en pantalla"
              className="h-12 w-full cursor-pointer rounded-xl border-2 border-outline-variant/25 bg-surface-container-low px-4 font-headline text-base outline-none transition-colors focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 sm:h-12 sm:text-lg"
            />
          </div>
        </motion.div>
      )}

      {complete && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="rounded-xl border border-primary/25 bg-primary-fixed/85 p-4 sm:p-5"
        >
          <div className="mb-3 flex items-center gap-2 text-primary-container">
            <UserCheck size={18} />
            <span className="font-headline text-sm font-bold sm:text-base">Pasajero listo</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-0.5 text-xs text-outline">Nombres</p>
              <p className="font-headline text-lg font-bold text-primary sm:text-xl">
                {passenger.nombre?.trim() ? passenger.nombre : '—'}
              </p>
            </div>
            <div>
              <p className="mb-0.5 text-xs text-outline">Apellidos</p>
              <p className="font-headline text-lg font-bold text-primary sm:text-xl">
                {passenger.apellido?.trim() ? passenger.apellido : '—'}
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
