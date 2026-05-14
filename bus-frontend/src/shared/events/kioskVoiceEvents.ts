import type { Screen } from '@/src/domain/booking/types';

/** Reinicio / atrás en el flujo: limpiar contexto Moqi (TTS, panel, transcript) sin acoplar `useViaje` al árbol del asistente. */
export const KIOSK_VOICE_CONTEXT_RESET = 'kiosk-voice-context-reset';

export type KioskVoiceContextResetDetail =
  | { mode: 'full' }
  | { mode: 'nav-back'; from: Screen; to: Screen };

/** Eventos entre el asistente de voz y la pantalla de pago (desacoplados). */
export const KIOSK_VOICE_OPEN_YAPE = 'kiosk-voice-open-yape';
export const KIOSK_VOICE_OPEN_CARD = 'kiosk-voice-open-card';
export const KIOSK_VOICE_PAYMENT_SUCCESS = 'kiosk-voice-payment-success';
export const KIOSK_VOICE_PAYMENT_ERROR = 'kiosk-voice-payment-error';

/** Resaltar asientos en el mapa y opcionalmente cambiar de piso (asistente de voz). */
export const KIOSK_VOICE_SEAT_HINT = 'kiosk-voice-seat-hint';

/** Enfocar el correo de contacto y abrir teclado virtual en la pantalla de pago. */
export const KIOSK_VOICE_REQUEST_EMAIL_FOCUS = 'kiosk-voice-request-email-focus';

/** Locución breve desde la pantalla de pasajeros (mic cerrado; texto ya traducido). */
export const KIOSK_VOICE_PASSENGER_HINT = 'kiosk-voice-passenger-hint';

export type KioskVoicePassengerHintDetail = {
  speech: string;
};

/*
 * FUTURE: si se reactiva el envío de enlace MP por WhatsApp desde el kiosco, exponer de nuevo:
 * export const KIOSK_VOICE_WHATSAPP_MP_LINK_SENT = 'kiosk-voice-whatsapp-mp-link-sent';
 * y escuchar en VoiceRobotAssistant (mensaje voiceAssistant.whatsappMpLinkSent).
 */

export type KioskVoiceSeatHintDetail = {
  floor: number;
  /** Todos los candidatos que encajan (para anillo / scroll); puede ser más que los elegidos. */
  seatIds: string[];
};
