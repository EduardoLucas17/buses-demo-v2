import { dispatchViaje } from '@/src/application/viaje/viajeStore';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';
import { getKioskCatalogCachedSync } from '@/src/application/kiosk/kioskCatalogCache';
import { formatDateInfoLabel } from '@/src/domain/booking/dateInfo';
import type { VoiceAction, VoicePlan } from '@/src/domain/voice/voicePlanTypes';
import { parseDepartureTimeHintForVoice } from '@/src/features/voice-assistant/voiceUserDepartureTime';
import { collectKioskAiHighlightKeys } from '@/src/application/kiosk/kioskAiHighlightKeys';
import { useKioskAiHighlightStore } from '@/src/application/kiosk/kioskAiHighlightStore';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import { appendMoqiEventLog } from '@/src/features/voice-assistant/voiceMoqiLog';
import { aiHighlight } from '@/src/application/kiosk/aiHighlightStore';
import { delay } from '@/src/features/voice-assistant/voiceWait';
import {
  dispatchVoiceAction,
  ensureCatalogLoadedForVoice,
  type VoiceExecutionMeta,
  type VoiceExecutionOptions,
} from '@/src/features/voice-assistant/voiceActionHandlers';

export type { VoiceExecutionMeta, VoiceExecutionOptions };

/**
 * Señal que persiste entre invocaciones de ``executeVoiceActions``.
 * Cuando ``handleRunServiceSearch`` auto-abre un bus (time hint match),
 * el componente principal la lee para evitar que el auto-submit dispare
 * ``pickSpeakUpMessage('empty')`` con transcript vacío.
 */
let _lastRunAutoOpenedBus = false;

/** El último ``executeVoiceActions`` auto-abrió un bus por hora. */
export function didLastRunAutoOpenBus(): boolean {
  return _lastRunAutoOpenedBus;
}

/** Consumir / resetear la señal. */
export function consumeLastRunAutoOpenBus(): boolean {
  const v = _lastRunAutoOpenedBus;
  _lastRunAutoOpenedBus = false;
  return v;
}

const VOICE_SETUP_BEFORE_SEARCH_TYPES = new Set([
  'set_origin',
  'set_destination',
  'set_departure_date',
  'set_one_way',
]);

/**
 * - Sin `run_service_search`: `set_screen SEARCH` al final (evita pantalla de búsqueda vacía).
 * - Con `run_service_search`: todas las `run_service_search` se ejecutan **después** del último
 *   `set_origin` / `set_destination` / `set_departure_date` / `set_one_way` del mismo plan, aunque
 *   el JSON venga con la búsqueda primero (evita «Completa origen, destino y fechas…»).
 * - Con búsqueda en el turno se omite navegar a `SEARCH` (el listado abre solo).
 */
function reorderVoiceActionsForKiosk(actions: VoiceAction[]): VoiceAction[] {
  const runs = actions.filter(a => a.type === 'run_service_search');
  const nonRuns = actions.filter(a => a.type !== 'run_service_search');

  if (runs.length === 0) {
    const searchScreens = nonRuns.filter(a => a.type === 'set_screen' && a.screen === 'SEARCH');
    const inner = nonRuns.filter(a => !(a.type === 'set_screen' && a.screen === 'SEARCH'));
    return [...inner, ...searchScreens];
  }

  let insertAfter = 0;
  for (let i = 0; i < nonRuns.length; i++) {
    if (VOICE_SETUP_BEFORE_SEARCH_TYPES.has(nonRuns[i]!.type)) {
      insertAfter = i + 1;
    }
  }
  const merged = [...nonRuns.slice(0, insertAfter), ...runs, ...nonRuns.slice(insertAfter)];
  return merged.filter(a => !(a.type === 'set_screen' && a.screen === 'SEARCH'));
}

function planHasDepartureDate(plan: VoicePlan): boolean {
  return plan.actions.some(a => a.type === 'set_departure_date');
}

/**
 * Si al ejecutar el plan van a quedar origen + destino + fecha listos, inyecta
 * `run_service_search` al final aunque Gemini no la haya mandado. Esto evita
 * el loop: usuario eligió terminal → Rumi solo «confirma» sin disparar la
 * búsqueda y se queda estancado en TERMINAL_SELECT.
 *
 * Predice el estado POST-DISPATCH: si el plan trae `set_destination` con un
 * nombre que matchea el catálogo (aunque sea solo la zona), consideramos que
 * el destino quedará resuelto — idéntico criterio al que usa el executor. La
 * lógica antigua miraba solo el store antes del turno, por eso perdía el caso
 * «el mismo turno cierra la terna».
 */
function ensureRunServiceSearchIfTripComplete(plan: VoicePlan): VoicePlan {
  if (plan.actions.some(a => a.type === 'run_service_search')) return plan;

  const st = useViajeStore.getState();
  /** Pantalla donde tiene sentido disparar la búsqueda. */
  if (st.screen !== 'TERMINAL_SELECT' && st.screen !== 'SEARCH' && st.screen !== 'WELCOME') {
    return plan;
  }

  const cat = getKioskCatalogCachedSync();
  const actionCityWillBeStop = (city: string): boolean => {
    if (!cat) {
      /** Sin catálogo en cache: trust optimista. Si el executor no puede
       *  resolver el nombre, la acción siguiente lanza y run_service_search
       *  queda huérfana — aceptable (peor es no dispararla nunca). */
      return Boolean((city || '').trim());
    }
    const norm = (city || '').trim().toLowerCase();
    if (!norm) return false;
    for (const z of cat.location_zones ?? []) {
      if (z.stops.some(s => s.name.toLowerCase() === norm)) return true;
      if (
        z.stops.length === 1 &&
        (z.city_label || z.name).toLowerCase() === norm
      ) {
        return true;
      }
      if (z.stops.length === 1 && norm.includes((z.city_label || z.name).toLowerCase())) {
        return true;
      }
    }
    return false;
  };

  /** ¿Habrá origen resuelto después del plan? */
  const planSetOriginActions = plan.actions.filter(a => a.type === 'set_origin');
  const willHaveOrigin =
    st.originStopId != null || planSetOriginActions.some(a => actionCityWillBeStop(a.city));

  /** ¿Habrá destino resuelto después del plan? */
  const planSetDestActions = plan.actions.filter(a => a.type === 'set_destination');
  const willHaveDest =
    st.destinationStopId != null || planSetDestActions.some(a => actionCityWillBeStop(a.city));

  /** ¿Habrá fecha de ida? (plan la setea o store ya la tenía). */
  const willHaveDate =
    st.date != null || plan.actions.some(a => a.type === 'set_departure_date');

  if (!willHaveOrigin || !willHaveDest || !willHaveDate) {
    return plan;
  }

  return { ...plan, actions: [...plan.actions, { type: 'run_service_search' }] };
}

/** Inserta `set_departure_date` hoy antes de `run_service_search`, o justo después del último `set_destination` / `set_origin`. */
function insertDepartureDateToday(plan: VoicePlan): VoicePlan {
  const d = new Date();
  const patch: VoiceAction = {
    type: 'set_departure_date',
    day: d.getDate(),
    monthIndex: d.getMonth(),
  };
  const actions = [...plan.actions];
  const runIdx = actions.findIndex(a => a.type === 'run_service_search');
  if (runIdx >= 0) {
    actions.splice(runIdx, 0, patch);
    return { ...plan, actions };
  }
  let i = actions.map(a => a.type).lastIndexOf('set_destination');
  if (i >= 0) {
    actions.splice(i + 1, 0, patch);
    return { ...plan, actions };
  }
  i = actions.map(a => a.type).lastIndexOf('set_origin');
  if (i >= 0) {
    actions.splice(i + 1, 0, patch);
    return { ...plan, actions };
  }
  actions.push(patch);
  return { ...plan, actions };
}

export type ImplicitDateAugmentResult = {
  plan: VoicePlan;
  /** Se insertó `set_departure_date` hoy en el plan (voz sin fecha u «hoy» + búsqueda). */
  insertedDefaultToday: boolean;
  /** Hora en la frase sin día explícito (ej. «9 pm») → se asume hoy a esa hora para voz y auto-match tras buscar. */
  implicitDepartureTime?: { hour24: number; minute: number };
};

/**
 * Fecha de ida por defecto **hoy** (reloj local del kiosco) cuando falta en el plan:
 * - Origen y destino en el mismo turno sin `set_departure_date` → listo para «Buscar» / siguiente paso.
 * - O el usuario dice «hoy» y hay `run_service_search` sin fecha (Gemini la omitió).
 */
export function augmentVoicePlanImplicitDepartureDate(
  plan: VoicePlan,
  userText: string
): ImplicitDateAugmentResult {
  const hadDate = planHasDepartureDate(plan);
  const st = useViajeStore.getState();
  let insertedDefaultToday = false;
  let implicitDepartureTime: { hour24: number; minute: number } | undefined;
  let nextPlan = plan;

  /** Ciudad/origen: acción de voz, parada ya elegida, o ciudad de zona ya fijada (tótem / SEARCH). */
  const hasOrigin =
    plan.actions.some(a => a.type === 'set_origin') ||
    st.originStopId != null ||
    st.originZoneId != null ||
    (st.origin ?? '').trim() !== '';
  const hasDest = plan.actions.some(a => a.type === 'set_destination');
  const hasRun = plan.actions.some(a => a.type === 'run_service_search');
  const saidToday = /\b(hoy|el\s+d[ií]a\s+de\s+hoy|para\s+hoy|d[ií]a\s+de\s+hoy)\b/i.test(
    userText.trim()
  );
  const mentionedOtherTravelDay = /\b(mañana|pasado\s+mañana|pasado|pr[oó]ximo|siguiente)\b/i.test(
    userText.trim()
  );
  const shouldDefaultToday =
    !hadDate && ((hasOrigin && hasDest && !mentionedOtherTravelDay) || (saidToday && hasRun));

  if (shouldDefaultToday) {
    const travelDateForHint = formatDateInfoLabel(new Date().getDate(), new Date().getMonth());
    implicitDepartureTime =
      parseDepartureTimeHintForVoice(userText.trim(), travelDateForHint) ?? undefined;
    nextPlan = insertDepartureDateToday(plan);
    insertedDefaultToday = true;
  }

  /**
   * Siempre (no solo cuando insertamos fecha hoy): si al ejecutar el plan van
   * a quedar origen + destino + fecha listos, agregamos `run_service_search`.
   * Antes la llamábamos solo dentro del branch «insertar hoy», y se escapaba
   * el caso clásico: usuario ya en TERMINAL_SELECT con fecha+origen listos
   * solo elige parada destino, y Gemini se queda sin disparar la búsqueda.
   */
  nextPlan = ensureRunServiceSearchIfTripComplete(nextPlan);

  return {
    plan: nextPlan,
    insertedDefaultToday,
    ...(implicitDepartureTime ? { implicitDepartureTime } : {}),
  };
}

/**
 * Antes de armar contexto para Gemini: deja pre-cargado todo lo que el
 * kiosco ya sabe del tótem — **zona + parada** de origen + **fecha = hoy** —
 * sin esperar a que `TerminalSelect` se monte. Así, cuando Moqi / Rumi
 * es invocado desde WELCOME o SEARCH, el snapshot ya muestra `originStopId`
 * y `date` poblados; Gemini deja de pedir esos datos que están en pantalla.
 */
export async function preflightKioskDefaultOriginForVoice(
  port: KioskBookingPort
): Promise<void> {
  await ensureCatalogLoadedForVoice(port);
  const cat = getKioskCatalogCachedSync();
  const def = cat?.default_origin;

  /** 1) Zona de origen si falta. */
  if (def?.id && useViajeStore.getState().originZoneId == null) {
    const zid = cat?.default_origin_zone_id;
    const zone = zid != null ? cat?.location_zones?.find(z => z.id === zid) : undefined;
    if (zone) {
      const name = (zone.city_label || zone.name).trim();
      if (name) {
        dispatchViaje({
          type: 'SET_ORIGIN_ZONE',
          payload: { zoneId: zone.id, name },
        });
      }
    }
  }

  /**
   * 2) Parada de origen: `default_origin.id` en el catálogo **es** el stopId.
   *    Solo la fijamos si la parada pertenece a la zona ya cargada (o si la
   *    zona aún no se pudo resolver — mejor eso que nada). Idempotente: no
   *    sobrescribe una parada distinta elegida por el usuario.
   */
  if (def?.id && def.name?.trim() && useViajeStore.getState().originStopId == null) {
    const stNow = useViajeStore.getState();
    const zone = stNow.originZoneId != null
      ? cat?.location_zones?.find(z => z.id === stNow.originZoneId)
      : undefined;
    const stopExists = zone?.stops.some(s => s.id === def.id) ?? true;
    if (stopExists) {
      dispatchViaje({
        type: 'SET_ORIGIN',
        payload: { name: def.name.trim(), stopId: def.id },
      });
    }
  }

  /**
   * 3) Fecha de ida por defecto = **hoy**. Antes, al entrar desde WELCOME la
   *    primera vez, `state.date` era null y Gemini veía el viaje incompleto;
   *    terminaba inventando "2 de mayo" o similar. Ahora el valor arranca en
   *    la fecha calendario real del tótem.
   */
  if (useViajeStore.getState().date == null) {
    const now = new Date();
    dispatchViaje({
      type: 'SET_DATE',
      payload: formatDateInfoLabel(now.getDate(), now.getMonth()),
    });
  }
}

/**
 * Quita `confirm_seats_with_hold` cuando el mismo plan también contiene
 * `select_first_available_seats` o `select_seats_by_preference`. El LLM
 * a veces encadena selección + confirmación en un turno aunque el
 * usuario solo haya dicho "dame ese bus" (o similar): NO debe pasar
 * directo a passenger data sin que el usuario vea el asiento elegido y
 * confirme explícitamente.
 *
 * El prompt ya pide al LLM no encadenar (regla "REGLA DE SELECCIÓN DE
 * ASIENTO") pero ponemos guarda dura por si el LLM la ignora.
 */
function stripUnconfirmedSeatHold(actions: VoiceAction[]): VoiceAction[] {
  const hasSelectSeat = actions.some(
    a => a.type === 'select_first_available_seats'
      || a.type === 'select_seats_by_preference'
  );
  const hasConfirm = actions.some(a => a.type === 'confirm_seats_with_hold');
  if (!hasSelectSeat || !hasConfirm) return actions;
  return actions.filter(a => a.type !== 'confirm_seats_with_hold');
}

/**
 * Mapping action.type → fieldKey lógico para el AI agentic UI.
 * Solo las actions que "tocan un field" del formulario aparecen acá;
 * las actions auxiliares (set_screen, run_service_search, etc) no
 * disparan glow/strip.
 */
const ACTION_TO_FIELD: Partial<Record<VoiceAction['type'], string>> = {
  set_origin: 'origin',
  set_destination: 'destination',
  set_departure_date: 'date',
  select_bus_by_index: 'bus',
  select_bus_by_departure_time: 'bus',
  select_first_available_seats: 'seats',
  select_seats_by_preference: 'seats',
  set_passengers: 'passengers',
};

function actionToFieldKey(action: VoiceAction): string | undefined {
  return ACTION_TO_FIELD[action.type];
}

function actionValuePreview(action: VoiceAction): string {
  // Best-effort string corto para mostrar en AiStatusStrip.
  const a = action as VoiceAction & Record<string, unknown>;
  if (typeof a.city === 'string') return a.city;
  if (typeof a.date === 'string') return a.date;
  if (typeof a.email === 'string') return a.email;
  if (typeof a.cellphone === 'string') return a.cellphone;
  if (typeof a.dni === 'string') return a.dni;
  if (typeof a.count === 'number') return String(a.count);
  return '';
}

const AI_GLOW_PRE_DELAY_MS = 300;
const AI_GLOW_POST_DELAY_MS = 150;

export async function executeVoiceActions(
  actions: VoiceAction[],
  options?: VoiceExecutionOptions
): Promise<VoiceExecutionMeta> {
  const port = kioskPortAsync();
  const guarded = stripUnconfirmedSeatHold(actions);
  const ordered = reorderVoiceActionsForKiosk(guarded);
  const execMeta: VoiceExecutionMeta = {};

  for (const a of ordered) {
    appendMoqiEventLog('voice_action', { type: a.type });

    // AI agentic UI: emit `filling-field` antes del dispatch para
    // que el TravelingGlow se posicione encima del field. Pequeño
    // breathing room (300ms) para que el usuario vea el glow ANTES
    // de que el valor cambie. Después del dispatch emit
    // `completed-field` para mostrar check verde.
    const fieldKey = actionToFieldKey(a);
    if (fieldKey) {
      aiHighlight.setState({
        kind: 'filling-field',
        fieldKey,
        valuePreview: actionValuePreview(a),
      });
      await delay(AI_GLOW_PRE_DELAY_MS);
    }

    await dispatchVoiceAction(a, {
      port,
      options,
      orderedActions: ordered,
      meta: execMeta,
    });

    if (fieldKey) {
      aiHighlight.setState({ kind: 'completed-field', fieldKey });
      await delay(AI_GLOW_POST_DELAY_MS);
    }
  }

  /** Señal para que el componente principal sepa que el bus se
   *  auto-abrió y no dispare el mensaje "no te escuché" con
   *  transcript vacío en el siguiente ciclo de auto-submit. */
  if (execMeta.autoSelectedBusByUserTimeHint) {
    _lastRunAutoOpenedBus = true;
  }

  const highlightKeys = collectKioskAiHighlightKeys(ordered);
  if (highlightKeys.length > 0) {
    useKioskAiHighlightStore.getState().flash(highlightKeys);
  }
  return execMeta;
}
