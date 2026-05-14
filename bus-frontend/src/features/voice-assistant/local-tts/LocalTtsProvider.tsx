import { useCallback, useMemo, type ReactNode } from 'react';
import {
  cancelLocalTts,
  flushPendingAssistantSpeech,
  primeLocalTts,
  speakKioskAssistantTts,
  speakLocalTts,
} from '@/src/features/voice-assistant/local-tts/localTtsEngine';
import type { KioskAssistantVoiceProfileId } from '@/src/features/voice-assistant/local-tts/voiceProfiles';
import {
  LocalTtsContext,
  type LocalTtsContextValue,
} from '@/src/features/voice-assistant/local-tts/localTtsContext';

export function LocalTtsProvider({ children }: { children: ReactNode }) {
  const speak = useCallback((text: string, lang?: string) => {
    speakLocalTts(text, lang);
  }, []);

  const speakAssistant = useCallback((
    text: string,
    lang?: string,
    profileId?: KioskAssistantVoiceProfileId
  ) => {
    speakKioskAssistantTts(text, lang, profileId);
  }, []);

  const prime = useCallback(() => {
    primeLocalTts();
  }, []);

  const cancel = useCallback(() => {
    cancelLocalTts();
  }, []);

  const flushPendingAssistantSpeechCb = useCallback(() => {
    flushPendingAssistantSpeech();
  }, []);

  const value = useMemo<LocalTtsContextValue>(
    () => ({
      speak,
      speakAssistant,
      prime,
      cancel,
      flushPendingAssistantSpeech: flushPendingAssistantSpeechCb,
    }),
    [speak, speakAssistant, prime, cancel, flushPendingAssistantSpeechCb]
  );

  return <LocalTtsContext.Provider value={value}>{children}</LocalTtsContext.Provider>;
}
