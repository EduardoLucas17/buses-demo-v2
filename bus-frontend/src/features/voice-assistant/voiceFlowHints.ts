import type { TFunction } from 'i18next';
import type { Screen } from '@/src/domain/booking/types';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { isValidPaymentEmail } from '@/src/domain/booking/paymentContactValidation';
import { getVoiceBusListCountFromStore } from '@/src/features/voice-assistant/buildVoiceContextSnapshot';
import { paymentTripTotalPen } from '@/src/features/payment/paymentTripTotal';

/**
 * Una sola pista breve según pantalla y datos reales (plantillas i18n), sin párrafos fijos largos por pantalla.
 */
export function composeFlowVoiceHint(screen: Screen, t: TFunction): string | null {
  const s = useViajeStore.getState();

  switch (screen) {
    case 'WELCOME':
      return null;
    case 'TERMINAL_SELECT': {
      if (!s.date) return t('voiceAssistant.flowHint.searchMissingDate');
      if (s.roundTrip && !s.returnDate) return t('voiceAssistant.flowHint.searchMissingReturnDate');
      return t('voiceAssistant.flowHint.terminalSelectStops');
    }
    case 'SEARCH': {
      const o = (s.origin ?? '').trim();
      const d = (s.destination ?? '').trim();
      if (s.originZoneId == null || !o) {
        return t('voiceAssistant.flowHint.searchMissingOriginCity');
      }
      if (s.destinationZoneId == null || !d) {
        return t('voiceAssistant.flowHint.searchMissingDestinationCity');
      }
      return t('voiceAssistant.flowHint.searchReadyPickTerminals', { origin: o, destination: d });
    }
    case 'BUS_LISTING': {
      const n = getVoiceBusListCountFromStore();
      if (n <= 0) return t('voiceAssistant.flowHint.busListingNoResults');
      const destination = (s.destination ?? '').trim();
      if (destination) {
        return t('voiceAssistant.flowHint.busListingPickFriendly', {
          count: n,
          destination,
        });
      }
      return t('voiceAssistant.flowHint.busListingPickFriendlyNoDestination', { count: n });
    }
    case 'SEAT_SELECTION':
      return t('voiceAssistant.flowHint.seatSelection');
    case 'PASSENGER_DATA': {
      const raw = Math.max(s.passengers.length, s.outboundSelectedSeats.length);
      const n = raw > 0 ? raw : 1;
      if (n <= 1) return t('voiceAssistant.flowHint.passengerDataSingle');
      return t('voiceAssistant.flowHint.passengerDataMulti', { count: n });
    }
    case 'PAYMENT': {
      const email = (s.passengers[0]?.email ?? '').trim();
      if (!isValidPaymentEmail(email)) {
        return t('voiceAssistant.flowHint.paymentNeedEmail');
      }
      const total = paymentTripTotalPen(s.passengers, s.outboundSelectedSeats, s.returnSelectedSeats);
      return t('voiceAssistant.flowHint.paymentReadySummary', {
        origin: s.origin ?? '',
        destination: s.destination ?? '',
        total: total.toFixed(2),
      });
    }
    case 'TICKET_LOOKUP':
      return t('voiceAssistant.flowHint.ticketLookupReopen');
    default:
      return null;
  }
}
