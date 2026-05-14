import { dispatchViaje } from '@/src/application/viaje/viajeStore';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import {
  loadServiceSearchCached,
  getServiceSearchCachedSync,
} from '@/src/application/kiosk/kioskServiceSearchCache';
import {
  getKioskCatalogCachedSync,
  loadKioskCatalog,
} from '@/src/application/kiosk/kioskCatalogCache';
import { dateInfoToIsoDate } from '@/src/application/kiosk/dateInfoToIsoDate';
import { formatDateInfoLabel } from '@/src/domain/booking/dateInfo';
import type { Bus, Passenger } from '@/src/domain/booking/types';
import { confirmOutboundSeatsWithHold } from '@/src/features/voice-assistant/voiceConfirmOutboundHold';
import {
  matchZoneCityFromCatalog,
  matchStopNameFromCatalog,
  matchStopNameStrictlyFromCatalog,
} from '@/src/features/voice-assistant/matchCityFromCatalog';
import type { VoiceAction } from '@/src/domain/voice/voicePlanTypes';
import { pickSeatsByPreference } from '@/src/domain/booking/seatPicking';
import { findBusIndexMatchingDeparture } from '@/src/features/voice-assistant/voiceBusDepartureMatch';
import { parseDepartureTimeCandidatesForVoice } from '@/src/features/voice-assistant/voiceUserDepartureTime';
import {
  KIOSK_VOICE_OPEN_CARD,
  KIOSK_VOICE_OPEN_YAPE,
  KIOSK_VOICE_SEAT_HINT,
} from '@/src/shared/events/kioskVoiceEvents';
import { delay, waitUntil } from '@/src/features/voice-assistant/voiceWait';
import { useKioskDocumentStore } from '@/src/application/kiosk/kioskDocumentStore';
import { isPassengerComplete } from '@/src/features/passenger-data/passengerValidation';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import { appendMoqiEventLog } from '@/src/features/voice-assistant/voiceMoqiLog';

/**
 * Handlers por tipo de `VoiceAction`. Reemplaza el `switch` gigante que
 * vivía inline en `executeVoiceActions` (H5 del audit ruflo: violación
 * de OCP — agregar un action type nuevo obligaba a tocar el switch).
 * Ahora: un handler por archivo-función, un registry indexado por
 * type; `executeVoiceActions` solo hace lookup + dispatch.
 */

export type VoiceExecutionMeta = {
  autoSelectedBusByUserTimeHint?: boolean;
  autoSelectedHour24?: number;
  autoSelectedMinute?: number;
  /** El usuario dijo una hora pero ningún servicio coincide dentro del umbral. */
  userDepartureHintHadNoExactBus?: boolean;
  /** Si `set_origin` resolvió a una parada **concreta** (no solo zona). */
  resolvedOriginStopName?: string;
  /** Si `set_destination` resolvió a una parada concreta. */
  resolvedDestinationStopName?: string;
  /** IDs de asientos tomados literalmente del transcript (override del patrón). */
  resolvedSeatIds?: string[];
};

export type VoiceExecutionOptions = {
  /** Transcripción del usuario en esta vuelta (para abrir bus solo si la hora coincide exactamente). */
  userTranscript?: string;
};

/** Contexto inyectado a cada handler — evita refs a módulos globales en cada handler. */
export interface VoiceActionHandlerContext {
  port: KioskBookingPort;
  options?: VoiceExecutionOptions;
  /** Plan completo post-reorder — útil para decisiones cross-action (p. ej. no repetir bus-pick). */
  orderedActions: readonly VoiceAction[];
  meta: VoiceExecutionMeta;
}

/* ========================================================================== */
/* Helpers (comparten uso entre handlers)                                     */
/* ========================================================================== */

/**
 * Asiento dicho literalmente por el usuario («asiento 60», «el 12»).
 * Si hay coincidencias, el handler los usa en vez de la heurística de
 * patrón (fix del bug «asiento 60 eligió el 1»).
 */
export function explicitSeatIdsFromTranscript(
  userTranscript: string | undefined,
  availableSeats: { id: string; status: string }[]
): string[] {
  const tr = (userTranscript ?? '').trim().toLowerCase();
  if (!tr) return [];
  const idSet = new Set(availableSeats.filter(s => s.status === 'available').map(s => s.id));
  if (idSet.size === 0) return [];
  const CTX_RE = /(?:asiento|asientos|butaca|butacas|silla|sillas|n[uú]mero|numero|el|los|las)\s*(?:n[uú]mero|#)?\s*(\d{1,3})/gi;
  const found: string[] = [];
  for (const m of tr.matchAll(CTX_RE)) {
    const num = m[1];
    if (num && idSet.has(num) && !found.includes(num)) {
      found.push(num);
    }
  }
  return found.slice(0, 5);
}

function normalizeForCompare(raw: string): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * ¿El transcript nombra la **parada concreta** o solo la ciudad? Si el
 * usuario dijo «moquegua» y Gemini alucinó «Terminal Moquegua»,
 * devolvemos false y el handler degrada a zona para que el flujo pase
 * por TERMINAL_SELECT.
 */
export function userTranscriptNamesThisStop(
  userTranscript: string | undefined,
  stopName: string,
  zoneName: string | null | undefined
): boolean {
  const tr = normalizeForCompare(userTranscript ?? '');
  if (!tr) return false;
  const stopTokens = normalizeForCompare(stopName).split(' ').filter(Boolean);
  const zoneTokens = new Set(
    normalizeForCompare(zoneName ?? '')
      .split(' ')
      .filter(Boolean)
  );
  const distinguishing = stopTokens.filter(t => t.length >= 3 && !zoneTokens.has(t));
  if (distinguishing.length === 0) {
    return stopTokens.some(t => t.length >= 3 && tr.includes(t));
  }
  return distinguishing.some(t => tr.includes(t));
}

export async function ensureCatalogLoadedForVoice(port: KioskBookingPort): Promise<void> {
  if (getKioskCatalogCachedSync()) return;
  await loadKioskCatalog(port);
}

export async function openSeatMapForBusFromList(list: Bus[], index: number): Promise<void> {
  const bus = list[index];
  if (!bus) {
    throw new Error('No hay servicio en ese índice.');
  }
  const leg = useViajeStore.getState().bookingLeg;
  dispatchViaje({ type: 'SELECT_BUS_FOR_LEG', payload: { leg, bus } });
  const ok = await waitUntil(
    () => {
      const st = useViajeStore.getState();
      return st.screen === 'SEAT_SELECTION' && st.seats.some(x => x.status === 'available');
    },
    { intervalMs: 250, maxAttempts: 100 }
  );
  if (!ok) {
    throw new Error('No se cargó el plano de asientos a tiempo.');
  }
  await delay(200);
}

export function busListForCurrentLeg(): Bus[] {
  const st = useViajeStore.getState();
  if (st.originStopId == null || st.destinationStopId == null || !st.date) {
    return [];
  }
  const journeyDate = dateInfoToIsoDate(st.date);
  const returnDateIso =
    st.roundTrip && st.returnDate ? dateInfoToIsoDate(st.returnDate) : undefined;
  const cached = getServiceSearchCachedSync({
    originId: st.originStopId,
    destId: st.destinationStopId,
    journeyDate,
    returnDate: returnDateIso,
  });
  if (!cached) return [];
  return st.bookingLeg === 'return' ? cached.return_trips : cached.outbound;
}

/* ========================================================================== */
/* Handlers                                                                   */
/* ========================================================================== */

type Handler<K extends VoiceAction['type']> = (
  action: Extract<VoiceAction, { type: K }>,
  ctx: VoiceActionHandlerContext
) => Promise<void>;

const handleSetScreen: Handler<'set_screen'> = async (action) => {
  dispatchViaje({ type: 'SET_SCREEN', payload: action.screen });
  await delay(150);
};

const handleSetOrigin: Handler<'set_origin'> = async (action, ctx) => {
  await ensureCatalogLoadedForVoice(ctx.port);
  const strictStop = matchStopNameStrictlyFromCatalog(action.city);
  const parentZone =
    strictStop?.zoneId != null
      ? getKioskCatalogCachedSync()?.location_zones?.find(z => z.id === strictStop.zoneId)
      : undefined;
  /**
   * Solo aceptamos la parada concreta si el usuario **de verdad** dijo
   * el token diferenciador (p. ej. «Terminal», «Centro»). Si Gemini
   * alucinó la parada pero el transcript solo nombra la ciudad,
   * degradamos a match de zona para que el flujo pase por
   * TERMINAL_SELECT y ahí el usuario elija.
   */
  const userNamedStop = userTranscriptNamesThisStop(
    ctx.options?.userTranscript,
    strictStop?.name ?? '',
    parentZone?.city_label || parentZone?.name
  );
  if (strictStop && userNamedStop) {
    if (strictStop.zoneId != null) {
      dispatchViaje({
        type: 'SET_ORIGIN_ZONE',
        payload: { zoneId: strictStop.zoneId, name: strictStop.name },
      });
    }
    dispatchViaje({
      type: 'SET_ORIGIN',
      payload: { name: strictStop.name, stopId: strictStop.stopId },
    });
    ctx.meta.resolvedOriginStopName = strictStop.name;
    return;
  }
  const zone = matchZoneCityFromCatalog(action.city);
  if (zone) {
    dispatchViaje({ type: 'SET_ORIGIN_ZONE', payload: zone });
    /** Zona con una sola parada → auto-fijar para ahorrar una interacción. */
    const cat = getKioskCatalogCachedSync();
    const zoneRecord = cat?.location_zones?.find(z => z.id === zone.zoneId);
    if (zoneRecord && zoneRecord.stops.length === 1) {
      const only = zoneRecord.stops[0]!;
      dispatchViaje({
        type: 'SET_ORIGIN',
        payload: { name: only.name, stopId: only.id },
      });
    }
    return;
  }
  const stop = matchStopNameFromCatalog(action.city);
  if (!stop) {
    throw new Error(`No encontré el origen «${action.city}» en el catálogo (ciudad o terminal).`);
  }
  dispatchViaje({ type: 'SET_ORIGIN', payload: stop });
};

const handleSetDestination: Handler<'set_destination'> = async (action, ctx) => {
  await ensureCatalogLoadedForVoice(ctx.port);
  const strictStop = matchStopNameStrictlyFromCatalog(action.city);
  const parentZone =
    strictStop?.zoneId != null
      ? getKioskCatalogCachedSync()?.location_zones?.find(z => z.id === strictStop.zoneId)
      : undefined;
  const userNamedStop = userTranscriptNamesThisStop(
    ctx.options?.userTranscript,
    strictStop?.name ?? '',
    parentZone?.city_label || parentZone?.name
  );
  if (strictStop && userNamedStop) {
    if (strictStop.zoneId != null) {
      dispatchViaje({
        type: 'SET_DESTINATION_ZONE',
        payload: { zoneId: strictStop.zoneId, name: strictStop.name },
      });
    }
    dispatchViaje({
      type: 'SET_DESTINATION',
      payload: { name: strictStop.name, stopId: strictStop.stopId },
    });
    ctx.meta.resolvedDestinationStopName = strictStop.name;
    return;
  }
  const zone = matchZoneCityFromCatalog(action.city);
  if (zone) {
    dispatchViaje({ type: 'SET_DESTINATION_ZONE', payload: zone });
    const cat = getKioskCatalogCachedSync();
    const zoneRecord = cat?.location_zones?.find(z => z.id === zone.zoneId);
    if (zoneRecord && zoneRecord.stops.length === 1) {
      const only = zoneRecord.stops[0]!;
      dispatchViaje({
        type: 'SET_DESTINATION',
        payload: { name: only.name, stopId: only.id },
      });
    }
    return;
  }
  const stop = matchStopNameFromCatalog(action.city);
  if (!stop) {
    throw new Error(`No encontré el destino «${action.city}» en el catálogo (ciudad o terminal).`);
  }
  dispatchViaje({ type: 'SET_DESTINATION', payload: stop });
};

const handleSetDepartureDate: Handler<'set_departure_date'> = async (action) => {
  const d = formatDateInfoLabel(action.day, action.monthIndex);
  dispatchViaje({ type: 'SET_DATE', payload: d });
};

const handleSetOneWay: Handler<'set_one_way'> = async () => {
  dispatchViaje({ type: 'SET_ROUND_TRIP', payload: false });
};

const handleRunServiceSearch: Handler<'run_service_search'> = async (_action, ctx) => {
  const st = useViajeStore.getState();
  if (
    st.originStopId == null ||
    st.destinationStopId == null ||
    !st.date ||
    (st.roundTrip && !st.returnDate)
  ) {
    throw new Error('Completa origen, destino y fechas antes de buscar.');
  }
  const journeyDate = dateInfoToIsoDate(st.date);
  const returnDateIso =
    st.roundTrip && st.returnDate ? dateInfoToIsoDate(st.returnDate) : undefined;
  await loadServiceSearchCached(ctx.port, {
    originId: st.originStopId,
    destId: st.destinationStopId,
    journeyDate,
    returnDate: returnDateIso,
  });
  dispatchViaje({ type: 'SET_SCREEN', payload: 'BUS_LISTING' });
  await delay(400);

  /** Si Gemini también manda `select_bus_*`, antes omitíamos el match por transcripción y el modelo podía fallar. */
  const willPickBusLater = ctx.orderedActions.some(
    x => x.type === 'select_bus_by_departure_time' || x.type === 'select_bus_by_index'
  );
  if (ctx.options?.userTranscript?.trim()) {
    const hints = parseDepartureTimeCandidatesForVoice(ctx.options.userTranscript, st.date);
    const list = busListForCurrentLeg();
    let matched = false;
    for (const hint of hints) {
      const found = findBusIndexMatchingDeparture(list, hint.hour24, hint.minute);
      if (found) {
        appendMoqiEventLog('voice_auto_bus_time', {
          hour24: hint.hour24,
          minute: hint.minute,
          deltaMinutes: found.deltaMinutes,
        });
        await openSeatMapForBusFromList(list, found.index);
        ctx.meta.autoSelectedBusByUserTimeHint = true;
        ctx.meta.autoSelectedHour24 = hint.hour24;
        ctx.meta.autoSelectedMinute = hint.minute;
        matched = true;
        break;
      }
    }
    if (!matched && hints.length > 0 && list.length > 0 && !willPickBusLater) {
      ctx.meta.userDepartureHintHadNoExactBus = true;
    }
  }
};

const handleSelectBusByIndex: Handler<'select_bus_by_index'> = async (action, ctx) => {
  if (ctx.meta.autoSelectedBusByUserTimeHint && useViajeStore.getState().screen === 'SEAT_SELECTION') {
    appendMoqiEventLog('voice_skip_duplicate_bus_pick', {});
    return;
  }
  const list = busListForCurrentLeg();
  const bus = list[action.index];
  if (!bus) {
    throw new Error(`No hay servicio en el índice ${action.index}. Hay ${list.length} resultados.`);
  }
  await openSeatMapForBusFromList(list, action.index);
};

const handleSelectBusByDepartureTime: Handler<'select_bus_by_departure_time'> = async (action, ctx) => {
  if (ctx.meta.autoSelectedBusByUserTimeHint && useViajeStore.getState().screen === 'SEAT_SELECTION') {
    appendMoqiEventLog('voice_skip_duplicate_bus_pick', {});
    return;
  }
  const list = busListForCurrentLeg();
  const found = findBusIndexMatchingDeparture(list, action.hour24, action.minute);
  if (!found) {
    throw new Error(
      list.length === 0
        ? 'Primero busca horarios en la pantalla o dime origen, destino y fecha.'
        : 'No hay un viaje con esa hora exacta entre los listados; elige un horario en la pantalla.'
    );
  }
  await openSeatMapForBusFromList(list, found.index);
};

const handleSelectFirstAvailableSeats: Handler<'select_first_available_seats'> = async (action, ctx) => {
  const st = useViajeStore.getState();
  /** Si el usuario dijo «asiento 60» y existe libre, honralo en lugar del «primero». */
  const explicit = explicitSeatIdsFromTranscript(ctx.options?.userTranscript, st.seats);
  if (explicit.length > 0) {
    const byId = new Map(st.seats.map(s => [s.id, s] as const));
    dispatchViaje({ type: 'CLEAR_SEATS' });
    for (const id of explicit.slice(0, Math.max(action.count, explicit.length))) {
      const seat = byId.get(id);
      if (seat && seat.status === 'available') {
        dispatchViaje({ type: 'ADD_SEAT', payload: seat });
      }
    }
    ctx.meta.resolvedSeatIds = explicit;
    await delay(200);
    return;
  }
  const avail = st.seats.filter(s => s.status === 'available');
  const n = Math.min(action.count, avail.length, 5);
  for (let i = 0; i < n; i += 1) {
    const seat = avail[i]!;
    dispatchViaje({ type: 'ADD_SEAT', payload: seat });
  }
  await delay(200);
};

const handleSelectSeatsByPreference: Handler<'select_seats_by_preference'> = async (action, ctx) => {
  const st = useViajeStore.getState();
  if (st.screen !== 'SEAT_SELECTION' || st.seats.length === 0) {
    throw new Error('Abre primero el plano de asientos (elige un bus).');
  }
  /** Mismo override: si el usuario nombró un asiento específico y está
   *  libre, lo elegimos directo — no importa si el patrón era ventana/
   *  pasillo/individual. La intención del usuario pesa más que el patrón. */
  const explicit = explicitSeatIdsFromTranscript(ctx.options?.userTranscript, st.seats);
  if (explicit.length > 0) {
    const byId = new Map(st.seats.map(s => [s.id, s] as const));
    dispatchViaje({ type: 'CLEAR_SEATS' });
    for (const id of explicit) {
      const seat = byId.get(id);
      if (seat && seat.status === 'available') {
        dispatchViaje({ type: 'ADD_SEAT', payload: seat });
      }
    }
    ctx.meta.resolvedSeatIds = explicit;
    await delay(200);
    return;
  }
  const bus = st.bookingLeg === 'return' ? st.selectedBusReturn : st.selectedBusOutbound;
  const { selected, allMatching } = pickSeatsByPreference(
    st.seats,
    st.seatMapFloors,
    bus?.layout,
    {
      floor: action.floor,
      count: Math.min(action.count, 5),
      preference: action.preference,
    }
  );
  dispatchViaje({ type: 'CLEAR_SEATS' });
  for (const seat of selected) {
    dispatchViaje({ type: 'ADD_SEAT', payload: seat });
  }
  window.dispatchEvent(
    new CustomEvent(KIOSK_VOICE_SEAT_HINT, {
      detail: { floor: action.floor, seatIds: allMatching.map(s => s.id) },
    })
  );
  await delay(400);
};

const handleConfirmSeatsWithHold: Handler<'confirm_seats_with_hold'> = async () => {
  await confirmOutboundSeatsWithHold();
  await delay(300);
};

const handleSetPassengers: Handler<'set_passengers'> = async (action) => {
  const cfg = useKioskDocumentStore.getState().documentConfig;
  const st = useViajeStore.getState();
  const base = st.passengers;
  if (base.length === 0) {
    throw new Error('No hay pasajeros en el estado; confirma asientos antes.');
  }
  const next: Passenger[] = base.map((p, i) => {
    const fill = action.passengers[i];
    if (!fill) {
      return p;
    }
    return {
      ...p,
      documentType: 'DNI',
      dni: fill.dni.replace(/\D/g, '').slice(0, 8),
      nombre: fill.nombre.trim(),
      apellido: fill.apellido.trim(),
      email: fill.email?.trim() || p.email,
    };
  });
  for (const p of next) {
    if (!isPassengerComplete(p, cfg)) {
      throw new Error('Datos de pasajero incompletos o DNI inválido.');
    }
  }
  dispatchViaje({ type: 'SET_PASSENGERS', payload: next });
};

const handleGoToPayment: Handler<'go_to_payment'> = async () => {
  const st = useViajeStore.getState();
  if (st.outboundHoldId == null || st.timeLeft <= 0) {
    throw new Error('No hay reserva activa o el tiempo expiró.');
  }
  dispatchViaje({ type: 'SET_SCREEN', payload: 'PAYMENT' });
  await delay(200);
};

const handleOpenYapeModal: Handler<'open_yape_modal'> = async () => {
  const st = useViajeStore.getState();
  if (st.screen !== 'PAYMENT') {
    throw new Error('Primero debes estar en la pantalla de pago.');
  }
  window.dispatchEvent(new CustomEvent(KIOSK_VOICE_OPEN_YAPE));
  await delay(200);
};

const handleOpenCardPayment: Handler<'open_card_payment'> = async () => {
  const st = useViajeStore.getState();
  if (st.screen !== 'PAYMENT') {
    throw new Error('Primero debes estar en la pantalla de pago.');
  }
  window.dispatchEvent(new CustomEvent(KIOSK_VOICE_OPEN_CARD));
  await delay(200);
};

const handleHighlightSearchField: Handler<'highlight_search_field'> = async () => {
  /* El resaltado se aplica vía `collectKioskAiHighlightKeys` tras ejecutar todo. */
};

/**
 * Registry mapeando cada `VoiceAction['type']` a su handler. El compilador
 * garantiza que cubrimos todos los miembros de la union (si agregás un
 * tipo nuevo y olvidás el handler, tsc te lo avisa).
 */
type RegistryShape = {
  [K in VoiceAction['type']]: Handler<K>;
};

export const voiceActionHandlerRegistry: RegistryShape = {
  set_screen: handleSetScreen,
  set_origin: handleSetOrigin,
  set_destination: handleSetDestination,
  set_departure_date: handleSetDepartureDate,
  set_one_way: handleSetOneWay,
  run_service_search: handleRunServiceSearch,
  select_bus_by_index: handleSelectBusByIndex,
  select_bus_by_departure_time: handleSelectBusByDepartureTime,
  select_first_available_seats: handleSelectFirstAvailableSeats,
  select_seats_by_preference: handleSelectSeatsByPreference,
  confirm_seats_with_hold: handleConfirmSeatsWithHold,
  set_passengers: handleSetPassengers,
  go_to_payment: handleGoToPayment,
  open_yape_modal: handleOpenYapeModal,
  open_card_payment: handleOpenCardPayment,
  highlight_search_field: handleHighlightSearchField,
};

/** Resuelve el handler de una acción con tipo estrecho. */
export async function dispatchVoiceAction(
  action: VoiceAction,
  ctx: VoiceActionHandlerContext
): Promise<void> {
  const handler = voiceActionHandlerRegistry[action.type] as Handler<typeof action.type>;
  await handler(action as never, ctx);
}
