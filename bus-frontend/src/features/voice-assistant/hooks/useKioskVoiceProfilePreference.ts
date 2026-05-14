import { useEffect, useState } from 'react';
import {
  KIOSK_ASSISTANT_VOICE_PROFILE_STORAGE_KEY,
  resolveKioskAssistantVoiceProfileId,
  type KioskAssistantVoiceProfileId,
} from '@/src/features/voice-assistant/local-tts/voiceProfiles';

/**
 * Perfil de voz preferido del usuario del kiosco.
 *
 * Persiste en `sessionStorage` (L1 del audit ruflo — antes era
 * `localStorage` y filtraba entre usuarios del kiosco): cada sesión
 * empieza con el default del entorno (`VITE_KIOSK_TTS_PROFILE`) salvo
 * que el usuario elija otro durante la sesión.
 *
 * Extraído de `VoiceRobotAssistant.tsx` (C2 del audit ruflo).
 */
export function useKioskVoiceProfilePreference(): [
  KioskAssistantVoiceProfileId,
  (next: KioskAssistantVoiceProfileId) => void,
] {
  const [voiceProfileId, setVoiceProfileId] = useState<KioskAssistantVoiceProfileId>(() => {
    if (typeof window === 'undefined') {
      return resolveKioskAssistantVoiceProfileId(import.meta.env.VITE_KIOSK_TTS_PROFILE);
    }
    const stored = window.sessionStorage.getItem(KIOSK_ASSISTANT_VOICE_PROFILE_STORAGE_KEY);
    return resolveKioskAssistantVoiceProfileId(
      stored || import.meta.env.VITE_KIOSK_TTS_PROFILE
    );
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(
        KIOSK_ASSISTANT_VOICE_PROFILE_STORAGE_KEY,
        voiceProfileId
      );
    }
  }, [voiceProfileId]);

  return [voiceProfileId, setVoiceProfileId];
}
