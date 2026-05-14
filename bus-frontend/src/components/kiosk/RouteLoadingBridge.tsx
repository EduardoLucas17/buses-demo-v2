import { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Screen } from '@/src/domain/booking/types';
import { useKioskLoadingLayerStore } from '@/src/application/kiosk/kioskLoadingLayerStore';

type Props = {
  screen: Screen;
};

/**
 * Fallback de Suspense: no pinta otra pantalla; registra el mensaje en la capa global.
 */
export function RouteLoadingBridge({ screen }: Props) {
  const { t } = useTranslation();

  useLayoutEffect(() => {
    const title = t(`kiosk.loadingSplash.${screen}.title`);
    const hint = t(`kiosk.loadingSplash.${screen}.hint`);
    useKioskLoadingLayerStore.getState().setSource('route-suspense', title, hint);
    return () => {
      useKioskLoadingLayerStore.getState().clearSource('route-suspense');
    };
  }, [screen, t]);

  return null;
}
