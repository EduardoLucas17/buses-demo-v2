import { useContext } from 'react';
import {
  LocalTtsContext,
  type LocalTtsContextValue,
} from '@/src/features/voice-assistant/local-tts/localTtsContext';

export function useLocalTts(): LocalTtsContextValue {
  const ctx = useContext(LocalTtsContext);
  if (!ctx) {
    throw new Error('useLocalTts debe usarse dentro de LocalTtsProvider');
  }
  return ctx;
}
