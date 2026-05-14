import { useShallow } from 'zustand/react/shallow';
import {
  pickTopLoadingMessage,
  useKioskLoadingLayerStore,
} from '@/src/application/kiosk/kioskLoadingLayerStore';
import { KioskFullScreenLoadingOverlay } from '@/src/components/ui/KioskFullScreenLoadingOverlay';

/**
 * Una sola capa de carga a pantalla completa: solo cambian título/subtítulo según la fuente activa
 * (chunk Suspense, catálogo, servicios, mapa…), sin desmontar toda la vista.
 */
export function KioskLoadingLayer() {
  const message = useKioskLoadingLayerStore(
    useShallow(s => pickTopLoadingMessage(s.entries))
  );

  if (!message) return null;

  return (
    <KioskFullScreenLoadingOverlay
      title={message.title}
      hint={message.hint}
      zIndexClass="z-modal-backdrop"
    />
  );
}
