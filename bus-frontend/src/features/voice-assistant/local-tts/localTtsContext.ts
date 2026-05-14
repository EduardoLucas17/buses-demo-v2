import { createContext } from 'react';
import type { KioskAssistantVoiceProfileId } from '@/src/features/voice-assistant/local-tts/voiceProfiles';

export interface LocalTtsContextValue {
  /** Locución genérica (`speechSynthesis`). */
  speak: (text: string, lang?: string) => void;
  /** Mensajes del asistente: ritmo/tono pensados para sonar menos robóticos. */
  speakAssistant: (
    text: string,
    lang?: string,
    profileId?: KioskAssistantVoiceProfileId
  ) => void;
  /** Llama tras un clic/táctil para que carguen voces (Chrome). */
  prime: () => void;
  /** Corta la locución actual. */
  cancel: () => void;
  /** Vacía la cola del asistente sin cortar lo que está sonando. */
  flushPendingAssistantSpeech: () => void;
}

export const LocalTtsContext = createContext<LocalTtsContextValue | null>(null);
