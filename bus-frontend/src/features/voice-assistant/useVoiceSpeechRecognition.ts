import { useCallback, useEffect, useRef, useState } from 'react';

/** API Web Speech (Chrome / Edge); tipos mínimos para no depender de lib DOM opcional. */
interface SpeechRecCtor {
  new (): SpeechRecInstance;
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((ev: SpeechResultEvent) => void) | null;
  onerror: ((ev: Event) => void) | null;
  onend: (() => void) | null;
}

interface SpeechResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [partIndex: number]: { transcript: string };
    };
  };
}

export type VoiceRecStatus = 'idle' | 'listening' | 'unsupported';

function getRecognitionCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Web Speech API (Chrome / Edge). En otros navegadores puede no existir.
 */
export function useVoiceSpeechRecognition(lang: string) {
  const [status, setStatus] = useState<VoiceRecStatus>('idle');
  const [interim, setInterim] = useState('');
  const [finalText, setFinalText] = useState('');
  const [recognitionError, setRecognitionError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecInstance | null>(null);
  /** Copia síncrona del último interim para fusionar en `onend` (el estado React puede ir atrasado). */
  const interimRef = useRef('');

  const shortLang = lang.split('-')[0] ?? 'es';

  const mergeInterimIntoFinal = useCallback(() => {
    const dangling = interimRef.current.trim();
    interimRef.current = '';
    if (!dangling) return;
    setFinalText(prev => `${prev} ${dangling}`.trim());
  }, []);

  const bindRecognitionHandlers = useCallback(
    (rec: SpeechRecInstance) => {
      rec.onresult = (ev: SpeechResultEvent) => {
        let interimChunk = '';
        let finalChunk = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const r = ev.results[i]!;
          if (r.isFinal) {
            finalChunk += r[0]!.transcript;
          } else {
            interimChunk += r[0]!.transcript;
          }
        }
        if (finalChunk) {
          setFinalText(prev => `${prev} ${finalChunk}`.trim());
        }
        interimRef.current = interimChunk;
        setInterim(interimChunk);
      };
      rec.onerror = (ev: Event) => {
        const code = (ev as { error?: string }).error ?? 'unknown';
        if (code !== 'aborted' && code !== 'no-speech') {
          setRecognitionError(code);
        }
        mergeInterimIntoFinal();
        setInterim('');
        setStatus('idle');
      };
      rec.onend = () => {
        mergeInterimIntoFinal();
        setInterim('');
        setStatus('idle');
      };
    },
    [mergeInterimIntoFinal]
  );

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* */
      }
    };
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }
    setFinalText('');
    setInterim('');
    interimRef.current = '';
    setRecognitionError(null);
    const rec = new Ctor();
    rec.lang = shortLang === 'en' ? 'en-US' : 'es-PE';
    rec.interimResults = true;
    /** Una frase por turno: al pausar, el motor cierra y dispara `onend` (envío automático en la UI). */
    rec.continuous = false;
    bindRecognitionHandlers(rec);
    recRef.current = rec;
    try {
      rec.start();
      setStatus('listening');
    } catch {
      setStatus('idle');
    }
  }, [bindRecognitionHandlers, shortLang]);

  /**
   * Reanuda escucha sin borrar el texto ya finalizado (tras pausar por TTS del asistente).
   */
  const resumeListeningAfterAssistantTts = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }
    setInterim('');
    interimRef.current = '';
    setRecognitionError(null);
    const rec = new Ctor();
    rec.lang = shortLang === 'en' ? 'en-US' : 'es-PE';
    rec.interimResults = true;
    rec.continuous = false;
    bindRecognitionHandlers(rec);
    recRef.current = rec;
    try {
      rec.start();
      setStatus('listening');
    } catch {
      setStatus('idle');
    }
  }, [bindRecognitionHandlers, shortLang]);

  /**
   * Corta el reconocimiento descartando el interim (no fusionar a final): evita que el eco del TTS
   * del asistente quede mezclado con lo que el usuario ya dictó.
   */
  const stopDiscardInterimForAssistantTts = useCallback(() => {
    interimRef.current = '';
    setInterim('');
    try {
      recRef.current?.stop();
    } catch {
      /* */
    }
    recRef.current = null;
    setInterim('');
    setStatus('idle');
  }, []);

  const stop = useCallback(() => {
    mergeInterimIntoFinal();
    try {
      recRef.current?.stop();
    } catch {
      /* */
    }
    recRef.current = null;
    setInterim('');
    setStatus('idle');
  }, [mergeInterimIntoFinal]);

  /** Corta el reconocimiento y borra todo el texto capturado (reinicio / atrás del flujo). */
  const discardRecognitionSession = useCallback(() => {
    interimRef.current = '';
    setInterim('');
    try {
      recRef.current?.stop();
    } catch {
      /* */
    }
    recRef.current = null;
    setFinalText('');
    setRecognitionError(null);
    setStatus('idle');
  }, []);

  const combined = `${finalText}${interim ? (finalText ? ' ' : '') + interim : ''}`.trim();

  return {
    status,
    interim,
    finalText,
    combined,
    recognitionError,
    start,
    stop,
    stopDiscardInterimForAssistantTts,
    resumeListeningAfterAssistantTts,
    discardRecognitionSession,
    isSupported: getRecognitionCtor() !== null,
  };
}
