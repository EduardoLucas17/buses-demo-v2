/** Reducer cases del subdominio **Search / Terminal Select**: origen, destino, fechas, ida+vuelta. */
import type {
  DateInfo,
  Screen,
  StopSelectionPayload,
  ViajeState,
  ZoneSelectionPayload,
} from '@/src/domain/booking/types';
import { dateInfoTs } from '@/src/application/viaje/reducerCases/_shared';

export function applySetScreen(state: ViajeState, payload: Screen): ViajeState {
  return { ...state, screen: payload };
}

export function applySetOriginZone(state: ViajeState, payload: ZoneSelectionPayload): ViajeState {
  let destination = state.destination;
  let destinationZoneId = state.destinationZoneId;
  let destinationStopId = state.destinationStopId;
  if (payload.zoneId === state.destinationZoneId) {
    destination = '';
    destinationZoneId = null;
    destinationStopId = null;
  }
  return {
    ...state,
    originZoneId: payload.zoneId,
    origin: payload.name,
    originStopId: null,
    destination,
    destinationZoneId,
    destinationStopId,
  };
}

export function applySetDestinationZone(
  state: ViajeState,
  payload: ZoneSelectionPayload | null
): ViajeState {
  if (!payload) {
    return {
      ...state,
      destinationZoneId: null,
      destination: '',
      destinationStopId: null,
    };
  }
  return {
    ...state,
    destinationZoneId: payload.zoneId,
    destination: payload.name,
    destinationStopId: null,
  };
}

export function applySetOrigin(
  state: ViajeState,
  payload: StopSelectionPayload
): ViajeState {
  if (typeof payload === 'string') {
    return {...state, origin: payload, originStopId: null};
  }
  return {
    ...state,
    origin: payload.name,
    originStopId: payload.stopId ?? null,
  };
}

export function applySetDestination(
  state: ViajeState,
  payload: StopSelectionPayload
): ViajeState {
  if (typeof payload === 'string') {
    return {
      ...state,
      destination: payload,
      destinationStopId: null,
    };
  }
  return {
    ...state,
    destination: payload.name,
    destinationStopId: payload.stopId ?? null,
  };
}

export function applySetDate(state: ViajeState, payload: DateInfo | null): ViajeState {
  if (payload == null) {
    return { ...state, date: null, returnDate: null };
  }
  let returnDate = state.returnDate;
  if (returnDate && dateInfoTs(returnDate) < dateInfoTs(payload)) {
    returnDate = null;
  }
  return { ...state, date: payload, returnDate };
}

export function applySetRoundTrip(state: ViajeState, payload: boolean): ViajeState {
  return {
    ...state,
    roundTrip: payload,
    returnDate: payload ? state.returnDate : null,
  };
}

export function applySetReturnDate(state: ViajeState, payload: DateInfo | null): ViajeState {
  return { ...state, returnDate: payload };
}
