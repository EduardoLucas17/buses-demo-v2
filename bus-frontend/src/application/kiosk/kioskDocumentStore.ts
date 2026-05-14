import { create } from 'zustand';
import type { DocumentValidationRulePayload, KioskCatalog } from '@/src/domain/booking/kioskDtos';
import { kioskPortAsync } from '@/src/application/kiosk/kioskAsyncPortBridge';
import {
  loadKioskCatalog,
  primeKioskCatalogCache,
} from '@/src/application/kiosk/kioskCatalogCache';

export type KioskDocumentConfig = Pick<KioskCatalog, 'document_types' | 'document_validation'>;

/** Solo arranque en frío antes de Odoo; no sustituye reglas reales del catálogo en producción. */
const COLD_START_STALE: KioskDocumentConfig = {
  document_types: [{ code: 'DNI', label: 'DNI' }],
  document_validation: {
    DNI: {
      pattern: '^[0-9]{8}$',
      length: 8,
      description: 'DNI Perú: exactamente 8 dígitos.',
    },
  } satisfies Record<string, DocumentValidationRulePayload>,
};

function documentConfigFromCatalog(cat: KioskCatalog): KioskDocumentConfig {
  const types = cat.document_types?.length ? cat.document_types : COLD_START_STALE.document_types;
  const validation =
    cat.document_validation && Object.keys(cat.document_validation).length > 0
      ? cat.document_validation
      : COLD_START_STALE.document_validation;
  return { document_types: types, document_validation: validation };
}

function sameDocumentConfig(a: KioskDocumentConfig, b: KioskDocumentConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

type State = {
  documentConfig: KioskDocumentConfig;
  loadError: boolean;
  hasLoadedFromApi: boolean;
  load: () => Promise<void>;
};

export const useKioskDocumentStore = create<State>((set, get) => ({
  documentConfig: COLD_START_STALE,
  loadError: false,
  hasLoadedFromApi: false,
  load: async () => {
    try {
      const port = kioskPortAsync();
      const cat = await loadKioskCatalog(port);
      const next = documentConfigFromCatalog(cat);
      const prev = get().documentConfig;
      if (sameDocumentConfig(prev, next)) {
        set({ loadError: false, hasLoadedFromApi: true });
        return;
      }
      set({
        documentConfig: next,
        loadError: false,
        hasLoadedFromApi: true,
      });
    } catch {
      console.error(
        '[kiosk] No se pudo cargar el catálogo de documentos desde Odoo. Se usan reglas mínimas hasta la próxima carga.'
      );
      set({
        documentConfig: COLD_START_STALE,
        loadError: true,
        hasLoadedFromApi: true,
      });
    }
  },
}));

export function hydrateKioskDocumentFromCatalog(cat: KioskCatalog): void {
  primeKioskCatalogCache(cat);
  const next = documentConfigFromCatalog(cat);
  useKioskDocumentStore.setState({
    documentConfig: next,
    loadError: false,
    hasLoadedFromApi: true,
  });
}

export function getFallbackDocumentConfig(): KioskDocumentConfig {
  return COLD_START_STALE;
}
