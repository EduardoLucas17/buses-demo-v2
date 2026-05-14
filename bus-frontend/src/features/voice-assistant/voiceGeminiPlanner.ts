import type { VoicePlan } from '@/src/domain/voice/voicePlanTypes';
import {
  getAssistantPlannerStyle,
  resolveKioskAssistantVoiceProfileId,
  type KioskAssistantVoiceProfileId,
} from '@/src/features/voice-assistant/local-tts/voiceProfiles';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';

/**
 * Cliente del planner de voz.
 *
 * Antes acá se llamaba a Gemini directo con `VITE_GEMINI_API_KEY` embebida
 * en el bundle — cualquiera con el `.asar` del Electron leía la key y se
 * volaba el cupo. Ahora le pasamos la transcripción y el snapshot a Odoo
 * y el servidor es el que habla con Gemini: la key queda en
 * `ir.config_parameter` / variable de entorno, **nunca** en el cliente.
 *
 * El prompt maestro también vive en el servidor
 * (`rapitech_bus_kiosk_api/data/voice_planner_system_prompt.txt`) — el
 * cliente no puede inyectar instrucciones de sistema aunque manipule la
 * transcripción.
 */

function parsePlan(raw: { message: unknown; actions: unknown }): VoicePlan {
  const message = typeof raw.message === 'string' ? raw.message : '';
  if (!Array.isArray(raw.actions)) {
    throw new Error('Falta array actions');
  }
  return { message, actions: raw.actions as VoicePlan['actions'] };
}

export async function planVoiceTurn(
  userTranscript: string,
  contextJson: string,
  voiceProfileId?: KioskAssistantVoiceProfileId
): Promise<VoicePlan> {
  const port = kioskPortAsync();
  const resolvedProfileId = resolveKioskAssistantVoiceProfileId(voiceProfileId);
  const plannerStyleHint = getAssistantPlannerStyle(resolvedProfileId);
  const result = await port.planVoiceTurn({
    transcript: userTranscript,
    context_json: contextJson,
    voice_profile_id: resolvedProfileId,
    planner_style_hint: plannerStyleHint,
  });
  return parsePlan(result);
}
