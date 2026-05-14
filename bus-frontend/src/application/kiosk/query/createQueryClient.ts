import { QueryClient } from '@tanstack/react-query';
import { CATALOG_TTL_MS, SERVICE_SEARCH_CACHE_TTL_MS } from '@/src/application/kiosk/cacheTtl';

/** Re-export para hooks (`staleTime`) alineados con `cacheTtl.ts`. */
export const kioskStaleTimes = {
  catalog: CATALOG_TTL_MS,
  serviceSearch: SERVICE_SEARCH_CACHE_TTL_MS,
} as const;

/**
 * Cliente global del kiosco (invalidación desde cachés legacy sin hooks).
 * TTL alineados con `cacheTtl.ts` / cachés en memoria.
 */
export const kioskQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
