import { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildSuggestedDestinations,
  filterDestinations,
} from '@/src/features/search/searchCityQueries';
import {
  getKioskExtendedErrorReport,
} from '@/src/application/kiosk/kioskUserFacingError';
import { recordKioskTelemetry } from '@/src/application/kiosk/kioskTelemetry';
import { hydrateKioskDocumentFromCatalog } from '@/src/application/kiosk/kioskDocumentStore';
import { useKioskCatalogQuery } from '@/src/application/kiosk/query/useKioskCatalogQuery';
import type { ZoneSelectionPayload } from '@/src/domain/booking/types';
import { useViaje } from '@/src/application/viaje/useViaje';

/** Paso 1: solo ciudades; tipo de viaje (ida / ida y vuelta), fechas y paradas en TERMINAL_SELECT. */
export function useSearchScreen() {
  const { t } = useTranslation();
  const {
    state,
    setDestinationZone,
    setScreen,
    setOriginZone,
  } = useViaje();
  const screen = state.screen;
  const {
    origin,
    destination,
    roundTrip,
    originZoneId,
    destinationZoneId,
  } = state;

  const catalogQuery = useKioskCatalogQuery();
  const catalog = catalogQuery.data ?? null;
  const catalogLoading = catalogQuery.isPending && !catalogQuery.data;
  const catalogError = catalogQuery.isError
    ? getKioskExtendedErrorReport(t, catalogQuery.error, 'search.catalogLoadError')
    : null;

  const containerRef = useRef<HTMLDivElement>(null);
  const [destQuery, setDestQuery] = useState('');
  const [destError, setDestError] = useState(false);

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [keyboardField, setKeyboardField] = useState<'destination' | null>(null);

  const closeKeyboard = useCallback(() => {
    setKeyboardOpen(false);
    setKeyboardField(null);
  }, []);

  const keyboardValue = destQuery;

  /** Ciudad destino: solo `city_label` (ciudad), no nombres de terminal. */
  const zoneNamePool = useMemo(() => {
    const zones = catalog?.location_zones ?? [];
    const labels: string[] = [];
    const seen = new Set<string>();
    for (const z of zones) {
      if (z.id === originZoneId) continue;
      const lbl = (z.city_label || z.name).trim();
      if (!lbl || seen.has(lbl)) continue;
      seen.add(lbl);
      labels.push(lbl);
    }
    return labels;
  }, [catalog, originZoneId]);

  /** Origen por defecto del tótem = ciudad (`default_origin_zone_id`). */
  useEffect(() => {
    if (screen !== 'SEARCH') return;
    if (!catalog?.location_zones?.length) return;
    if (originZoneId != null) return;
    const zid = catalog.default_origin_zone_id;
    if (zid == null) return;
    const zone = catalog.location_zones.find(z => z.id === zid);
    if (!zone) return;
    setOriginZone({
      zoneId: zone.id,
      name: (zone.city_label || zone.name).trim() || zone.name,
    });
  }, [screen, catalog, originZoneId, setOriginZone]);

  useEffect(() => {
    if (destination) setDestQuery(destination);
  }, [destination]);

  useEffect(() => {
    if (catalogQuery.data) {
      hydrateKioskDocumentFromCatalog(catalogQuery.data);
    }
  }, [catalogQuery.data]);

  useEffect(() => {
    if (catalogQuery.isError) {
      recordKioskTelemetry({ kind: 'error', step: 'catalog' });
    }
  }, [catalogQuery.isError]);

  const suggestedDestinations = useMemo(
    () => buildSuggestedDestinations(origin, zoneNamePool),
    [origin, zoneNamePool]
  );

  const filteredDestinations = useMemo(
    () => filterDestinations(destQuery, origin, zoneNamePool),
    [destQuery, origin, zoneNamePool]
  );

  const selectDestinationZoneByName = useCallback(
    (cityName: string) => {
      const z = catalog?.location_zones?.find(
        x => x.city_label === cityName || x.name === cityName
      );
      if (!z) return;
      const display = (z.city_label || z.name).trim() || z.name;
      const payload: ZoneSelectionPayload = { zoneId: z.id, name: display };
      setDestinationZone(payload);
    },
    [catalog, setDestinationZone]
  );

  const handleKeyboardInput = useCallback(
    (value: string) => {
      const trimmed = value.slice(0, 64);
      if (!origin) {
        setDestError(true);
        window.setTimeout(() => setDestError(false), 2200);
        return;
      }
      setDestQuery(trimmed);
      setDestinationZone(null);
    },
    [origin, setDestinationZone]
  );

  const handleKeyboardBackspace = useCallback(() => {
    if (!origin) return;
    setDestQuery(q => q.slice(0, -1));
    setDestinationZone(null);
  }, [origin, setDestinationZone]);

  const canPickTerminals = Boolean(originZoneId && destinationZoneId);

  const handleGoToTerminalSelect = useCallback(() => {
    if (!canPickTerminals) return;
    setScreen('TERMINAL_SELECT');
  }, [canPickTerminals, setScreen]);

  const flashDestError = useCallback(() => {
    setDestError(true);
    window.setTimeout(() => setDestError(false), 2200);
  }, []);

  return {
    containerRef,
    origin,
    destination,
    date: state.date,
    roundTrip,
    returnDate: state.returnDate,
    destQuery,
    setDestQuery,
    destError,
    setDestError,
    flashDestError,
    keyboardOpen,
    setKeyboardOpen,
    keyboardField,
    setKeyboardField,
    closeKeyboard,
    keyboardValue,
    handleKeyboardInput,
    handleKeyboardBackspace,
    suggestedDestinations,
    filteredDestinations,
    selectDestinationZoneByName,
    clearDestinationZone: () => setDestinationZone(null),
    canPickTerminals,
    handleGoToTerminalSelect,
    catalog,
    catalogLoading,
    catalogError,
    originZoneId,
    destinationZoneId,
  };
}
