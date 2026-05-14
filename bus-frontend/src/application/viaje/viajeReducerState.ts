import type { ViajeState } from '@/src/domain/booking/types';

export const initialViajeState: ViajeState = {
  screen: 'WELCOME',
  origin: '',
  destination: '',
  originZoneId: null,
  destinationZoneId: null,
  originStopId: null,
  destinationStopId: null,
  date: null,
  roundTrip: false,
  returnDate: null,
  bookingLeg: 'outbound',
  selectedBusOutbound: null,
  selectedBusReturn: null,
  seats: [],
  seatMapFloors: null,
  seatMapMalla: null,
  selectedSeats: [],
  outboundSelectedSeats: [],
  returnSelectedSeats: [],
  passengers: [],
  outboundHoldId: null,
  returnHoldId: null,
  paymentSuccess: false,
  timeLeft: 300,
};

/** Segundos iniciales de la reserva en pantalla de pago (barra de tiempo). */
export const PAYMENT_TIMER_INITIAL_SECONDS = initialViajeState.timeLeft;
