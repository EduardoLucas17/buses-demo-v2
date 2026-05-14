/** Reducer cases del subdominio **Seats**: plano, bus seleccionado, selección y commit. */
import type { BookingLeg, Bus, Passenger, Seat, ViajeState } from '@/src/domain/booking/types';
import { maxSelectableSeats } from '@/src/application/viaje/reducerCases/_shared';

export function applySetSeats(state: ViajeState, payload: Seat[]): ViajeState {
  return { ...state, seats: payload, seatMapFloors: null, seatMapMalla: null };
}

export function applySetSeatMap(
  state: ViajeState,
  payload: {
    seats: Seat[];
    seatMapFloors: ViajeState['seatMapFloors'];
    seatMapMalla: ViajeState['seatMapMalla'];
  }
): ViajeState {
  return {
    ...state,
    seats: payload.seats,
    seatMapFloors: payload.seatMapFloors,
    seatMapMalla: payload.seatMapMalla,
  };
}

export function applySelectBusForLeg(
  state: ViajeState,
  payload: { leg: BookingLeg; bus: Bus }
): ViajeState {
  const { leg, bus } = payload;
  return {
    ...state,
    bookingLeg: leg,
    seats: [],
    seatMapFloors: null,
    seatMapMalla: null,
    selectedSeats: [],
    screen: 'SEAT_SELECTION',
    ...(leg === 'outbound'
      ? { selectedBusOutbound: bus, selectedBusReturn: null }
      : { selectedBusReturn: bus }),
  };
}

export function applyCommitOutboundSeatSelection(state: ViajeState): ViajeState {
  const picked = state.selectedSeats;
  if (picked.length === 0) return state;

  const passengers: Passenger[] = picked.map(s => ({
    outboundSeatId: s.id,
    returnSeatId: null,
    documentType: 'DNI',
    dni: '',
    nombre: '',
    apellido: '',
  }));

  if (!state.roundTrip) {
    return {
      ...state,
      outboundSelectedSeats: picked,
      returnSelectedSeats: [],
      passengers,
      seats: [],
      seatMapFloors: null,
      seatMapMalla: null,
      selectedSeats: [],
      screen: 'PASSENGER_DATA',
    };
  }

  return {
    ...state,
    outboundSelectedSeats: picked,
    passengers,
    seats: [],
    seatMapFloors: null,
    seatMapMalla: null,
    selectedSeats: [],
    bookingLeg: 'return',
    /** Vuelta siempre elige servicio aparte (puede otro horario/coche si el de ida está lleno). */
    selectedBusReturn: null,
    screen: 'BUS_LISTING',
  };
}

export function applyCommitReturnSeatSelection(state: ViajeState): ViajeState {
  const ret = state.selectedSeats;
  if (ret.length === 0 || ret.length !== state.passengers.length) return state;

  const newPassengers = state.passengers.map((p, i) => ({
    ...p,
    returnSeatId: ret[i]!.id,
  }));

  return {
    ...state,
    returnSelectedSeats: ret,
    passengers: newPassengers,
    seats: [],
    seatMapFloors: null,
    seatMapMalla: null,
    selectedSeats: [],
    screen: 'PASSENGER_DATA',
  };
}

export function applyAddSeat(state: ViajeState, seat: Seat): ViajeState {
  const cap = maxSelectableSeats(state);
  if (state.selectedSeats.length >= cap) return state;

  const selectedSeat: Seat = { ...seat, status: 'selected' };
  const newSeats = state.seats.map(s =>
    s.id === seat.id ? { ...s, status: 'selected' as const } : s
  );
  const newSelected = [...state.selectedSeats, selectedSeat];

  if (state.bookingLeg === 'return') {
    const newPassengers = state.passengers.map((p, i) => ({
      ...p,
      returnSeatId: newSelected[i] ? newSelected[i]!.id : null,
    }));
    return {
      ...state,
      seats: newSeats,
      selectedSeats: newSelected,
      passengers: newPassengers,
    };
  }

  const newPassengers: Passenger[] = newSelected.map(s => ({
    outboundSeatId: s.id,
    returnSeatId: null,
    documentType: 'DNI',
    dni: '',
    nombre: '',
    apellido: '',
  }));

  return {
    ...state,
    seats: newSeats,
    selectedSeats: newSelected,
    passengers: newPassengers,
  };
}

export function applyRemoveSeat(state: ViajeState, seatId: string): ViajeState {
  const newSeats = state.seats.map(s =>
    s.id === seatId ? { ...s, status: 'available' as const } : s
  );
  const newSelected = state.selectedSeats.filter(s => s.id !== seatId);

  if (state.bookingLeg === 'return') {
    const newPassengers = state.passengers.map((p, i) => ({
      ...p,
      returnSeatId: newSelected[i] ? newSelected[i]!.id : null,
    }));
    return {
      ...state,
      seats: newSeats,
      selectedSeats: newSelected,
      passengers: newPassengers,
    };
  }

  const newPassengers = newSelected.map(s => {
    const existing = state.passengers.find(p => p.outboundSeatId === s.id);
    return existing || {
      outboundSeatId: s.id,
      returnSeatId: null,
      documentType: 'DNI',
      dni: '',
      nombre: '',
      apellido: '',
    };
  });

  return {
    ...state,
    seats: newSeats,
    selectedSeats: newSelected,
    passengers: newPassengers,
  };
}

export function applyClearSeats(state: ViajeState): ViajeState {
  const newSeats = state.seats.map(s =>
    s.status === 'selected' ? { ...s, status: 'available' as const } : s
  );
  return {
    ...state,
    seats: newSeats,
    selectedSeats: [],
    passengers: [],
  };
}
