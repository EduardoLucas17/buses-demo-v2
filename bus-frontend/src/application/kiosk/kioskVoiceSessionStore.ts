import { create } from 'zustand';

/**
 * Estado global de la sesión de voz Moqi (persiste entre cambios de pantalla).
 * El componente `VoiceRobotAssistant` permanece montado en `App`; este store refleja
 * micrófono, panel y TTS para otras partes del kiosco sin depender del árbol de pantallas.
 */
export type KioskVoiceRecognitionUiStatus = 'idle' | 'listening' | 'unsupported';

type KioskVoiceSessionState = {
  recognitionStatus: KioskVoiceRecognitionUiStatus;
  panelOpen: boolean;
  /** Locución TTS del asistente activa (el micrófono se pausa contra eco). */
  moqiSpeaking: boolean;
  setRecognitionStatus: (s: KioskVoiceRecognitionUiStatus) => void;
  setPanelOpen: (open: boolean) => void;
  setMoqiSpeaking: (v: boolean) => void;
};

export const useKioskVoiceSessionStore = create<KioskVoiceSessionState>(set => ({
  recognitionStatus: 'idle',
  panelOpen: false,
  moqiSpeaking: false,
  setRecognitionStatus: s => set({ recognitionStatus: s }),
  setPanelOpen: open => set({ panelOpen: open }),
  setMoqiSpeaking: v => set({ moqiSpeaking: v }),
}));
