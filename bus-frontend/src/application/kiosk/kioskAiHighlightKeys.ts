import type { VoiceAction } from '@/src/domain/voice/voicePlanTypes';

/**
 * Claves de UI alineadas con `data-kiosk-ai-key` / hooks `useKioskAiHighlight`.
 * Se rellenan según las acciones que ejecutó el asistente de voz.
 */
export function collectKioskAiHighlightKeys(actions: VoiceAction[]): string[] {
  const keys: string[] = [];
  for (const raw of actions) {
    const a = raw as VoiceAction;
    switch (a.type) {
      case 'set_screen':
        if (a.screen === 'PASSENGER_DATA') {
          keys.push('passenger-trip-summary', 'passenger-form-grid');
        }
        if (a.screen === 'BUS_LISTING') keys.push('screen-bus-listing');
        if (a.screen === 'TERMINAL_SELECT') keys.push('screen-terminal-select');
        if (a.screen === 'SEARCH') keys.push('screen-search');
        if (a.screen === 'SEAT_SELECTION') keys.push('screen-seat-selection');
        if (a.screen === 'PAYMENT') keys.push('screen-payment');
        break;
      case 'set_origin':
        keys.push('search-terminal-summary');
        break;
      case 'set_destination':
        keys.push('search-destination-area');
        break;
      case 'set_departure_date':
        keys.push('search-departure-date');
        break;
      case 'set_one_way':
        break;
      case 'highlight_search_field': {
        const map: Record<string, string> = {
          origin: 'search-terminal-summary',
          destination: 'search-destination-area',
          departure_date: 'search-departure-date',
        };
        const k = map[a.field];
        if (k) keys.push(k);
        break;
      }
      case 'set_passengers':
        a.passengers.forEach((_, i) => {
          keys.push(`passenger-card-${i}`, `passenger-doc-area-${i}`);
        });
        break;
      case 'select_first_available_seats':
      case 'select_seats_by_preference':
        keys.push('seat-map-area');
        break;
      case 'run_service_search':
        keys.push('screen-bus-listing');
        break;
      case 'select_bus_by_index':
      case 'select_bus_by_departure_time':
        keys.push('screen-seat-selection');
        break;
      case 'confirm_seats_with_hold':
        keys.push('passenger-trip-summary', 'passenger-form-grid');
        break;
      case 'go_to_payment':
        keys.push('screen-payment');
        break;
      default:
        break;
    }
  }
  return [...new Set(keys)];
}
