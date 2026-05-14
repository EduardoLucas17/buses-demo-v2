/**
 * Tras terminar `speechSynthesis`, Chrome a veces rechaza `SpeechRecognition.start()` en el mismo tick
 * que `utterance.onend`. En Welcome el mic se abre con `queueMicrotask`; al reanudar tras TTS
 * usamos microtask + un retardo corto (mismo patrón que muchos kioscos Web Speech).
 */
/** Tras TTS, un tick extra evita que Chrome devuelva `network` al reabrir reconocimiento. */
export const VOICE_RESUME_MIC_AFTER_TTS_MS = 200;

/**
 * Reanuda el mic tras la locución del asistente. Centralizado para no duplicar el retardo y poder
 * alinearlo con el saludo inicial (`pendingAutoStartMicAfterGreetingRef` + `queueMicrotask`).
 */
export function scheduleResumeMicAfterAssistantTts(
  resume: () => void,
  delayMs = VOICE_RESUME_MIC_AFTER_TTS_MS
): void {
  queueMicrotask(() => {
    window.setTimeout(resume, delayMs);
  });
}
