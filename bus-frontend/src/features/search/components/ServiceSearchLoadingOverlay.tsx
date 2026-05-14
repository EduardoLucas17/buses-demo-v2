import { useTranslation } from 'react-i18next';
import { useKioskLoadingSource } from '@/src/application/kiosk/useKioskLoadingSource';

type Props = {
  open: boolean;
};

/**
 * Registra la carga de `service_search` en la capa global (misma superficie que el resto).
 */
export function ServiceSearchLoadingOverlay({ open }: Props) {
  const { t } = useTranslation();
  useKioskLoadingSource(
    'service-search',
    open,
    t('kiosk.loadingSplash.SERVICE_SEARCH.title'),
    t('kiosk.loadingSplash.SERVICE_SEARCH.hint')
  );
  return null;
}
