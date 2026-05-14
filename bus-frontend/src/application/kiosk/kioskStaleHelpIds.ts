/** IDs estables para `data-kiosk-stale-help` / resaltado heurístico (capa A). */
export const STALE_HELP_IDS = {
  searchDestination: 'stale-help-search-destination',
  terminalOriginStop: 'stale-help-terminal-origin-stop',
  terminalDestStop: 'stale-help-terminal-dest-stop',
  terminalDepartureDate: 'stale-help-terminal-departure-date',
  terminalReturnDate: 'stale-help-terminal-return-date',
  busListingList: 'stale-help-bus-list',
  seatMap: 'stale-help-seat-map',
  passengerForm: 'stale-help-passenger-form',
  paymentContact: 'stale-help-payment-contact',
  ticketDoc: 'stale-help-ticket-doc',
} as const;

export type StaleHelpTargetId = (typeof STALE_HELP_IDS)[keyof typeof STALE_HELP_IDS];
