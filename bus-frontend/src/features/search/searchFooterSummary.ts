import type { DateInfo } from '@/src/domain/booking/types';

/** Una línea compacta para el pie de la pantalla de búsqueda (estado del viaje). */
export function formatSearchFooterTripLine(
  origin: string,
  destination: string,
  date: DateInfo | null,
  roundTrip: boolean,
  returnDate: DateInfo | null
): string {
  if (!origin || !destination) return 'Configura el viaje';
  const route = `${origin} → ${destination}`;
  if (!date) return route;
  let s = `${route} · Ida ${date.day}/${date.month}`;
  if (roundTrip && returnDate) {
    s += ` · Vuelta ${returnDate.day}/${returnDate.month}`;
  }
  return s;
}
