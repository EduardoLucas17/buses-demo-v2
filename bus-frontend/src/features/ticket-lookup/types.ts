export type TicketLookupView = 'search' | 'result' | 'notfound';

export interface TicketInfo {
  dni: string;
  passengerName: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  departureDate: string;
  seatNumber: string;
  seatType: string;
  busCompany: string;
  busPlate: string;
  gate: string;
  duration: string;
  status: 'confirmed' | 'used' | 'pending';
}
