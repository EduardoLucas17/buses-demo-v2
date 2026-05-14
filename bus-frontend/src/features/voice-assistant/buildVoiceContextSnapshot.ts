import { useViajeStore } from '@/src/application/viaje/viajeStore';
import { getKioskCatalogCachedSync } from '@/src/application/kiosk/kioskCatalogCache';
import { getServiceSearchCachedSync } from '@/src/application/kiosk/kioskServiceSearchCache';
import { dateInfoToIsoDate } from '@/src/application/kiosk/dateInfoToIsoDate';
import { paymentTripTotalPen } from '@/src/features/payment/paymentTripTotal';
import type { Bus } from '@/src/domain/booking/types';
import type { KioskAssistantVoiceProfileId } from '@/src/features/voice-assistant/local-tts/voiceProfiles';

/** Cantidad de servicios en caché para la pata actual (ida o vuelta). Útil tras `run_service_search`. */
export function getVoiceBusListCountFromStore(): number {
  const s = useViajeStore.getState();
  if (s.originStopId == null || s.destinationStopId == null || !s.date) return 0;
  try {
    const journeyDate = dateInfoToIsoDate(s.date);
    const returnDateIso =
      s.roundTrip && s.returnDate ? dateInfoToIsoDate(s.returnDate) : undefined;
    const cached = getServiceSearchCachedSync({
      originId: s.originStopId,
      destId: s.destinationStopId,
      journeyDate,
      returnDate: returnDateIso,
    });
    if (!cached) return 0;
    const list = s.bookingLeg === 'return' ? cached.return_trips : cached.outbound;
    return list.length;
  } catch {
    return 0;
  }
}

export function getVoiceBusListForCurrentLeg(): Bus[] {
  return cachedLegBusList();
}

function cachedLegBusList(): Bus[] {
  const s = useViajeStore.getState();
  if (s.originStopId == null || s.destinationStopId == null || !s.date) return [];
  try {
    const journeyDate = dateInfoToIsoDate(s.date);
    const returnDateIso =
      s.roundTrip && s.returnDate ? dateInfoToIsoDate(s.returnDate) : undefined;
    const cached = getServiceSearchCachedSync({
      originId: s.originStopId,
      destId: s.destinationStopId,
      journeyDate,
      returnDate: returnDateIso,
    });
    if (!cached) return [];
    return s.bookingLeg === 'return' ? cached.return_trips : cached.outbound;
  } catch {
    return [];
  }
}

function busListPreviewForVoice(): string[] {
  const list = cachedLegBusList();
  return list.slice(0, 8).map(b => `${b.departureTime ?? b.id} → ${b.arrivalTime ?? ''}`);
}

/** Índice 0-based + hora para que el modelo elija `select_bus_by_departure_time` o `select_bus_by_index`. */
function busDeparturesIndexedForVoice(): { index: number; departureTime: string; company: string }[] {
  return cachedLegBusList()
    .slice(0, 20)
    .map((b, index) => ({
      index,
      departureTime: b.departureTime ?? '',
      company: b.company ?? '',
    }));
}

export type VoiceContextSnapshotOptions = {
  /** Tras el saludo del panel o un turno previo: el modelo no debe repetir «Soy Moqi…». */
  moqiAlreadyIntroduced?: boolean;
  voiceProfileId?: KioskAssistantVoiceProfileId;
};

/** Contexto legible para el modelo (sin credenciales). */
export function buildVoiceContextSnapshot(options?: VoiceContextSnapshotOptions): string {
  const s = useViajeStore.getState();
  const cat = getKioskCatalogCachedSync();
  const catalogStopNames = cat?.cities.map(c => c.name) ?? [];
  const searchCityNames =
    cat?.location_zones?.map(z => (z.city_label || z.name).trim()).filter(Boolean) ?? [];
  const kioskDefaultOrigin = cat?.default_origin
    ? {
        id: cat.default_origin.id,
        name: cat.default_origin.name,
        ...(cat.default_origin.city_label
          ? { city_label: cat.default_origin.city_label }
          : {}),
      }
    : null;

  const busCount = getVoiceBusListCountFromStore();
  const busPreview = busListPreviewForVoice();
  const busDeparturesIndexed = busDeparturesIndexedForVoice();

  /**
   * Bloque de recomendaciones: `themed_destinations` + `popular_routes` del
   * catálogo enriquecido. Si el backend no expone `/catalog/rich`, queda
   * `null` y Rumi no tiene nada que recomendar (el prompt lo sabe manejar).
   */
  const recommendations =
    cat?.themed_destinations || cat?.popular_routes
      ? {
          themes: cat?.available_themes ?? [],
          byTheme: Object.fromEntries(
            Object.entries(cat?.themed_destinations ?? {}).map(([theme, rows]) => [
              theme,
              rows.map(r => r.name),
            ])
          ),
          popular: (cat?.popular_routes ?? []).map(r => ({
            destination: r.destination,
            reason: r.reason,
            ...(r.hours != null ? { hours: r.hours } : {}),
          })),
        }
      : null;

  const tripTotalPen = paymentTripTotalPen(s.passengers, s.outboundSelectedSeats, s.returnSelectedSeats);
  const tripSummary = `${s.origin ?? '?'} → ${s.destination ?? '?'} · ${s.passengers.length} pasajero(s) · total S/ ${tripTotalPen.toFixed(2)}`;

  const bus = s.bookingLeg === 'return' ? s.selectedBusReturn : s.selectedBusOutbound;
  const layout = bus?.layout;
  const voiceSeatLayout =
    layout != null
      ? {
          floorCount: layout.floorCount ?? 1,
          rowLayoutPiso1: layout.rowLayoutFloor1 ?? layout.rowLayout ?? null,
          rowLayoutPiso2: layout.rowLayoutFloor2 ?? null,
        }
      : null;

  const payerEmail = s.passengers[0]?.email?.trim() ?? '';

  return JSON.stringify(
    {
      voiceSession: {
        moqiAlreadyIntroduced: Boolean(options?.moqiAlreadyIntroduced),
        voiceProfileId: options?.voiceProfileId,
      },
      screen: s.screen,
      bookingFlow:
        'WELCOME → SEARCH (solo ciudad destino) → TERMINAL_SELECT (paradas → ida/vuelta → fechas) → BUS_LISTING → …',
      payerEmailFromPassengers: payerEmail,
      origin: s.origin,
      destination: s.destination,
      originZoneId: s.originZoneId,
      destinationZoneId: s.destinationZoneId,
      /** Parada configurada en Odoo para ESTE tótem (misma que puede estar ya en `origin`). */
      kioskDefaultOrigin,
      originStopId: s.originStopId,
      destinationStopId: s.destinationStopId,
      date: s.date,
      roundTrip: s.roundTrip,
      returnDate: s.returnDate,
      bookingLeg: s.bookingLeg,
      selectedBusOutboundId: s.selectedBusOutbound?.id,
      selectedBusReturnId: s.selectedBusReturn?.id,
      selectedSeatIds: s.selectedSeats.map(x => x.id),
      selectedSeatCount: s.selectedSeats.length,
      seatMapCount: s.seats.length,
      passengersCount: s.passengers.length,
      tripTotalPen,
      tripSummary,
      outboundHoldId: s.outboundHoldId,
      /** Ciudades del paso SEARCH (`bus.point`). Para `set_destination` / `set_origin` suele bastar esto. */
      searchCityNames: searchCityNames.slice(0, 40),
      /** Nombres de paradas (`bus.droping.point`) — si el usuario nombra un terminal concreto. */
      catalogStopNames: catalogStopNames.slice(0, 40),
      busListCount: busCount,
      busListPreview: busPreview,
      /** Salidas visibles (misma pata ida/vuelta) con índice para voz / hora exacta. */
      busDeparturesIndexed,
      voiceSeatLayout,
      seatsOnFloor1: s.seats.filter(x => x.floor === 1).length,
      seatsOnFloor2: s.seats.filter(x => x.floor === 2).length,
      /** Recomendaciones curadas (bus_catalog_rich) — null si backend viejo. */
      recommendations,
    },
    null,
    0
  );
}
