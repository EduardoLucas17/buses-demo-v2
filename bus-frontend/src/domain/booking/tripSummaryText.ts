import type { DateInfo } from '@/src/domain/booking/types';

export type FormatTripDatesOptions = {
  year?: number;
  /** Cuando no hay fecha de ida (p. ej. banner de asientos: pedir volver a búsqueda). */
  emptyLabel?: string;
  /** Etiqueta ida (p. ej. i18n). Por defecto español. */
  outboundLabel?: string;
  /** Etiqueta vuelta (p. ej. i18n). Por defecto español. */
  returnLabel?: string;
};

/** Línea legible “Ida … · Vuelta …” para banners (búsqueda, listado, pasajeros, asientos). */
export function formatTripDatesSummaryLine(
  date: DateInfo | null,
  roundTrip: boolean,
  returnDate: DateInfo | null,
  opts?: FormatTripDatesOptions
): string {
  const year = opts?.year ?? 2026;
  const emptyLabel = opts?.emptyLabel ?? '—';
  const outboundLabel = opts?.outboundLabel ?? 'Ida';
  const returnLabel = opts?.returnLabel ?? 'Vuelta';
  if (!date) return emptyLabel;
  let s = `${outboundLabel} ${date.day} ${date.month} ${year}`;
  if (roundTrip && returnDate) {
    s += ` · ${returnLabel} ${returnDate.day} ${returnDate.month} ${year}`;
  }
  return s;
}
