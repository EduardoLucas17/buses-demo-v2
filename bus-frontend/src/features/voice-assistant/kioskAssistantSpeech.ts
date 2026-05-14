import type { VoicePlan } from '@/src/domain/voice/voicePlanTypes';
import type { VoiceExecutionMeta } from '@/src/features/voice-assistant/voiceExecutor';
import {
  getVoiceBusListCountFromStore,
  getVoiceBusListForCurrentLeg,
} from '@/src/features/voice-assistant/buildVoiceContextSnapshot';
import type { TFunction } from 'i18next';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { departureMinutesFromMidnight } from '@/src/features/voice-assistant/voiceBusDepartureMatch';
import {
  formatKioskVoiceClock12h,
  formatKioskVoiceClockFromDepartureString,
} from '@/src/features/voice-assistant/voiceSpeechTimeFormat';
import {
  DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE,
  stylizeAssistantSpeechForProfile,
  type KioskAssistantVoiceProfileId,
} from '@/src/features/voice-assistant/local-tts/voiceProfiles';

/**
 * Suaviza voseo rioplatense típico del modelo → tuteo latino neutral.
 */
function normalizeLatamTuteoForSpeech(text: string): string {
  let t = text;
  const subs: [RegExp, string][] = [
    [/\bcontame\b/gi, 'cuéntame'],
    [/\bdecime\b/gi, 'dime'],
    [/\bquerés\b/gi, 'quieres'],
    [/\bnecesitás\b/gi, 'necesitas'],
    [/\btenés\b/gi, 'tienes'],
    [/\bpodés\b/gi, 'puedes'],
    [/\bvenís\b/gi, 'vienes'],
    [/\bsabés\b/gi, 'sabes'],
    [/\bpensás\b/gi, 'piensas'],
    [/\belegí\b/gi, 'elige'],
    [/\belegila\b/gi, 'elígela'],
    [/mirá/gi, 'mira'],
    [/andá/gi, 've'],
    [/probá/gi, 'prueba'],
    [/tocá/gi, 'toca'],
    [/buscá/gi, 'busca'],
    [/revisá/gi, 'revisa'],
    [/intentá/gi, 'intenta'],
    [/abrí/gi, 'abre'],
    [/cambiá/gi, 'cambia'],
    [/\bpreferís\b/gi, 'prefieres'],
    [/empezá/gi, 'empieza'],
    [/escaneá/gi, 'escanea'],
    [/\bvos\s+/gi, 'tú '],
  ];
  for (const [re, rep] of subs) t = t.replace(re, rep);
  return t;
}

/**
 * Menos pausas largas en el sintetizador: une microfrases con coma si la segunda empieza en minúscula.
 * Rango más amplio que antes (hasta ~120 caracteres) y varias pasadas por frases encadenadas.
 */
function reduceStaccatoPeriods(text: string): string {
  let t = text;
  for (let i = 0; i < 4; i += 1) {
    const next = t.replace(/([^.\n]{2,120})\.\s+([a-záéíóúñ])/g, '$1, $2');
    if (next === t) break;
    t = next;
  }
  return t;
}

/**
 * Comas delante de conjunciones/conectores suelen sonar a «corte» en TTS; al hablar fluyen mejor sin coma.
 * No sustituye todas las comas (listas, incisos, etc. se mantienen).
 */
function softenCommaPausesSpanish(text: string): string {
  let t = text;
  const pairs: [RegExp, string][] = [
    [/, y /g, ' y '],
    [/, o /g, ' o '],
    [/, e /g, ' e '],
    [/, u /g, ' u '],
    [/, ni /g, ' ni '],
    [/, pero /g, ' pero '],
    [/, porque /g, ' porque '],
    [/, entonces /g, ' entonces '],
    [/, así que /g, ' así que '],
    [/, aunque /g, ' aunque '],
    [/, cuando /g, ' cuando '],
    [/, mientras /g, ' mientras '],
    [/, también /g, ' también '],
    [/, además /g, ' además '],
    [/, ya que /g, ' ya que '],
    [/, si /g, ' si '],
  ];
  for (const [re, rep] of pairs) t = t.replace(re, rep);
  return t;
}

/** Punto y coma: pausa intermedia; para voz suena a «parada»; unimos con espacio dentro del mismo bloque. */
function softenSemicolonsForSpeech(text: string): string {
  return text.replace(/;\s*/g, ' ');
}

/** Hora 24 h → palabra usada en «las X de la tarde/noche» (es-PE, salidas nocturnas). */
const SPOKEN_HOUR_19_23: Record<number, string> = {
  19: 'siete',
  20: 'ocho',
  21: 'nueve',
  22: 'diez',
  23: 'once',
};

function parseHour24FromBusClock(dep: string | undefined): number | null {
  if (!dep) return null;
  const m = dep.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  return Number.isFinite(h) && h >= 0 && h <= 23 ? h : null;
}

/**
 * «Siete/ocho/… de la tarde» en viajes de 19:00–23:59 suena a PM; «de la noche» alinea con la hora real del servicio.
 * - Con `hour24Hint` en 19–23: solo corrige esa hora hablada (evita tocar otras menciones en el mismo texto).
 * - Sin pista: corrige solo 21–23 (casos más ambiguos con la mañana).
 */
function normalizeSpanishTardeToNoche(text: string, hour24Hint?: number | null): string {
  let s = text;
  const hoursToFix = new Set<number>();
  if (hour24Hint != null && hour24Hint >= 19 && hour24Hint <= 23) {
    hoursToFix.add(hour24Hint);
  } else {
    hoursToFix.add(21);
    hoursToFix.add(22);
    hoursToFix.add(23);
  }
  for (const h of hoursToFix) {
    const word = SPOKEN_HOUR_19_23[h];
    if (!word) continue;
    const re = new RegExp(`(\\blas\\s+)?${word}\\s+de\\s+la\\s+tarde\\b`, 'gi');
    s = s.replace(re, (_m, las?: string) => {
      const prefix = las && /\blas\b/i.test(las) ? 'las ' : '';
      return `${prefix}${word} de la noche`;
    });
  }
  return s;
}

/**
 * Limpia el texto del modelo para locución: quita marcado tipo markdown y ruido que suena mal en TTS.
 */
/** Evita duplicar el anexo de «cuántos servicios en pantalla» si el modelo ya lo dijo. */
function messageAlreadyAnnouncesServiceCount(msg: string): boolean {
  const m = msg.toLowerCase();
  if (/\b\d+\s*(servicios?|buses?|horarios?|opciones?|salidas?)\b/i.test(m)) return true;
  if (/\b(un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(servicios?|buses?|horarios?)\b/i.test(m)) return true;
  if (m.includes('servicios') && (m.includes('pantalla') || m.includes('salen'))) return true;
  return false;
}

export type KioskSpeechPrepOptions = {
  /** Hora 24 h del viaje o de `select_bus_by_departure_time` para alinear «de la tarde» → «de la noche» en español. */
  hour24Hint?: number | null;
  profileId?: KioskAssistantVoiceProfileId;
};

function collapseInnerWhitespace(paragraph: string): string {
  return paragraph.replace(/\s+/g, ' ').trim();
}

/**
 * Meses: Gemini a veces completa mal las abreviaturas que le pasamos en el
 * contexto («23 ABR» → TTS «abrel» en vez de «abril»; «5 SET» → «set» mal
 * pronunciado). Solo parcheamos las cadenas **incorrectas** y las formas
 * truncadas ambiguas; no tocamos "abrí", "abre" ni otras palabras válidas.
 */
const MONTH_SPOKEN_FIXES: readonly [RegExp, string][] = [
  [/\babrel\b\.?/gi, 'abril'],          // typo observado en el log real
  [/\bsetiembre\b/gi, 'septiembre'],    // la forma peruana a la otra
  [/\b(\d{1,2}\s+de\s+)set\b\.?/gi, '$1septiembre'], // «5 de set» → septiembre
  [/\b(\d{1,2}\s+de\s+)sep\b\.?/gi, '$1septiembre'],
  [/\b(\d{1,2}\s+de\s+)sept\b\.?/gi, '$1septiembre'],
  [/\b(\d{1,2}\s+de\s+)ene\b\.?/gi, '$1enero'],
  [/\b(\d{1,2}\s+de\s+)feb\b\.?/gi, '$1febrero'],
  [/\b(\d{1,2}\s+de\s+)mar\b\.?/gi, '$1marzo'],
  [/\b(\d{1,2}\s+de\s+)abr\b\.?/gi, '$1abril'],
  [/\b(\d{1,2}\s+de\s+)may\b\.?/gi, '$1mayo'],
  [/\b(\d{1,2}\s+de\s+)jun\b\.?/gi, '$1junio'],
  [/\b(\d{1,2}\s+de\s+)jul\b\.?/gi, '$1julio'],
  [/\b(\d{1,2}\s+de\s+)ago\b\.?/gi, '$1agosto'],
  [/\b(\d{1,2}\s+de\s+)oct\b\.?/gi, '$1octubre'],
  [/\b(\d{1,2}\s+de\s+)nov\b\.?/gi, '$1noviembre'],
  [/\b(\d{1,2}\s+de\s+)dic\b\.?/gi, '$1diciembre'],
];

function fixMonthNamesForSpeech(text: string): string {
  let out = text;
  for (const [re, repl] of MONTH_SPOKEN_FIXES) {
    out = out.replace(re, repl);
  }
  return out;
}

export function prepareKioskAssistantSpeechText(raw: string, opts?: KioskSpeechPrepOptions): string {
  let s = raw.trim();
  if (!s) return '';
  s = s.replace(/\*\*?/g, '');
  s = s.replace(/^\s*[-*•]\s+/gm, '');
  s = s.replace(/[{}"`]/g, '');
  s = normalizeLatamTuteoForSpeech(s);
  s = fixMonthNamesForSpeech(s);
  s = normalizeSpanishTardeToNoche(s, opts?.hour24Hint);
  /** Párrafos reales (punto aparte): se procesan aparte para no perder pausas entre bloques. */
  const paragraphs = s.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const processed = paragraphs.map(block => {
    let p = block.replace(/\n/g, ' ');
    p = softenCommaPausesSpanish(p);
    p = softenSemicolonsForSpeech(p);
    p = reduceStaccatoPeriods(p);
    return collapseInnerWhitespace(p);
  });
  s = processed.join('\n\n');
  return stylizeAssistantSpeechForProfile(
    s.trim(),
    opts?.profileId ?? DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE
  );
}

/** Hora de referencia para post-proceso de TTS (misma vuelta de voz que `plan`). */
function resolveHour24SpeechHint(plan: VoicePlan, execMeta?: VoiceExecutionMeta | null): number | null {
  const autoH = execMeta?.autoSelectedHour24;
  if (autoH != null && autoH >= 19 && autoH <= 23) return autoH;
  const tp = plan.actions.find(a => a.type === 'select_bus_by_departure_time');
  if (tp && tp.type === 'select_bus_by_departure_time') {
    return tp.hour24 >= 19 && tp.hour24 <= 23 ? tp.hour24 : null;
  }
  const st = useViajeStore.getState();
  const bus = st.bookingLeg === 'return' ? st.selectedBusReturn : st.selectedBusOutbound;
  const h = parseHour24FromBusClock(bus?.departureTime);
  if (h != null && h >= 19 && h <= 23) return h;
  return null;
}

function busTimeAnnounceForVoice(
  timePick: { hour24: number; minute: number } | undefined,
  t: TFunction,
  speechLang: string
): string | null {
  const st = useViajeStore.getState();
  const bus = st.bookingLeg === 'return' ? st.selectedBusReturn : st.selectedBusOutbound;
  if (!bus?.departureTime) return null;
  const spoken = formatKioskVoiceClockFromDepartureString(bus.departureTime, speechLang);
  if (!spoken) return null;
  if (timePick) {
    const bm = departureMinutesFromMidnight(bus);
    if (bm == null) return null;
    const target = timePick.hour24 * 60 + timePick.minute;
    const delta = Math.abs(bm - target);
    if (delta > 3) return null;
    return t('voiceAssistant.openedBusExactTimeAnnounce', { time: spoken });
  }
  return t('voiceAssistant.openedBusByIndexAnnounce', { time: spoken });
}

/**
 * Tras ejecutar acciones: asegura narración cuando hubo búsqueda de servicios (el modelo no ve el resultado hasta después).
 */
export function finalizeAssistantSpokenMessage(
  plan: VoicePlan,
  t: TFunction,
  execMeta?: VoiceExecutionMeta | null,
  insertedDefaultToday?: boolean,
  implicitDepartureTime?: { hour24: number; minute: number } | null,
  speechLang = 'es',
  profileId: KioskAssistantVoiceProfileId = DEFAULT_KIOSK_ASSISTANT_VOICE_PROFILE
): string {
  const st = useViajeStore.getState();
  const screen = st.screen;
  const hourHint = resolveHour24SpeechHint(plan, execMeta);
  const prep = (text: string) => prepareKioskAssistantSpeechText(text, {
    hour24Hint: hourHint,
    profileId,
  });
  const ranSearch = plan.actions.some(a => a.type === 'run_service_search');

  if (insertedDefaultToday && screen === 'SEARCH' && !ranSearch) {
    if (implicitDepartureTime) {
      const clock = formatKioskVoiceClock12h(
        implicitDepartureTime.hour24,
        implicitDepartureTime.minute,
        speechLang
      );
      const h24 =
        implicitDepartureTime.hour24 >= 19 && implicitDepartureTime.hour24 <= 23
          ? implicitDepartureTime.hour24
          : hourHint;
      return prepareKioskAssistantSpeechText(
        t('voiceAssistant.voiceDefaultDateTodayWithTimeSpeak', { time: clock }),
        {
          hour24Hint: h24 ?? undefined,
          profileId,
        }
      );
    }
    return prep(t('voiceAssistant.voiceDefaultDateTodaySpeak'));
  }

  /** Tras confirmar asientos el store ya está en pasajeros; el `message` del plan suele quedar desfasado (sigue pidiendo confirmar en plano). */
  const confirmedSeatsHoldThisTurn = plan.actions.some(a => a.type === 'confirm_seats_with_hold');
  if (confirmedSeatsHoldThisTurn && screen === 'PASSENGER_DATA') {
    const raw = Math.max(st.passengers.length, st.outboundSelectedSeats.length);
    const n = raw > 0 ? raw : 1;
    const line =
      n <= 1
        ? t('voiceAssistant.passengerVoice.afterSeatSingle')
        : t('voiceAssistant.passengerVoice.afterSeatMulti', { count: n });
    return prep(line);
  }

  const pickedBus =
    plan.actions.some(
      a => a.type === 'select_bus_by_departure_time' || a.type === 'select_bus_by_index'
    ) || Boolean(execMeta?.autoSelectedBusByUserTimeHint);

  /** Ya en plano: solo pista de asientos (sin repetir hora del bus; suena redundante y alarga el TTS). */
  if (screen === 'SEAT_SELECTION' && pickedBus) {
    const seatLine = t('voiceAssistant.seatMapAfterBusPick');
    return prepareKioskAssistantSpeechText(seatLine, {
      hour24Hint: hourHint,
      profileId,
    });
  }

  let msg = prep(plan.message);

  /**
   * Apertura del modal de pago: override con instrucción deterministas para
   * Yape o tarjeta. Antes Gemini a veces decía cosas raras («ya te abrí el
   * modal»), ahora siempre sale el mismo copy claro.
   */
  const openedYapeModal = plan.actions.some(a => a.type === 'open_yape_modal');
  const openedCardPayment = plan.actions.some(a => a.type === 'open_card_payment');
  if (openedYapeModal) {
    msg = prep(
      'Abro Yape. Ingresa tu número de celular y el código de verificación, y toca Continuar.'
    );
  } else if (openedCardPayment) {
    msg = prep('Abro el pago con tarjeta. Completa los datos en la ventana.');
  }

  /**
   * Override de frase en `PAYMENT` cuando Rumi tiene que ofrecer los métodos:
   * Gemini a veces pregunta «¿Yape o tarjeta?» seco (suena impaciente). El
   * usuario pidió tono de opción presentada, no pregunta binaria. Aplica solo
   * cuando NO estamos abriendo el modal todavía — ahí ya manda el copy
   * determinista de arriba.
   */
  /** Incluye el signo de apertura «¿» y posibles comas previas para que el
   *  reemplazo no deje basura («¿ahora…»). */
  const payMethodQuestionRe = /[¿?]?\s*\byape\s*o\s*tarjeta\b\??[!?.]*/i;
  if (
    screen === 'PAYMENT' &&
    !openedYapeModal &&
    !openedCardPayment &&
    payMethodQuestionRe.test(msg)
  ) {
    msg = prep(
      msg
        .replace(payMethodQuestionRe, 'ahora escoge tu método de pago, tenemos Yape y tarjeta.')
        .replace(/\s+([,.])/g, '$1')
    );
  }

  /**
   * Fallback contextual por pantalla: si el plan no trae acciones y Gemini
   * tira la respuesta genérica «no entiendo, a qué ciudad quieres ir», la
   * reemplazamos por una pregunta del paso actual. El prompt ya tiene la
   * regla pero Gemini a veces la ignora; esto es cinturón + tirantes.
   */
  const askingCityGenericRe =
    /a\s+(cu[aá]l|qu[eé])\s+ciudad\b|¿(?:a\s+)?qu[eé]\s+ciudad\b/i;
  const notUnderstandingRe = /\bno\s+(entend[ií]|entiendo|comprendo)\b/i;
  const noMeaningfulActions =
    plan.actions.length === 0 ||
    plan.actions.every(a => a.type === 'highlight_search_field');
  if (
    noMeaningfulActions &&
    askingCityGenericRe.test(msg) &&
    screen !== 'WELCOME' &&
    screen !== 'SEARCH'
  ) {
    const screenHints: Record<string, string> = {
      TERMINAL_SELECT:
        'No te escuché bien. Toca la parada que quieres en la lista, o dime el nombre del paradero.',
      BUS_LISTING:
        'No te escuché bien. ¿A qué hora quieres salir? Puedes decir la hora o tocar un bus de la lista.',
      SEAT_SELECTION:
        'No te escuché bien. Dime el número de asiento que quieres, o toca uno en el plano.',
      PASSENGER_DATA:
        'No te escuché bien. Escanea el DNI por la parte de atrás con el lector del kiosco.',
      PAYMENT:
        'No te escuché bien. Escoge tu método de pago: Yape o tarjeta.',
    };
    const hint = screenHints[screen];
    if (hint) {
      msg = prep(hint);
    }
  } else if (
    noMeaningfulActions &&
    notUnderstandingRe.test(msg) &&
    screen !== 'WELCOME' &&
    screen !== 'SEARCH'
  ) {
    /** Gemini dijo «no entiendo» sin pedir ciudad — igual le damos un hint por pantalla. */
    const screenHints: Record<string, string> = {
      TERMINAL_SELECT:
        'No te escuché bien. Dime el nombre del paradero de destino o tócalo en pantalla.',
      BUS_LISTING:
        'No te escuché bien. Dime la hora de salida o toca un bus en la lista.',
      SEAT_SELECTION:
        'No te escuché bien. Dime el número de asiento o tócalo en el plano.',
      PASSENGER_DATA:
        'No te escuché bien. Escanea el DNI por el reverso con el lector del kiosco.',
      PAYMENT: 'No te escuché bien. Escoge Yape o tarjeta para continuar.',
    };
    const hint = screenHints[screen];
    if (hint) {
      msg = prep(hint);
    }
  }

  /**
   * Asiento recién seleccionado sin hold todavía: reemplazamos el mensaje por
   * una confirmación concreta que **nombra el asiento** («Marqué el 12, ¿lo
   * confirmo?»). Antes Rumi decía «seleccionando el asiento individual,
   * confirma para continuar» sin decir cuál; el usuario no sabía si era el
   * que quería.
   */
  const pickedSeatsThisTurn = plan.actions.some(
    a => a.type === 'select_seats_by_preference' || a.type === 'select_first_available_seats'
  );
  const confirmedHoldThisTurn = plan.actions.some(a => a.type === 'confirm_seats_with_hold');
  if (screen === 'SEAT_SELECTION' && pickedSeatsThisTurn && !confirmedHoldThisTurn) {
    const ids = st.selectedSeats.map(s => String(s.id).trim()).filter(Boolean);
    if (ids.length === 1) {
      msg = prep(`Ya, marqué el asiento ${ids[0]}. ¿Lo confirmo?`);
    } else if (ids.length > 1) {
      const head = ids.slice(0, -1).join(', ');
      const tail = ids[ids.length - 1];
      msg = prep(`Ya, marqué los asientos ${head} y ${tail}. ¿Los confirmo?`);
    }
  }

  /**
   * Override determinista: si el executor resolvió una parada concreta pero
   * el `message` del modelo insiste en pedirle al usuario que la elija
   * («seleccione el terminal», «elige la parada»), lo reemplazamos por una
   * confirmación. Pasa cuando Gemini genera el mensaje antes de saber que su
   * propia acción ya dejó `destinationStopId` en el store.
   */
  const pleadingStopRe =
    /\b(seleccion[ae]?|elig[ea]|escog[ea]|indic[ae])\b[^.?!]{0,80}\b(terminal|parada|paradero|destino|origen|salida|llegada)\b/i;
  const resolvedDest = execMeta?.resolvedDestinationStopName;
  const resolvedOrig = execMeta?.resolvedOriginStopName;
  if ((resolvedDest || resolvedOrig) && pleadingStopRe.test(msg)) {
    const parts: string[] = [];
    if (resolvedDest) parts.push(`destino ${resolvedDest}`);
    if (resolvedOrig) parts.push(`salida desde ${resolvedOrig}`);
    const ack = parts.length > 0 ? `Ya, ${parts.join(' y ')}.` : 'Ya, terminal fijado.';
    msg = prep(ack);
  }

  /**
   * Confirmación en `TERMINAL_SELECT` cuando llegamos con destino + fecha
   * seteados en el mismo turno pero la zona tiene varias paradas o todavía
   * falta que el usuario elija una. En ese caso Rumi debe decir
   * «Listo, viaje a <destino>, para <fecha>. Si está bien, pulsa Iniciar
   * Viaje; si quieres cambiar algo, dímelo» en vez de repetir «elige la
   * terminal». El mensaje del modelo («Viaje a Tacna para hoy, elige la
   * terminal en pantalla») queda neutralizado en favor de un copy claro.
   *
   * Solo aplica si NO resolvimos una parada concreta (ahí el override de
   * arriba ya funcionó) y si el turno actual incluye `set_destination` +
   * `set_departure_date` + `set_screen TERMINAL_SELECT`.
   */
  const dateSetThisTurn = plan.actions.some(a => a.type === 'set_departure_date');
  const destSetThisTurn = plan.actions.some(a => a.type === 'set_destination');
  const switchedToTerminalSelect = plan.actions.some(
    a => a.type === 'set_screen' && a.screen === 'TERMINAL_SELECT'
  );
  /** La confirmación requiere que TODAS las paradas estén resueltas en el
   *  store + fecha — si falta la parada de destino (zona con varias, o el
   *  usuario aún no la tocó), no mentimos con «pulsa Iniciar Viaje». */
  const tripReadyToDispatch =
    st.originStopId != null && st.destinationStopId != null && st.date != null;
  if (
    !resolvedDest &&
    !resolvedOrig &&
    screen === 'TERMINAL_SELECT' &&
    destSetThisTurn &&
    dateSetThisTurn &&
    switchedToTerminalSelect &&
    tripReadyToDispatch
  ) {
    const destName = (st.destination || '').trim();
    const dateLabel = st.date ? `${st.date.day} de ${st.date.month}`.toLowerCase() : '';
    const when = dateLabel ? ` para el ${dateLabel}` : '';
    const destPart = destName ? `Viaje a ${destName}` : 'Viaje armado';
    const ack =
      `${destPart}${when}. Si está bien pulsa Iniciar Viaje, y si quieres cambiar algo, dímelo.`;
    msg = prep(ack);
  }

  if (ranSearch) {
    const n = getVoiceBusListCountFromStore();
    if (n > 0) {
      if (screen === 'BUS_LISTING' && execMeta?.userDepartureHintHadNoExactBus) {
        const noMatch = prep(t('voiceAssistant.departureNoExactMatchSpeak'));
        msg = msg ? `${noMatch} ${msg}` : noMatch;
      }
      if (!messageAlreadyAnnouncesServiceCount(msg)) {
        const extra = t('voiceAssistant.busesFoundAnnounce', { count: n });
        msg = msg ? `${msg} ${extra}` : extra;
      }

      /**
       * Recomendación concreta cuando hay múltiples buses: el kiosco
       * decide por el bus más barato (criterio objetivo y transparente),
       * con desempate por hora más temprana. Rumi dice «te recomiendo el
       * de las 9:30 con <company>» para que el usuario tenga un punto
       * de partida en vez de mirar la lista sin pista.
       *
       * No se recomienda si ya abrimos un bus por hora exacta (entonces
       * ya sabe cuál eligió) ni si hay un solo bus (obvio).
       */
      const alreadyPickedBus =
        Boolean(execMeta?.autoSelectedBusByUserTimeHint) ||
        plan.actions.some(
          a =>
            a.type === 'select_bus_by_index' ||
            a.type === 'select_bus_by_departure_time'
        );
      if (n > 1 && !alreadyPickedBus) {
        const list = getVoiceBusListForCurrentLeg();
        if (list.length > 1) {
          const best = [...list]
            .map((bus, index) => ({ bus, index }))
            .sort((a, b) => {
              const priceA =
                a.bus.price?.standard ??
                a.bus.price?.premium ??
                Number.POSITIVE_INFINITY;
              const priceB =
                b.bus.price?.standard ??
                b.bus.price?.premium ??
                Number.POSITIVE_INFINITY;
              if (priceA !== priceB) return priceA - priceB;
              return (a.bus.departureTime ?? '').localeCompare(b.bus.departureTime ?? '');
            })[0];
          if (best) {
            const time = (best.bus.departureTime ?? '').trim();
            const company = (best.bus.company ?? '').trim();
            const price =
              best.bus.price?.standard ?? best.bus.price?.premium ?? null;
            const parts: string[] = [];
            if (time) parts.push(`el de las ${time}`);
            if (company) parts.push(`con ${company}`);
            if (price != null) parts.push(`por ${Math.round(price)} soles`);
            if (parts.length > 0) {
              const rec = prep(
                `Te recomiendo ${parts.join(', ')}. Si quieres otro, tócalo en la lista o dime la hora.`
              );
              msg = msg ? `${msg} ${rec}` : rec;
            }
          }
        }
      }
    } else if (!msg) {
      msg = prep(t('voiceAssistant.noBusesFoundAnnounce'));
    }
  }

  const timePick = plan.actions.find(a => a.type === 'select_bus_by_departure_time');
  if (timePick && timePick.type === 'select_bus_by_departure_time') {
    const ann = busTimeAnnounceForVoice(timePick, t, speechLang);
    if (ann) {
      msg = msg ? `${msg} ${ann}` : ann;
    }
  }

  return prep(msg);
}
