export { LocalTtsProvider } from '@/src/features/voice-assistant/local-tts/LocalTtsProvider';
export { useLocalTts } from '@/src/features/voice-assistant/local-tts/useLocalTts';
export type { LocalTtsContextValue } from '@/src/features/voice-assistant/local-tts/localTtsContext';
export {
  speakLocalTts,
  speakKioskAssistantTts,
  primeLocalTts,
  cancelLocalTts,
  flushPendingAssistantSpeech,
  isLocalTtsAvailable,
  resetKioskAssistantVoiceLock,
  subscribeKioskAssistantTtsSpeaking,
  isKioskAssistantTtsSpeaking,
  type KioskTtsSpeakOptions,
} from '@/src/features/voice-assistant/local-tts/localTtsEngine';
