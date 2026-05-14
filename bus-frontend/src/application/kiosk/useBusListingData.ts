import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useKioskBooking } from '@/src/application/kiosk/KioskBookingContext';
import { dateInfoToIsoDate } from '@/src/application/kiosk/dateInfoToIsoDate';
import { useViajeStore } from '@/src/application/viaje/viajeStore';
import {
  getServiceSearchCachedSync,
  loadServiceSearchCached,
} from '@/src/application/kiosk/kioskServiceSearchCache';
import { getKioskUserFacingError } from '@/src/application/kiosk/kioskUserFacingError';
import { recordKioskTelemetry } from '@/src/application/kiosk/kioskTelemetry';
import { kioskQueryKeys, type ServiceSearchQueryParams } from '@/src/application/kiosk/query/queryKeys';
import { kioskStaleTimes } from '@/src/application/kiosk/query/createQueryClient';
import type { Bus } from '@/src/domain/booking/types';

export interface BusListingDataState {
  buses: Bus[];
  loading: boolean;
  error: string | null;
}

/**
 * Listado de servicios desde Odoo (`service_search`), vía TanStack Query + caché legacy.
 */
export function useBusListingData(): BusListingDataState {
  const { t } = useTranslation();
  const port = useKioskBooking();
  const {
    bookingLeg,
    originStopId,
    destinationStopId,
    date,
    returnDate,
    roundTrip,
  } = useViajeStore(
    useShallow(s => ({
      bookingLeg: s.bookingLeg,
      originStopId: s.originStopId,
      destinationStopId: s.destinationStopId,
      date: s.date,
      returnDate: s.returnDate,
      roundTrip: s.roundTrip,
    }))
  );

  const isReturn = bookingLeg === 'return';

  const searchParams = useMemo((): ServiceSearchQueryParams | null => {
    if (
      originStopId == null ||
      destinationStopId == null ||
      !date ||
      (roundTrip && !returnDate)
    ) {
      return null;
    }
    return {
      originId: originStopId,
      destId: destinationStopId,
      journeyDate: dateInfoToIsoDate(date),
      returnDate: roundTrip && returnDate ? dateInfoToIsoDate(returnDate) : undefined,
    };
  }, [originStopId, destinationStopId, date, returnDate, roundTrip]);

  const cached = searchParams ? getServiceSearchCachedSync(searchParams) : null;

  const query = useQuery({
    queryKey: searchParams
      ? kioskQueryKeys.serviceSearch.detail(searchParams)
      : ['kiosk', 'serviceSearch', 'skipped'],
    queryFn: () => loadServiceSearchCached(port, searchParams!),
    enabled: searchParams != null,
    staleTime: kioskStaleTimes.serviceSearch,
    initialData: cached ?? undefined,
  });

  const buses = useMemo(() => {
    if (!query.data) return [];
    return isReturn ? query.data.return_trips : query.data.outbound;
  }, [query.data, isReturn]);

  useEffect(() => {
    if (query.isError) {
      recordKioskTelemetry({ kind: 'error', step: 'bus_listing' });
    }
  }, [query.isError]);

  if (!searchParams) {
    return {
      buses: [],
      loading: false,
      error: t('busListing.missingSearchParams'),
    };
  }

  return {
    buses,
    loading: query.isPending && !query.data,
    error: query.isError
      ? getKioskUserFacingError(t, query.error, 'busListing.loadError')
      : null,
  };
}
