import type { Passenger, Seat } from '@/src/domain/booking/types';

/** Misma clave que `trip.booking.line` / hold en Odoo: fila, columna, nombre asiento. */
function seatSortKey(s: Seat): [number, string, string] {
  return [s.row ?? 0, s.column ?? '', s.id];
}

/**
 * Ordena pasajeros como `hold.seat_line_ids.sorted(...)` en `bus_sell` para que coincida con el zip en Odoo.
 */
export function sortPassengersForHold(
  passengers: Passenger[],
  seats: Seat[],
  seatRef: 'outbound' | 'return'
): Passenger[] {
  const seatMap = new Map(seats.map(se => [se.id, se]));
  const list = [...passengers];
  list.sort((a, b) => {
    const idA = seatRef === 'outbound' ? a.outboundSeatId : a.returnSeatId ?? '';
    const idB = seatRef === 'outbound' ? b.outboundSeatId : b.returnSeatId ?? '';
    const sa = idA ? seatMap.get(idA) : undefined;
    const sb = idB ? seatMap.get(idB) : undefined;
    const ka: [number, string, string] = sa ? seatSortKey(sa) : [0, '', String(idA)];
    const kb: [number, string, string] = sb ? seatSortKey(sb) : [0, '', String(idB)];
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    if (ka[1] !== kb[1]) return ka[1].localeCompare(kb[1]);
    return ka[2].localeCompare(kb[2]);
  });
  return list;
}

/** Payload de un pasajero para `rapitech.kiosk.service` / `bus_sell`. */
export function passengerToOdooSellDict(p: Passenger): Record<string, unknown> {
  return {
    document_type: p.documentType ?? 'DNI',
    document_number: p.dni,
    nombre: p.nombre,
    apellido: p.apellido,
    email: p.email ?? '',
    wants_invoice: p.wantsInvoice ?? false,
    invoice_vat: p.invoiceVat ?? '',
    invoice_business_name: p.invoiceBusinessName ?? '',
  };
}
