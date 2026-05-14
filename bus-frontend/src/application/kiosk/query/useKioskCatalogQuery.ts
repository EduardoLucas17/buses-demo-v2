import { useQuery } from '@tanstack/react-query';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { loadKioskCatalog } from '@/src/application/kiosk/kioskCatalogCache';
import { CATALOG_TTL_MS } from '@/src/application/kiosk/cacheTtl';
import { kioskQueryKeys } from '@/src/application/kiosk/query/queryKeys';
import { kioskStaleTimes } from '@/src/application/kiosk/query/createQueryClient';

/** Catálogo Odoo (ciudades, fechas, documentos): comparte caché con `loadKioskCatalog`. */
export function useKioskCatalogQuery() {
  const port = useKioskBooking();
  return useQuery({
    queryKey: kioskQueryKeys.catalog(),
    queryFn: () => loadKioskCatalog(port),
    staleTime: kioskStaleTimes.catalog,
    gcTime: CATALOG_TTL_MS * 2,
  });
}
