import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import type { KioskCatalog } from '@/src/domain/booking/kioskDtos';
import { CATALOG_TTL_MS } from '@/src/application/kiosk/cacheTtl';
import { kioskQueryClient } from '@/src/application/kiosk/query/createQueryClient';
import { kioskQueryKeys } from '@/src/application/kiosk/query/queryKeys';

/** Catálogo Odoo: una sola red por sesión de navegación típica; TTL evita datos obsoletos en kioscos largos. */

let memory: { catalog: KioskCatalog; loadedAt: number } | null = null;
let inflight: Promise<KioskCatalog> | null = null;

async function fetchCatalogWithRetries(port: KioskBookingPort): Promise<KioskCatalog> {
  let last: unknown;
  const delays = [0, 350, 900];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      await new Promise(r => setTimeout(r, delays[attempt]));
    }
    try {
      await port.ensureSession();
      /**
       * Preferimos el catálogo enriquecido si el adaptador lo expone — incluye
       * `themed_destinations` + `popular_routes` que Rumi usa para recomendar
       * destinos. El adaptador hace fallback al plano si el backend no tiene
       * el endpoint; acá no hay que distinguir.
       */
      if (typeof port.getCatalogRich === 'function') {
        return await port.getCatalogRich();
      }
      return await port.getCatalog();
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/**
 * Catálogo kiosco (ciudades, ventana de fechas, tipos de documento): deduplicación en vuelo + memoria TTL.
 * Toda la UI debe usar esto en lugar de `port.getCatalog()` directo.
 */
export function loadKioskCatalog(port: KioskBookingPort): Promise<KioskCatalog> {
  const now = Date.now();
  if (memory && now - memory.loadedAt < CATALOG_TTL_MS) {
    return Promise.resolve(memory.catalog);
  }
  if (!inflight) {
    inflight = fetchCatalogWithRetries(port)
      .then(cat => {
        memory = { catalog: cat, loadedAt: Date.now() };
        return cat;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Cuando el catálogo ya llegó por otra vía (p. ej. hidratar document store tras `getCatalog`). */
export function primeKioskCatalogCache(catalog: KioskCatalog): void {
  memory = { catalog, loadedAt: Date.now() };
}

export function invalidateKioskCatalogCache(): void {
  memory = null;
  inflight = null;
  void kioskQueryClient.invalidateQueries({ queryKey: kioskQueryKeys.catalog() });
}

/** Si el catálogo ya está en memoria (p. ej. tras precarga al iniciar), la UI puede pintar sin esperar red. */
export function getKioskCatalogCachedSync(): KioskCatalog | null {
  const now = Date.now();
  if (memory && now - memory.loadedAt < CATALOG_TTL_MS) {
    return memory.catalog;
  }
  return null;
}
