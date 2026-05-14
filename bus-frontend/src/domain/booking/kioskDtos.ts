/**
 * DTOs del API kiosco — barrel que re-exporta los 4 submódulos que antes
 * vivían concatenados en este mismo archivo (563 LoC, L3 del audit ruflo).
 *
 * Nuevos consumidores: importá directo del submódulo específico
 * (`kioskCatalog`, `kioskServiceSearch`, `kioskPayment`, `kioskSell`,
 * `kioskSeatMap`). Este barrel queda para migración gradual de los 12
 * consumidores actuales sin forzar un touch masivo en una sola PR.
 */

export type {
  KioskCatalog,
  KioskCatalogCity,
  KioskCatalogStopRef,
  KioskCatalogLocationZone,
  KioskCatalogDefaultOrigin,
  KioskCatalogHints,
  KioskCatalogThemedCity,
  KioskCatalogPopularRoute,
  DocumentValidationRulePayload,
} from '@/src/domain/booking/kioskCatalog';
export {
  cityLabelForZone,
  normalizeKioskCatalog,
} from '@/src/domain/booking/kioskCatalog';

export type {
  KioskServiceSearchResult,
  KioskHoldCreateResult,
} from '@/src/domain/booking/kioskServiceSearch';

export type {
  KioskMercadoPagoPublicConfig,
  KioskMercadoPagoPaymentResult,
} from '@/src/domain/booking/kioskPayment';

export type {
  KioskSellTicket,
  KioskSellResult,
  KioskPassengerLookupSource,
  KioskPassengerLookupResult,
  KioskRucLookupResult,
  KioskTicketPrintResult,
  KioskTicketLookupRow,
} from '@/src/domain/booking/kioskSell';

export type {
  KioskSeatMapMeta,
  KioskSeatMapDomain,
} from '@/src/domain/booking/kioskSeatMap';
export {
  mapOdooSeatPayloadToDomain,
  mapOdooSeatsToDomain,
  mapOdooSeatMapResponse,
} from '@/src/domain/booking/kioskSeatMap';
