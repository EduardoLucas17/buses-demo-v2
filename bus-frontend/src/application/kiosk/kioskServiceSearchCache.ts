import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import type { KioskServiceSearchResult } from '@/src/domain/booking/kioskDtos';
import { SERVICE_SEARCH_CACHE_TTL_MS } from '@/src/application/kiosk/cacheTtl';
import { kioskQueryClient } from '@/src/application/kiosk/query/createQueryClient';
import { kioskQueryKeys } from '@/src/application/kiosk/query/queryKeys';

/** Resultados de `service_search` por misma ruta/fechas: evita golpear Odoo al cambiar de pantalla o volver al listado. */

const memory = new Map<string, { result: KioskServiceSearchResult; loadedAt: number }>();
const inflight = new Map<string, Promise<KioskServiceSearchResult>>();

function cacheKey(params: {
  originId: number;
  destId: number;
  journeyDate: string;
  returnDate?: string;
}): string {
  return `${params.originId}|${params.destId}|${params.journeyDate}|${params.returnDate ?? ''}`;
}

async function fetchWithRetries(
  fn: () => Promise<KioskServiceSearchResult>
): Promise<KioskServiceSearchResult> {
  let last: unknown;
  const delays = [0, 400, 1000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      await new Promise(r => setTimeout(r, delays[attempt]));
    }
    try {
      return await fn();
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/**
 * Misma firma que `port.searchServices`, con caché en memoria + peticiones en vuelo deduplicadas + reintentos.
 */
export function loadServiceSearchCached(
  port: KioskBookingPort,
  params: {
    originId: number;
    destId: number;
    journeyDate: string;
    returnDate?: string;
  }
): Promise<KioskServiceSearchResult> {
  const key = cacheKey(params);
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && now - hit.loadedAt < SERVICE_SEARCH_CACHE_TTL_MS) {
    return Promise.resolve(hit.result);
  }

  let pending = inflight.get(key);
  if (!pending) {
    pending = fetchWithRetries(() => port.searchServices(params))
      .then(result => {
        memory.set(key, { result, loadedAt: Date.now() });
        return result;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, pending);
  }
  return pending;
}

export function invalidateServiceSearchCache(): void {
  memory.clear();
  inflight.clear();
  void kioskQueryClient.invalidateQueries({ queryKey: kioskQueryKeys.serviceSearch.all() });
}

/** Lectura síncrona del mismo caché que `loadServiceSearchCached` (p. ej. al montar el listado tras prefetch). */
export function getServiceSearchCachedSync(params: {
  originId: number;
  destId: number;
  journeyDate: string;
  returnDate?: string;
}): KioskServiceSearchResult | null {
  const key = cacheKey(params);
  const hit = memory.get(key);
  const now = Date.now();
  if (hit && now - hit.loadedAt < SERVICE_SEARCH_CACHE_TTL_MS) {
    return hit.result;
  }
  return null;
}
