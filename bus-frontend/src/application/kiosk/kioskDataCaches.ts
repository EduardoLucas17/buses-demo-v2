import { invalidateKioskCatalogCache } from '@/src/application/kiosk/kioskCatalogCache';
import { invalidateKioskSeatMapCache } from '@/src/application/kiosk/kioskSeatMapCache';
import { useKioskLoadingLayerStore } from '@/src/application/kiosk/kioskLoadingLayerStore';
import { useKioskDocumentStore } from '@/src/application/kiosk/kioskDocumentStore';

/**
 * Tras completar un flujo (RESET), limpia cachés para la siguiente venta con datos frescos de Odoo.
 */
export function invalidateAllKioskDataCaches(): void {
  invalidateKioskCatalogCache();
  invalidateKioskSeatMapCache();
  useKioskLoadingLayerStore.getState().clearAll();
  useKioskDocumentStore.setState({ hasLoadedFromApi: false, loadError: false });
}
