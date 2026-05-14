/**
 * Escalación empática cuando Rumi no logra entender al usuario.
 *
 * Mantiene un contador en memoria de «strikes» consecutivos (transcript vacío,
 * repetición del mismo mensaje, etc.) y devuelve mensajes cada vez más
 * directos — del suave «no te escuché» al operacional «usa el teclado» — en
 * lugar de repetir siempre la misma frase y sonar robótico.
 *
 * En el primer strike, si se provee el ``screen`` actual del kiosk, devuelve
 * un mensaje contextualizado a la pantalla (ej. «Dime el número de asiento»
 * en SEAT_SELECTION). A partir del segundo strike escala a los mensajes
 * genéricos.
 *
 * El caller debe:
 *  - Llamar a `resetSpeakUpCounter()` cuando la pipeline SÍ entendió algo
 *    útil (turno resuelto por Gemini o por un intent local exitoso).
 *  - Llamar a `pickSpeakUpMessage(kind, screen?)` para tomar la siguiente
 *    variante.
 */

import type { Screen } from '@/src/domain/booking/types';

const SPEAK_UP_LIMIT = 4;
let strikeCount = 0;

export type SpeakUpKind = 'empty' | 'repeat';

const EMPTY_VARIANTS: readonly string[] = [
  'Perdón, no te escuché bien. ¿Lo repites, por favor?',
  'Disculpa, acércate un poquito al micrófono, así te escucho mejor.',
  'Todavía no te entendí, háblame un poco más fuerte o más cerca del mic.',
  'Mira, mejor escríbelo aquí abajo en el teclado, lo leo igual.',
];

const REPEAT_VARIANTS: readonly string[] = [
  'Disculpa, creo que no te escuché bien. ¿Me lo dices despacio?',
  'Perdón, acércate un poquito al micrófono y repítemelo, por favor.',
  'No logro captarte. Prueba hablar más fuerte, o más cerca del mic.',
  'Si te cuesta, usa el teclado de abajo para escribirme y seguimos.',
];

/** Primer strike contextualizado por pantalla (cuando aplica). */
const CONTEXT_HINTS: Partial<Record<Screen, string>> = {
  TERMINAL_SELECT:
    'No te escuché bien. Dime el nombre del paradero o tócalo en pantalla.',
  BUS_LISTING:
    'No te escuché bien. ¿A qué hora quieres salir? Puedes decir la hora o tocar un bus.',
  SEAT_SELECTION:
    'No te escuché bien. Dime el número de asiento que quieres, o tócalo en el plano.',
  PASSENGER_DATA:
    'No te escuché bien. Escanea el DNI por el reverso con el lector del kiosco.',
  PAYMENT:
    'No te escuché bien. Escoge tu método de pago: Yape o tarjeta.',
};

export function pickSpeakUpMessage(kind: SpeakUpKind, screen?: Screen): string {
  strikeCount = Math.min(strikeCount + 1, SPEAK_UP_LIMIT);
  const idx = Math.min(strikeCount - 1, SPEAK_UP_LIMIT - 1);

  // Strike 1: contextualizado por pantalla si hay hint para ella.
  if (idx === 0 && screen) {
    const hint = CONTEXT_HINTS[screen];
    if (hint) return hint;
  }

  // Strikes 2-4: escalación genérica (como antes).
  const pool = kind === 'repeat' ? REPEAT_VARIANTS : EMPTY_VARIANTS;
  return pool[idx] ?? pool[pool.length - 1]!;
}

/** Llamar después de un turno exitoso (Rumi contestó con datos útiles). */
export function resetSpeakUpCounter(): void {
  strikeCount = 0;
}

/** Util para tests / debugging. */
export function getSpeakUpStrikeCount(): number {
  return strikeCount;
}
