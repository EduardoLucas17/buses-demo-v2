import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Mic, Send, Square, X } from 'lucide-react';
import WavingRobot, { type RobotMood } from '@/src/features/voice-assistant/WavingRobot';
import { buildVoiceContextSnapshot } from '@/src/features/voice-assistant/buildVoiceContextSnapshot';
import {
  augmentVoicePlanImplicitDepartureDate,
  consumeLastRunAutoOpenBus,
  executeVoiceActions,
  preflightKioskDefaultOriginForVoice,
} from '@/src/features/voice-assistant/voiceExecutor';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';
import { planVoiceTurn } from '@/src/features/voice-assistant/voiceGeminiPlanner';
import {
  useVoiceSpeechRecognition,
  type VoiceRecStatus,
} from '@/src/features/voice-assistant/useVoiceSpeechRecognition';
import {
  KIOSK_VOICE_CONTEXT_RESET,
  KIOSK_VOICE_PAYMENT_ERROR,
  KIOSK_VOICE_PAYMENT_SUCCESS,
  KIOSK_VOICE_PASSENGER_HINT,
  KIOSK_VOICE_REQUEST_EMAIL_FOCUS,
  type KioskVoiceContextResetDetail,
  type KioskVoicePassengerHintDetail,
} from '@/src/shared/events/kioskVoiceEvents';
import { useLocalTts } from '@/src/features/voice-assistant/local-tts';
import { scheduleResumeMicAfterAssistantTts } from '@/src/features/voice-assistant/scheduleResumeMicAfterAssistantTts';
import { finalizeAssistantSpokenMessage } from '@/src/features/voice-assistant/kioskAssistantSpeech';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { useViajeCommands } from '@/src/application/viaje/useViaje';
import type { Screen } from '@/src/domain/booking/types';
import { isValidPaymentEmail } from '@/src/domain/booking/paymentContactValidation';
import {
  isKioskAssistantTtsSpeaking,
  resetKioskAssistantVoiceLock,
  subscribeKioskAssistantTtsSpeaking,
} from '@/src/features/voice-assistant/local-tts';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { useKioskUiStore } from '@/src/application/kiosk/kioskUiStore';
import { useKioskAiHighlightStore } from '@/src/application/kiosk/kioskAiHighlightStore';
import { useKioskVoiceSessionStore } from '@/src/application/kiosk/kioskVoiceSessionStore';
import { composeFlowVoiceHint } from '@/src/features/voice-assistant/voiceFlowHints';
import {
  pickSpeakUpMessage,
  resetSpeakUpCounter,
} from '@/src/features/voice-assistant/moqiSpeakUpEscalation';
import { paymentTripTotalPen } from '@/src/features/payment/paymentTripTotal';
import { appendMoqiEventLog, appendMoqiUserLog } from '@/src/features/voice-assistant/voiceMoqiLog';
import {
  getAssistantVoiceLocale,
  type KioskAssistantVoiceProfileId,
} from '@/src/features/voice-assistant/local-tts/voiceProfiles';
import { getKioskCatalogCachedSync } from '@/src/application/kiosk/kioskCatalogCache';
import {
  clearMoqiPanelSnapshot,
  loadMoqiPanelSnapshot,
  saveMoqiPanelSnapshot,
  snapshotHasRestorableContent,
} from '@/src/features/voice-assistant/moqiPanelSnapshot';
import { useVoiceRobotDrag } from '@/src/features/voice-assistant/hooks/useVoiceRobotDrag';
import { useVoiceWelcomeIdleReset } from '@/src/features/voice-assistant/hooks/useVoiceWelcomeIdleReset';
import { useMoqiBubbleTailCenterX } from '@/src/features/voice-assistant/hooks/useMoqiBubbleTailCenterX';
import { useMoqiBusyRotation } from '@/src/features/voice-assistant/hooks/useMoqiBusyRotation';
import { useKioskVoiceProfilePreference } from '@/src/features/voice-assistant/hooks/useKioskVoiceProfilePreference';

/** Welcome: sin voz automática. Tras este tiempo sin tocar la pantalla → RESET silencioso (vuelta al inicio). */
const WELCOME_SILENT_IDLE_RESET_MS = 130_000;

/** Misma distancia al borde inferior en botón cerrado y panel abierto (el robot no “salta”). */
const ANCHOR_BOTTOM =
  'bottom-[max(6.5rem,env(safe-area-inset-bottom))]';

/** Un poco más hacia el centro que el borde (antes `right-4`). */
const ANCHOR_RIGHT = 'right-7';

/** Sube el robot cuando el dock del teclado virtual está visible (no tapa el teclado). */
const KEYBOARD_LIFT =
  '-translate-y-[min(20vh,27rem)] sm:-translate-y-[min(93.75vh,38rem)]';

/** Una sola escala: antes float/panel distintos hacían “crecer” el robot y mover la cabeza al abrir. */
const ROBOT_SCALE = 0.82;

/** Coincide con las clases `border-x-*` / `border-t-*` del triángulo bajo el globo de texto (pensamiento). */
const MOQI_BUBBLE_TAIL_BORDER_PX = 11;

/** Pantalla de DNI/datos: no reabrir mic ni escuchar en automático (escaneo físico + menos eco). */
function voiceMicAllowedForCurrentScreen(): boolean {
  return useViajeStore.getState().screen !== 'PASSENGER_DATA';
}

/**
 * Tras un cambio de pantalla, esperamos unos ms: si el usuario navega seguido, solo suena la pista
 * de la pantalla donde quedó (evita encolar varias locuciones y suena menos «a los tirones»).
 */
const FLOW_HINT_DEBOUNCE_MS = 200;
const FLOW_HINT_FIRST_FROM_WELCOME_MS = 95;

/** Tras `listening` → `idle` (fin de sesión Web Speech), espera antes de enviar al pipeline automáticamente. */
const VOICE_AUTORUN_AFTER_LISTEN_MS = 1_000;

/** Pide repetir el último mensaje de Moqi sin pasar por Gemini (frases cortas y claras). */
function isRepeatLastMessageIntent(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  if (s.length < 4 || s.length > 96) return false;
  if (/^rep[ií]teme\s*$/i.test(s)) return true;
  if (/^repite(\s+por favor)?\s*$/i.test(s)) return true;
  if (/^otra vez(\s+por favor)?\s*$/i.test(s)) return true;
  if (/^lo que dijiste(\s+por favor)?\s*$/i.test(s)) return true;
  if (/^qué dijiste(\s+por favor)?\s*$/i.test(s)) return true;
  if (/^dime otra vez\s*$/i.test(s)) return true;
  if (/^rep[ií]teme\s+lo que (dijiste|dec[ií]as)\s*$/i.test(s)) return true;
  if (/^rep[ií]teme\s+eso\s*$/i.test(s)) return true;
  return false;
}

/** Mensaje inicial del globo al abrir Moqi según la pantalla del flujo (asientos, datos, pago, etc.). */
function getMoqiOpenBubbleLine(screen: Screen, t: TFunction): string {
  if (screen === 'WELCOME') {
    const co = getKioskCatalogCachedSync()?.default_origin;
    const terminal = (co?.city_label || co?.name || '').trim();
    return terminal
      ? t('voiceAssistant.voiceProfilePreview.sellerPeFromTerminal', { origin: terminal })
      : t('voiceAssistant.voiceProfilePreview.sellerPe');
  }
  const flow = composeFlowVoiceHint(screen, t);
  return flow ?? t('voiceAssistant.flowHint.genericReopen');
}

export default function VoiceRobotAssistant() {
  const { t, i18n } = useTranslation();
  const reducedMotion = usePrefersReducedMotion();
  const keyboardLift = useKioskUiStore(s => s.virtualKeyboardOpen);
  const liftClass = keyboardLift ? KEYBOARD_LIFT : 'translate-y-0';
  const liftMotion = reducedMotion ? '' : 'transition-transform duration-300 ease-out';
  const screen = useViajeStore(s => s.screen);
  const paymentSuccess = useViajeStore(s => s.paymentSuccess);
  const setVoiceSessionRecognition = useKioskVoiceSessionStore(s => s.setRecognitionStatus);
  const setVoiceSessionPanelOpen = useKioskVoiceSessionStore(s => s.setPanelOpen);
  const setVoiceSessionMoqiSpeaking = useKioskVoiceSessionStore(s => s.setMoqiSpeaking);
  const [open, setOpen] = useState(false);
  const {
    placementRef,
    manualPlacement,
    beginRobotDragFromPointer,
    handleRobotPlacementPointerMove,
    endRobotDragPointer,
    suppressRobotClickRef,
  } = useVoiceRobotDrag({ screen, open, keyboardLift });
  /** Columna del panel abierto (Moqi + globo): para medir y alinear la cola del globo al robot. */
  const openMoqiPanelRef = useRef<HTMLDivElement>(null);
  const moqiBubbleCardRef = useRef<HTMLDivElement>(null);
  const moqiRobotAnchorRef = useRef<HTMLSpanElement>(null);
  /**
   * Centro horizontal del triángulo bajo el globo (pensamiento), en px desde la izquierda del globo.
   * Se calcula para que apunte al centro del robot según tamaño real del texto/globo.
   */
  const openRef = useRef(open);
  const busyRef = useRef(false);
  /**
   * Ref al `restartIdleTimer` devuelto por `useVoiceWelcomeIdleReset`
   * (asignada más abajo). Permite que los listeners que se declaran
   * antes del hook referencien la función sin lío de orden de hooks —
   * el ref siempre apunta al último valor al momento de disparar.
   */
  const restartIdleTimerRef = useRef<() => void>(() => {});
  const recStatusRef = useRef<VoiceRecStatus>('idle');
  const [busy, setBusy] = useState(false);
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const lastMessageRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burstMood, setBurstMood] = useState<RobotMood | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const combinedRef = useRef('');
  const manualTranscriptRef = useRef('');
  /** Evita enviar al reconocimiento si el usuario pulsó cancelar. */
  const skipAutoRunRef = useRef(false);
  /** Temporizador del envío automático tras dejar de escuchar (se cancela si vuelve a `listening`). */
  const autoVoiceSubmitTimerRef = useRef<number | null>(null);
  /** Pausamos el dictado mientras suena el TTS de Moqi (evita transcribir el altavoz). */
  const pausedRecognitionForAssistantTtsRef = useRef(false);
  /** TTS terminó pero `busy` seguía true: reanudar el mic cuando el pipeline libere. */
  const pendingResumeMicAfterBusyRef = useRef(false);
  /** Tras el saludo inicial: abrir el micrófono solo cuando termine la locución. */
  const pendingAutoStartMicAfterGreetingRef = useRef(false);
  const hasKeyRef = useRef(false);
  const isSupportedRef = useRef(false);
  const [assistantTtsSpeakingUi, setAssistantTtsSpeakingUi] = useState(false);
  /** Tras saludo inicial o respuesta IA: no repetir «Moqi» en cada turno (contexto para Gemini). */
  const moqiIntroducedRef = useRef(false);
  /** Tras una respuesta con voz del asistente, reabrir el mic si el usuario no estaba escuchando cuando sonó el TTS. */
  const reopenMicAfterAssistantRef = useRef(false);
  /** Texto que escribes a mano (o que rellena el micrófono mientras escucha). */
  const [manualTranscript, setManualTranscript] = useState('');
  const [voiceProfileId, setVoiceProfileId] = useKioskVoiceProfilePreference();

  const scheduleBurst = useCallback((next: RobotMood, ms: number) => {
    if (burstTimerRef.current) {
      window.clearTimeout(burstTimerRef.current);
    }
    setBurstMood(next);
    burstTimerRef.current = window.setTimeout(() => {
      setBurstMood(null);
      burstTimerRef.current = null;
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    };
  }, []);

  useEffect(() => {
    lastMessageRef.current = lastMessage;
  }, [lastMessage]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const ttsLang = useMemo(
    () => getAssistantVoiceLocale(voiceProfileId, i18n.language),
    [i18n.language, voiceProfileId]
  );
  const { cancel, speakAssistant, prime, flushPendingAssistantSpeech } = useLocalTts();
  const { handleReset } = useViajeCommands();
  /**
   * La key de Gemini ahora vive en el backend (`rapitech.gemini.api_key`).
   * El cliente no puede ni debe saber si está configurada — si falta,
   * el primer turno falla con `UserError` de Odoo y el catch de abajo
   * muestra el mensaje. `hasKey` queda siempre `true` para no deshabilitar
   * la UI por una variable de build que ya no existe.
   */
  const hasKey = true;
  hasKeyRef.current = hasKey;

  const {
    status,
    combined,
    recognitionError,
    start,
    stop,
    stopDiscardInterimForAssistantTts,
    resumeListeningAfterAssistantTts,
    discardRecognitionSession,
    isSupported,
  } = useVoiceSpeechRecognition(i18n.language);
  isSupportedRef.current = isSupported;

  const beginListening = useCallback(() => {
    reopenMicAfterAssistantRef.current = false;
    skipAutoRunRef.current = false;
    setError(null);
    start();
  }, [start]);

  const beginListeningIfScreenAllowsMic = useCallback(() => {
    if (!voiceMicAllowedForCurrentScreen()) return;
    beginListening();
  }, [beginListening]);

  const resumeListeningAfterAssistantTtsIfAllowed = useCallback(() => {
    if (!voiceMicAllowedForCurrentScreen()) return;
    resumeListeningAfterAssistantTts();
  }, [resumeListeningAfterAssistantTts]);

  useEffect(() => {
    recStatusRef.current = status;
  }, [status]);

  /** Al cerrar el turno de dictado, el textarea debe reflejar el texto final (`??` no cae de '' a combined). */
  const prevRecStatusForIdleFlush = useRef<VoiceRecStatus>(status);
  useEffect(() => {
    const prev = prevRecStatusForIdleFlush.current;
    prevRecStatusForIdleFlush.current = status;
    if (prev === 'listening' && status === 'idle') {
      setManualTranscript(combined);
    }
  }, [status, combined]);

  /**
   * Pistas automáticas al cambiar pantalla: si el usuario tiene el mic activo, no encolamos TTS
   * (el audio de Moqi disparaba `stopDiscardInterimForAssistantTts` y cortaba la escucha).
   */
  const speakAssistantUnlessUserListening = useCallback(
    (text: string) => {
      if (recStatusRef.current === 'listening') return;
      if (combinedRef.current.trim() !== '') return;
      if (manualTranscriptRef.current.trim() !== '') return;
      speakAssistant(text, ttsLang, voiceProfileId);
    },
    [speakAssistant, ttsLang, voiceProfileId]
  );

  useEffect(() => {
    return subscribeKioskAssistantTtsSpeaking(speaking => {
      setAssistantTtsSpeakingUi(speaking);

      if (speaking) {
        if (recStatusRef.current === 'listening') {
          reopenMicAfterAssistantRef.current = false;
          pendingResumeMicAfterBusyRef.current = false;
          pausedRecognitionForAssistantTtsRef.current = true;
          pendingAutoStartMicAfterGreetingRef.current = false;
          stopDiscardInterimForAssistantTts();
        }
      } else {
        if (pausedRecognitionForAssistantTtsRef.current) {
          if (!openRef.current) {
            pausedRecognitionForAssistantTtsRef.current = false;
            pendingResumeMicAfterBusyRef.current = false;
          } else if (busyRef.current) {
            pendingResumeMicAfterBusyRef.current = true;
          } else {
            pausedRecognitionForAssistantTtsRef.current = false;
            scheduleResumeMicAfterAssistantTts(() => {
              if (!openRef.current || busyRef.current) return;
              resumeListeningAfterAssistantTtsIfAllowed();
            });
          }
        }
        if (pendingAutoStartMicAfterGreetingRef.current) {
          pendingAutoStartMicAfterGreetingRef.current = false;
          if (openRef.current && !busyRef.current && hasKeyRef.current && isSupportedRef.current) {
            queueMicrotask(() => {
              if (!openRef.current || busyRef.current) return;
              beginListeningIfScreenAllowsMic();
            });
          }
        }
        if (
          reopenMicAfterAssistantRef.current &&
          openRef.current &&
          !busyRef.current &&
          !pausedRecognitionForAssistantTtsRef.current &&
          !pendingResumeMicAfterBusyRef.current &&
          hasKeyRef.current &&
          isSupportedRef.current
        ) {
          reopenMicAfterAssistantRef.current = false;
          scheduleResumeMicAfterAssistantTts(() => {
            if (!openRef.current || busyRef.current) return;
            beginListeningIfScreenAllowsMic();
          });
        }
      }
    });
  }, [
    beginListeningIfScreenAllowsMic,
    resumeListeningAfterAssistantTtsIfAllowed,
    stopDiscardInterimForAssistantTts,
  ]);

  /** Si el TTS acabó mientras el pipeline seguía `busy`, reanudamos el mic en cuanto termine. */
  useEffect(() => {
    if (busy) return;
    if (!pendingResumeMicAfterBusyRef.current) return;
    if (!openRef.current) {
      pendingResumeMicAfterBusyRef.current = false;
      pausedRecognitionForAssistantTtsRef.current = false;
      return;
    }
    pendingResumeMicAfterBusyRef.current = false;
    pausedRecognitionForAssistantTtsRef.current = false;
    scheduleResumeMicAfterAssistantTts(() => {
      if (!openRef.current || busyRef.current) return;
      resumeListeningAfterAssistantTtsIfAllowed();
    });
  }, [busy, resumeListeningAfterAssistantTtsIfAllowed]);

  useEffect(() => {
    setVoiceSessionRecognition(status);
  }, [status, setVoiceSessionRecognition]);

  useEffect(() => {
    setVoiceSessionPanelOpen(open);
  }, [open, setVoiceSessionPanelOpen]);

  useEffect(() => {
    setVoiceSessionMoqiSpeaking(assistantTtsSpeakingUi);
  }, [assistantTtsSpeakingUi, setVoiceSessionMoqiSpeaking]);

  useEffect(() => {
    combinedRef.current = combined;
  }, [combined]);

  useEffect(() => {
    manualTranscriptRef.current = manualTranscript;
  }, [manualTranscript]);

  useEffect(() => {
    resetKioskAssistantVoiceLock();
  }, [i18n.language, voiceProfileId]);

  /** Tras abrir el panel: la primera vez solo sincronizamos pantalla (evita solapar saludo + pista). Luego, cada cambio de pantalla en el flujo dispara una pista breve. */
  const flowPanelSyncRef = useRef(false);
  const prevFlowScreenRef = useRef<Screen>(screen);
  const paymentEntrySpokenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      flowPanelSyncRef.current = false;
      return;
    }
    if (!flowPanelSyncRef.current) {
      flowPanelSyncRef.current = true;
      prevFlowScreenRef.current = screen;
      return;
    }
    if (prevFlowScreenRef.current === screen) return;
    const prevScreen = prevFlowScreenRef.current;
    prevFlowScreenRef.current = screen;
    if (screen === 'PAYMENT' || screen === 'WELCOME') return;
    /** Misma navegación que acaba de disparar el pipeline: Moqi ya va a hablar; no encolar pista de plantilla encima. */
    if (busyRef.current) return;
    /**
     * Si el usuario dejó texto escrito (voz o manual), no interrumpimos —
     * respetamos su borrador. Si el mic está escuchando pero SIN texto,
     * la pantalla cambió porque tocó un botón en la UI: ya no está
     * hablando, así que cortamos la escucha y locutamos la pista.
     * Antes el mic seguía en `listening` tras el TTS previo, lo cual
     * silenciaba sin querer la pista de la pantalla nueva.
     */
    if (
      combinedRef.current.trim() !== '' ||
      manualTranscriptRef.current.trim() !== ''
    ) {
      return;
    }
    const micListeningButEmpty = recStatusRef.current === 'listening';

    const hint = composeFlowVoiceHint(screen, t);
    if (!hint) return;

    if (micListeningButEmpty) {
      cancelListening();
    }

    flushPendingAssistantSpeech();
    const delayMs = prevScreen === 'WELCOME' ? FLOW_HINT_FIRST_FROM_WELCOME_MS : FLOW_HINT_DEBOUNCE_MS;
    const tid = window.setTimeout(() => {
      if (
        combinedRef.current.trim() !== '' ||
        manualTranscriptRef.current.trim() !== ''
      ) {
        return;
      }
      setLastMessage(hint);
      speakAssistant(hint, ttsLang, voiceProfileId);
    }, delayMs);
    return () => window.clearTimeout(tid);
  }, [open, screen, t, ttsLang, speakAssistant, speakAssistantUnlessUserListening, flushPendingAssistantSpeech, voiceProfileId]);

  useEffect(() => {
    if (screen !== 'PAYMENT') {
      paymentEntrySpokenRef.current = false;
      return;
    }
    if (!open || paymentSuccess) return;
    if (paymentEntrySpokenRef.current) return;

    /** `Payment` va lazy: su listener del correo se registra después en el árbol. Sin defer el evento se pierde. */
    const timer = window.setTimeout(() => {
      if (paymentEntrySpokenRef.current) return;
      paymentEntrySpokenRef.current = true;
      const passengerNow = useViajeStore.getState().passengers[0];
      const emailNow = passengerNow?.email?.trim() ?? '';
      /**
       * Si ya tenemos el nombre del pasajero (DNI escaneado en el paso
       * anterior), arrancamos el mensaje del pago saludando por nombre —
       * se siente como una vendedora humana: «bienvenido Lucas, …».
       */
      const firstName = (passengerNow?.nombre ?? '').trim().split(/\s+/)[0];
      const greet = firstName ? `Bienvenido, ${firstName}. ` : '';
      flushPendingAssistantSpeech();
      if (!isValidPaymentEmail(emailNow)) {
        window.dispatchEvent(new CustomEvent(KIOSK_VOICE_REQUEST_EMAIL_FOCUS));
        const msg = greet + t('voiceAssistant.paymentAskEmail');
        setLastMessage(msg);
        /** Siempre locutar: el transcript del mic puede seguir lleno y `UnlessUserListening` silenciaba el pago. */
        speakAssistant(msg, ttsLang, voiceProfileId);
      } else {
        const st = useViajeStore.getState();
        const total = paymentTripTotalPen(
          st.passengers,
          st.outboundSelectedSeats,
          st.returnSelectedSeats
        );
        const msg =
          greet +
          t('voiceAssistant.paymentReadySummarySpeak', {
            origin: st.origin ?? '',
            destination: st.destination ?? '',
            total: total.toFixed(2),
          });
        setLastMessage(msg);
        speakAssistant(msg, ttsLang, voiceProfileId);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [screen, open, paymentSuccess, t, ttsLang, speakAssistant, flushPendingAssistantSpeech, voiceProfileId]);

  /**
   * Email listo en PAYMENT: cuando el usuario termina de escribir un correo
   * válido, Rumi se anima a continuar y pregunta por el método de pago.
   * Solo se dispara en la transición inválido → válido, una vez por email.
   */
  const lastNotifiedPayerEmailRef = useRef<string | null>(null);
  const payerEmail = useViajeStore(s => s.passengers[0]?.email ?? '');
  useEffect(() => {
    if (screen !== 'PAYMENT' || paymentSuccess) return;
    const current = payerEmail.trim();
    if (!current) return;
    if (!isValidPaymentEmail(current)) return;
    if (lastNotifiedPayerEmailRef.current === current) return;
    /** Si el efecto de entrada a PAYMENT ya habló con email válido, no pisamos el saludo. */
    if (!paymentEntrySpokenRef.current) return;
    /** Evitá interrumpir si Rumi está hablando o el usuario está tipeando / hablando. */
    lastNotifiedPayerEmailRef.current = current;
    const line = 'Correo listo. ¿Pagas con Yape o con tarjeta?';
    setLastMessage(line);
    speakAssistant(line, ttsLang, voiceProfileId);
  }, [screen, paymentSuccess, payerEmail, speakAssistant, ttsLang, voiceProfileId]);

  /** Transcripción en vivo: al empezar a escuchar solo alineamos el ref (no vaciamos lo que habías escrito). */
  const lastCombinedForDraftRef = useRef('');
  const prevRecStatusForSync = useRef(status);
  useEffect(() => {
    const becameListening = prevRecStatusForSync.current !== 'listening' && status === 'listening';
    prevRecStatusForSync.current = status;

    if (becameListening) {
      lastCombinedForDraftRef.current = combined;
      return;
    }

    if (status !== 'listening') {
      lastCombinedForDraftRef.current = combined;
      return;
    }
    if (combined !== lastCombinedForDraftRef.current) {
      lastCombinedForDraftRef.current = combined;
      setManualTranscript(combined);
    }
  }, [combined, status]);

  const runPipeline = useCallback(
    async (textOverride?: string) => {
      const typed = (textOverride ?? manualTranscriptRef.current ?? '').trim();
      const text = (typed || combined.trim()).trim();
      if (!text) {
        setError(null);
        const msg = pickSpeakUpMessage('empty', useViajeStore.getState().screen);
        setLastMessage(msg);
        speakAssistant(msg, ttsLang, voiceProfileId);
        reopenMicAfterAssistantRef.current = voiceMicAllowedForCurrentScreen();
        scheduleBurst('sad', 2200);
        return;
      }
      if (isRepeatLastMessageIntent(text) && lastMessageRef.current?.trim()) {
        setError(null);
        const replay = lastMessageRef.current.trim();
        speakAssistant(replay, ttsLang, voiceProfileId);
        reopenMicAfterAssistantRef.current = voiceMicAllowedForCurrentScreen();
        setManualTranscript('');
        scheduleBurst('wave', 1200);
        return;
      }
      setError(null);
      busyRef.current = true;
      setBusy(true);
      reopenMicAfterAssistantRef.current = false;
      appendMoqiUserLog(text);
      try {
        await preflightKioskDefaultOriginForVoice(kioskPortAsync());
        const ctx = buildVoiceContextSnapshot({
          moqiAlreadyIntroduced: moqiIntroducedRef.current,
          voiceProfileId,
        });
        const rawPlan = await planVoiceTurn(text, ctx, voiceProfileId);
        const { plan, insertedDefaultToday, implicitDepartureTime } =
          augmentVoicePlanImplicitDepartureDate(rawPlan, text);
        const execMeta = await executeVoiceActions(plan.actions, { userTranscript: text });
        const finalMessage = finalizeAssistantSpokenMessage(
          plan,
          t,
          execMeta,
          insertedDefaultToday,
          implicitDepartureTime ?? null,
          i18n.language,
          voiceProfileId
        );
        setLastMessage(finalMessage);
        moqiIntroducedRef.current = true;
        /** Turno exitoso: Rumi sí entendió + respondió algo útil, reinicia el
         *  contador de escalación empática para el siguiente posible error. */
        resetSpeakUpCounter();
        if (finalMessage.trim()) {
          speakAssistant(finalMessage, ttsLang, voiceProfileId);
          reopenMicAfterAssistantRef.current = voiceMicAllowedForCurrentScreen();
        } else {
          queueMicrotask(() => {
            scheduleResumeMicAfterAssistantTts(() => {
              if (!openRef.current || busyRef.current) return;
              beginListeningIfScreenAllowsMic();
            });
          });
        }
        setManualTranscript('');
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        appendMoqiEventLog('voice_pipeline_error', { message: msg });
        queueMicrotask(() => {
          scheduleResumeMicAfterAssistantTts(() => {
            if (!openRef.current || busyRef.current) return;
            beginListeningIfScreenAllowsMic();
          });
        });
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [
      combined,
      i18n.language,
      beginListeningIfScreenAllowsMic,
      scheduleBurst,
      speakAssistant,
      t,
      ttsLang,
      voiceProfileId,
    ]
  );

  const cancelListening = useCallback(() => {
    skipAutoRunRef.current = true;
    if (autoVoiceSubmitTimerRef.current != null) {
      window.clearTimeout(autoVoiceSubmitTimerRef.current);
      autoVoiceSubmitTimerRef.current = null;
    }
    pausedRecognitionForAssistantTtsRef.current = false;
    pendingResumeMicAfterBusyRef.current = false;
    pendingAutoStartMicAfterGreetingRef.current = false;
    stop();
  }, [stop]);

  /** Al llegar a datos de pasajeros, cortar escucha y no programar reapertura tras TTS. */
  useEffect(() => {
    if (screen !== 'PASSENGER_DATA') return;
    reopenMicAfterAssistantRef.current = false;
    if (status !== 'listening') return;
    cancelListening();
  }, [screen, status, cancelListening]);

  useEffect(() => {
    const onContextReset = (ev: Event) => {
      const detail = (ev as CustomEvent<KioskVoiceContextResetDetail>).detail;
      if (!detail) return;

      if (autoVoiceSubmitTimerRef.current != null) {
        window.clearTimeout(autoVoiceSubmitTimerRef.current);
        autoVoiceSubmitTimerRef.current = null;
      }
      if (burstTimerRef.current) {
        window.clearTimeout(burstTimerRef.current);
        burstTimerRef.current = null;
      }
      setBurstMood(null);

      cancel();
      if (detail.mode === 'full') {
        resetKioskAssistantVoiceLock();
      } else {
        flushPendingAssistantSpeech();
      }

      skipAutoRunRef.current = true;
      pausedRecognitionForAssistantTtsRef.current = false;
      pendingResumeMicAfterBusyRef.current = false;
      pendingAutoStartMicAfterGreetingRef.current = false;
      discardRecognitionSession();
      setLastMessage(null);
      lastMessageRef.current = null;
      setManualTranscript('');
      setError(null);

      if (detail.mode === 'full') {
        clearMoqiPanelSnapshot();
        moqiIntroducedRef.current = false;
        setOpen(false);
        flowPanelSyncRef.current = false;
        paymentEntrySpokenRef.current = false;
        prevFlowScreenRef.current = useViajeStore.getState().screen;
        restartIdleTimerRef.current();
      } else {
        moqiIntroducedRef.current = detail.to === 'WELCOME' ? false : true;
        paymentEntrySpokenRef.current = false;
      }

      useKioskAiHighlightStore.getState().clearFlash();
      reopenMicAfterAssistantRef.current = false;
    };

    window.addEventListener(KIOSK_VOICE_CONTEXT_RESET, onContextReset);
    return () => window.removeEventListener(KIOSK_VOICE_CONTEXT_RESET, onContextReset);
  }, [cancel, discardRecognitionSession, flushPendingAssistantSpeech]);

  const voiceAutorunDepsRef = useRef({
    runPipeline,
    t,
    speakAssistant,
    ttsLang,
    voiceProfileId,
    scheduleBurst,
  });
  voiceAutorunDepsRef.current = {
    runPipeline,
    t,
    speakAssistant,
    ttsLang,
    voiceProfileId,
    scheduleBurst,
  };

  const prevVoiceStatusRef = useRef<VoiceRecStatus>(status);
  useEffect(() => {
    const prev = prevVoiceStatusRef.current;
    prevVoiceStatusRef.current = status;

    const clearAutoSubmitTimer = () => {
      if (autoVoiceSubmitTimerRef.current != null) {
        window.clearTimeout(autoVoiceSubmitTimerRef.current);
        autoVoiceSubmitTimerRef.current = null;
      }
    };

    if (status === 'listening') {
      clearAutoSubmitTimer();
    }

    if (prev === 'listening' && status === 'idle') {
      const id = window.setTimeout(() => {
        autoVoiceSubmitTimerRef.current = null;
        queueMicrotask(() => {
          if (pausedRecognitionForAssistantTtsRef.current && isKioskAssistantTtsSpeaking()) return;
          if (pausedRecognitionForAssistantTtsRef.current && !isKioskAssistantTtsSpeaking()) {
            pausedRecognitionForAssistantTtsRef.current = false;
          }
          if (skipAutoRunRef.current) {
            skipAutoRunRef.current = false;
            return;
          }
          if (!openRef.current || busyRef.current || !hasKeyRef.current) return;
          if (!voiceMicAllowedForCurrentScreen()) return;
          const {
            runPipeline: rp,
            t: tr,
            speakAssistant: sa,
            ttsLang: tl,
            voiceProfileId: vp,
            scheduleBurst: sb,
          } = voiceAutorunDepsRef.current;
          const text = combinedRef.current.trim();
          if (text) {
            void rp(text);
          } else {
            /** Si el turno anterior auto-abrió un bus y el transcript
             *  quedó vacío (el usuario no dijo nada nuevo), reanudamos
             *  el micrófono en silencio en vez de decir "no te escuché".
             *  El usuario ya está viendo el plano de asientos. */
            if (consumeLastRunAutoOpenBus()) {
              scheduleResumeMicAfterAssistantTts(() => {
                if (!openRef.current || busyRef.current) return;
                beginListeningIfScreenAllowsMic();
              });
            } else {
              void tr;
              const msg = pickSpeakUpMessage('empty', useViajeStore.getState().screen);
              setLastMessage(msg);
              setError(null);
              sa(msg, tl, vp);
              reopenMicAfterAssistantRef.current = true;
              sb('sad', 2200);
            }
          }
        });
      }, VOICE_AUTORUN_AFTER_LISTEN_MS);
      autoVoiceSubmitTimerRef.current = id;
    }

    return clearAutoSubmitTimer;
  }, [status]);

  useEffect(() => {
    const onPaid = () => {
      const msg = t('voiceAssistant.paymentSuccessSpeak');
      setLastMessage(msg);
      speakAssistant(msg, ttsLang, voiceProfileId);
      scheduleBurst('excited', 2600);
    };
    const onPayErr = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string; speech?: string }>).detail;
      const fallback = t('voiceAssistant.paymentErrorSpeak');
      const msg =
        detail?.speech?.trim() ||
        detail?.message?.trim() ||
        fallback;
      setLastMessage(msg);
      speakAssistant(msg, ttsLang, voiceProfileId);
      scheduleBurst('sad', 2400);
    };
    window.addEventListener(KIOSK_VOICE_PAYMENT_SUCCESS, onPaid);
    window.addEventListener(KIOSK_VOICE_PAYMENT_ERROR, onPayErr);
    return () => {
      window.removeEventListener(KIOSK_VOICE_PAYMENT_SUCCESS, onPaid);
      window.removeEventListener(KIOSK_VOICE_PAYMENT_ERROR, onPayErr);
    };
  }, [scheduleBurst, speakAssistant, t, ttsLang, voiceProfileId]);

  useEffect(() => {
    const onPassengerHint = (ev: Event) => {
      const detail = (ev as CustomEvent<KioskVoicePassengerHintDetail>).detail;
      const speech = detail?.speech?.trim();
      if (!speech) return;
      flushPendingAssistantSpeech();
      setLastMessage(speech);
      speakAssistant(speech, ttsLang, voiceProfileId);
    };
    window.addEventListener(KIOSK_VOICE_PASSENGER_HINT, onPassengerHint);
    return () => window.removeEventListener(KIOSK_VOICE_PASSENGER_HINT, onPassengerHint);
  }, [flushPendingAssistantSpeech, speakAssistant, ttsLang, voiceProfileId]);

  /**
   * Welcome: no hay locución automática (solo al pulsar el robot se
   * habla). Inactividad larga → RESET silencioso; cualquier toque
   * reinicia el temporizador. Lógica extraída a `useVoiceWelcomeIdleReset`.
   */
  const { restartIdleTimer } = useVoiceWelcomeIdleReset({
    screen,
    timeoutMs: WELCOME_SILENT_IDLE_RESET_MS,
    shouldSkipFire: () =>
      useViajeStore.getState().screen !== 'WELCOME' ||
      openRef.current ||
      busyRef.current,
    onIdle: () => {
      setOpen(false);
      setLastMessage(null);
      lastMessageRef.current = null;
      handleReset();
    },
  });
  /** Exposición estable para listeners declarados arriba en el árbol. */
  restartIdleTimerRef.current = restartIdleTimer;

  const moqiBubbleTailCenterX = useMoqiBubbleTailCenterX({
    open,
    panelRef: openMoqiPanelRef,
    bubbleRef: moqiBubbleCardRef,
    robotAnchorRef: moqiRobotAnchorRef,
    tailBorderPx: MOQI_BUBBLE_TAIL_BORDER_PX,
    watchKeys: [
      busy,
      keyboardLift,
      screen,
      status,
      assistantTtsSpeakingUi,
      error,
      recognitionError,
      manualTranscript,
      lastMessage,
      i18n.language,
    ],
  });

  const robotMood = useMemo((): RobotMood => {
    if (busy) return 'consulting';
    if (burstMood) return burstMood;
    if (error) return 'sad';
    if (status === 'listening') return 'listening';
    return 'idle';
  }, [busy, burstMood, error, status]);

  const busyRotatingText = useMoqiBusyRotation({ busy, t });
  const bubbleText = busy ? busyRotatingText : (lastMessage ?? '');

  const openAssistant = useCallback(() => {
    prime();
    flushPendingAssistantSpeech();
    const currentScreen = useViajeStore.getState().screen;
    const snap = loadMoqiPanelSnapshot();
    const flowAligned =
      Boolean(snap) &&
      snapshotHasRestorableContent(snap!) &&
      snap!.flowScreen != null &&
      snap!.flowScreen === currentScreen;

    if (flowAligned && snap) {
      if (snap.lastMessage?.trim()) {
        setLastMessage(snap.lastMessage);
        lastMessageRef.current = snap.lastMessage;
      } else {
        setLastMessage(null);
        lastMessageRef.current = null;
      }
      moqiIntroducedRef.current = snap.moqiIntroduced;
      const mt = snap.manualTranscript?.trim() ? snap.manualTranscript : '';
      setManualTranscript(mt);
      manualTranscriptRef.current = mt;
      pendingAutoStartMicAfterGreetingRef.current = false;
    } else {
      setManualTranscript('');
      manualTranscriptRef.current = '';
      const line = getMoqiOpenBubbleLine(currentScreen, t);
      setLastMessage(line);
      lastMessageRef.current = line;
      moqiIntroducedRef.current = true;
      speakAssistant(line, ttsLang, voiceProfileId);
      scheduleBurst('wave', 1200);
      pendingAutoStartMicAfterGreetingRef.current = currentScreen === 'WELCOME';
    }
    setOpen(true);
  }, [
    flushPendingAssistantSpeech,
    prime,
    scheduleBurst,
    speakAssistant,
    t,
    ttsLang,
    voiceProfileId,
  ]);

  const shellPositionClass = manualPlacement
    ? ''
    : `${ANCHOR_BOTTOM} ${ANCHOR_RIGHT}`;
  const shellPositionStyle: CSSProperties | undefined = manualPlacement
    ? {
        left: manualPlacement.left,
        top: manualPlacement.top,
        right: 'auto',
        bottom: 'auto',
      }
    : undefined;

  return (
    <div
      ref={placementRef}
      style={shellPositionStyle}
      className={`fixed z-voice-robot ${shellPositionClass} ${
        screen === 'TICKET_LOOKUP' ? 'pointer-events-none opacity-0' : ''
      }`}
      aria-hidden={screen === 'TICKET_LOOKUP' ? true : undefined}
      onPointerMove={screen === 'TICKET_LOOKUP' ? undefined : handleRobotPlacementPointerMove}
      onPointerUp={screen === 'TICKET_LOOKUP' ? undefined : endRobotDragPointer}
      onPointerCancel={screen === 'TICKET_LOOKUP' ? undefined : endRobotDragPointer}
    >
      <div className={`${liftMotion} ${liftClass}`}>
      {!open ? (
        <button
          type="button"
          className="m-0 flex touch-none select-none items-center justify-center bg-transparent p-0 outline-none ring-0 transition-opacity hover:opacity-95 active:opacity-90 focus-visible:rounded-2xl focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2"
          aria-expanded={false}
          aria-label={t('voiceAssistant.openAria')}
          onPointerDown={beginRobotDragFromPointer}
          onClick={ev => {
            if (suppressRobotClickRef.current) {
              suppressRobotClickRef.current = false;
              ev.preventDefault();
              return;
            }
            openAssistant();
          }}
        >
          <span className="pointer-events-none inline-flex" aria-hidden>
            <WavingRobot mood={robotMood} size={ROBOT_SCALE} showControls={false} />
          </span>
        </button>
      ) : null}

      {open ? (
        <div
          ref={openMoqiPanelRef}
          className="flex w-[min(100vw-2rem,22rem)] flex-col-reverse items-end gap-2"
          role="region"
          aria-expanded={true}
          aria-labelledby="voice-assistant-bubble-label"
          aria-busy={busy}
          aria-describedby={busy ? 'voice-assistant-ai-status' : undefined}
        >
          {busy ? (
            <span id="voice-assistant-ai-status" className="sr-only">
              {t('voiceAssistant.aiWorkingRegion')}
            </span>
          ) : null}

          <div
            className="flex w-full cursor-grab touch-none select-none justify-end pt-0.5 active:cursor-grabbing"
            onPointerDown={beginRobotDragFromPointer}
          >
            <span ref={moqiRobotAnchorRef} className="pointer-events-none inline-flex" aria-hidden>
              <WavingRobot mood={robotMood} size={ROBOT_SCALE} showControls={false} />
            </span>
          </div>

          <div
            id="voice-assistant-ai-panel"
            data-voice-ai-active={busy ? 'true' : undefined}
            className="flex w-full flex-col gap-3"
          >
            <div
              ref={moqiBubbleCardRef}
              className={`relative w-full rounded-xl border-2 bg-gradient-to-br from-white via-primary-fixed/70 to-primary-fixed/40 px-4 pb-5 pt-4 text-right ${
                busy
                  ? 'border-primary/30 ring-2 ring-primary/25'
                  : 'border-white/90 ring-1 ring-primary/15'
              }`}
            >
              <span id="voice-assistant-bubble-label" className="sr-only">
                {t('voiceAssistant.title')}
              </span>
              <button
                type="button"
                className="absolute right-3 top-3 z-[2] flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-outline-variant/25 bg-white/95 text-on-surface transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                aria-label={t('voiceAssistant.close')}
                disabled={busy}
                onClick={() => {
                  if (busy) return;
                  saveMoqiPanelSnapshot({
                    flowScreen: screen,
                    lastMessage: lastMessageRef.current,
                    moqiIntroduced: moqiIntroducedRef.current,
                    logLines: [],
                    manualTranscript: manualTranscriptRef.current.trim(),
                  });
                  flushPendingAssistantSpeech();
                  cancel();
                  cancelListening();
                  setOpen(false);
                  setLastMessage(null);
                  lastMessageRef.current = null;
                  moqiIntroducedRef.current = false;
                  flowPanelSyncRef.current = false;
                  paymentEntrySpokenRef.current = false;
                  pendingAutoStartMicAfterGreetingRef.current = false;
                  pendingResumeMicAfterBusyRef.current = false;
                  pausedRecognitionForAssistantTtsRef.current = false;
                  reopenMicAfterAssistantRef.current = false;
                  setManualTranscript('');
                  setError(null);
                }}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
              <p
                className="relative z-[1] min-h-[3.25rem] pr-10 text-sm leading-relaxed text-on-surface sm:text-[0.9375rem]"
                aria-live="polite"
                aria-atomic="true"
              >
                {bubbleText.trim() ? (
                  bubbleText
                ) : (
                  <span className="text-on-surface/45">{t('voiceAssistant.bubbleIdle')}</span>
                )}
              </p>
              <span
                aria-hidden
                className={`pointer-events-none absolute top-full z-0 size-0 border-x-[11px] border-t-[11px] border-x-transparent border-t-primary-fixed ${
                  moqiBubbleTailCenterX != null ? '-translate-x-1/2' : 'right-[3.25rem] sm:right-[3.75rem]'
                }`}
                style={moqiBubbleTailCenterX != null ? { left: moqiBubbleTailCenterX } : undefined}
              />
            </div>

            {assistantTtsSpeakingUi ? (
              <div
                className="flex w-full items-center justify-end gap-2 rounded-2xl border border-secondary/35 bg-secondary-fixed/80 px-3 py-2 text-right backdrop-blur-[2px]"
                aria-live="polite"
              >
                <p className="text-[11px] leading-snug text-on-surface">{t('voiceAssistant.moqiSpeakingStatus')}</p>
              </div>
            ) : status === 'listening' ? (
              <div
                className="flex w-full items-center justify-end gap-2.5 rounded-2xl border border-primary/35 bg-primary-fixed/65 px-3 py-2.5 backdrop-blur-[2px]"
                aria-live="polite"
              >
                <div className="min-w-0 flex-1 text-right">
                  <p className="font-headline text-xs font-bold text-primary-container">{t('voiceAssistant.listeningBannerTitle')}</p>
                  <p className="mt-0.5 text-[10px] leading-snug text-primary-container/90">{t('voiceAssistant.listeningBannerHint')}</p>
                </div>
                <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:animate-none motion-reduce:opacity-0" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
                </span>
                <Mic className="h-5 w-5 shrink-0 text-primary" aria-hidden />
              </div>
            ) : null}

            <div className="flex w-full flex-wrap justify-end gap-1.5">
              <button
                type="button"
                disabled={
                  busy ||
                  !hasKey ||
                  !isSupported ||
                  status === 'listening' ||
                  screen === 'PASSENGER_DATA'
                }
                className="inline-flex items-center gap-1 rounded-full border-2 border-primary bg-primary px-3 py-1.5 font-headline text-xs font-bold text-white disabled:opacity-40"
                onClick={() => {
                  beginListeningIfScreenAllowsMic();
                }}
              >
                <Mic className="h-4 w-4" aria-hidden />
                {t('voiceAssistant.listen')}
              </button>
              <button
                type="button"
                disabled={busy || !hasKey || status !== 'listening'}
                className="inline-flex items-center gap-1 rounded-full border-2 border-outline-variant px-3 py-1.5 font-headline text-xs font-bold text-on-surface disabled:opacity-40"
                onClick={cancelListening}
              >
                <Square className="h-3.5 w-3.5" aria-hidden />
                {t('voiceAssistant.cancelListen')}
              </button>
              <button
                type="button"
                disabled={busy || !hasKey || status === 'listening' || !manualTranscript.trim()}
                className="inline-flex items-center gap-1 rounded-full border-2 border-outline-variant px-3 py-1.5 font-headline text-xs font-bold text-on-surface disabled:opacity-40"
                onClick={() => void runPipeline()}
              >
                <Send className="h-4 w-4" aria-hidden />
                {t('voiceAssistant.sendTyped')}
              </button>
            </div>

            <label className="w-full">
              <span className="sr-only">{t('voiceAssistant.transcriptLabel')}</span>
              <textarea
                value={manualTranscript}
                onChange={e => setManualTranscript(e.target.value)}
                readOnly={status === 'listening'}
                disabled={busy}
                rows={2}
                placeholder={t('voiceAssistant.transcriptPlaceholder')}
                className="w-full resize-y rounded-lg border-2 border-outline-variant/20 bg-white/95 px-3 py-2.5 text-right text-xs leading-snug text-on-surface/90 placeholder:text-on-surface/45 read-only:bg-on-surface/[0.04] read-only:text-on-surface/80"
              />
            </label>

            {error ? (
              <p className="w-full text-right text-xs text-error" role="alert">
                {error}
              </p>
            ) : null}
            {!isSupported ? (
              <p className="w-full text-right text-xs text-error">{t('voiceAssistant.noSpeechApi')}</p>
            ) : null}
            {isSupported && recognitionError ? (
              <p className="w-full text-right text-xs text-on-error-container" role="status">
                {recognitionError === 'not-allowed'
                  ? t('voiceAssistant.micBlocked')
                  : t('voiceAssistant.recognitionError', { code: recognitionError })}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}
