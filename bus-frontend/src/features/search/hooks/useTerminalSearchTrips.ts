import { useCallback, useState } from 'react';
import type { TFunction } from 'i18next';
import { useMutation } from '@tanstack/react-query';
import { loadServiceSearchCached } from '@/src/application/kiosk/kioskServiceSearchCache';
import { dateInfoToIsoDate } from '@/src/application/kiosk/dateInfoToIsoDate';
import type { ServiceSearchQueryParams } from '@/src/application/kiosk/query/queryKeys';
import { getKioskUserFacingError } from '@/src/application/kiosk/kioskUserFacingError';
import type { KioskBookingPort } from '@/src/domain/booking/ports/KioskBookingPort';
import type { DateInfo } from '@/src/domain/booking/types';
import type { StopRow } from '@/src/features/search/components/TerminalStopsList';

/**
 * Orquesta la búsqueda de servicios desde `TerminalSelect`:
 * valida datos, dispara la mutation, fija origen/destino resueltos
 * en el store, navega a `BUS_LISTING` y mantiene un error visible si
 * algo revienta.
 *
 * Extraído del screen (H6 del audit ruflo) para que `TerminalSelect.tsx`
 * quede como pura composición UI. El hook no tiene conocimiento de JSX.
 */

export interface UseTerminalSearchTripsParams {
  port: KioskBookingPort;
  t: TFunction;
  canSearch: boolean;
  date: DateInfo | null;
  returnDate: DateInfo | null;
  roundTrip: boolean;
  originStopId: number | null;
  destStopId: number | null;
  originStops: StopRow[];
  destStops: StopRow[];
  setOrigin: (payload: { name: string; stopId: number }) => void;
  setDestination: (payload: { name: string; stopId: number }) => void;
  setScreen: (screen: 'BUS_LISTING') => void;
}

export interface UseTerminalSearchTripsResult {
  searchBusy: boolean;
  serviceSearchError: string | null;
  setServiceSearchError: (v: string | null) => void;
  handleSearchTrips: () => Promise<void>;
}

export function useTerminalSearchTrips(
  params: UseTerminalSearchTripsParams
): UseTerminalSearchTripsResult {
  const {
    port,
    t,
    canSearch,
    date,
    returnDate,
    roundTrip,
    originStopId,
    destStopId,
    originStops,
    destStops,
    setOrigin,
    setDestination,
    setScreen,
  } = params;

  const [serviceSearchError, setServiceSearchError] = useState<string | null>(null);

  const searchMutation = useMutation({
    mutationFn: (p: ServiceSearchQueryParams) => loadServiceSearchCached(port, p),
  });

  const handleSearchTrips = useCallback(async () => {
    if (!canSearch || !date || searchMutation.isPending) return;
    if (originStopId == null || destStopId == null) return;
    const oStop = originStops.find(s => s.id === originStopId);
    const dStop = destStops.find(s => s.id === destStopId);
    if (!oStop || !dStop) return;
    const journeyDate = dateInfoToIsoDate(date);
    const returnDateIso =
      roundTrip && returnDate ? dateInfoToIsoDate(returnDate) : undefined;
    setServiceSearchError(null);
    try {
      await searchMutation.mutateAsync({
        originId: originStopId,
        destId: destStopId,
        journeyDate,
        returnDate: returnDateIso,
      });
      setOrigin({ name: oStop.name, stopId: oStop.id });
      setDestination({ name: dStop.name, stopId: dStop.id });
      setScreen('BUS_LISTING');
    } catch (e) {
      setServiceSearchError(getKioskUserFacingError(t, e, 'busListing.loadError'));
    }
  }, [
    canSearch,
    date,
    searchMutation,
    originStopId,
    destStopId,
    originStops,
    destStops,
    setOrigin,
    setDestination,
    setScreen,
    roundTrip,
    returnDate,
    t,
  ]);

  return {
    searchBusy: searchMutation.isPending,
    serviceSearchError,
    setServiceSearchError,
    handleSearchTrips,
  };
}
