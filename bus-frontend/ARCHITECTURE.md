# bus-frontend — Architecture

Kiosk SPA para venta de pasajes de bus. React 19 + Vite + Electron, con backend Odoo vía JSON-RPC. Diseñada para pantallas táctiles en formato portrait (1080×1920). Este documento describe la estructura de `src/`.

## Principios

- **Hexagonal**: `domain/` (puro) ← `application/` (orquestación + stores) ← `infrastructure/` (adaptadores Odoo). UI en `components/` + `features/`.
- **Feature-first**: cada funcionalidad (`booking`, `payment`, `seat-selection`, `voice-assistant`, …) agrupa sus propios subcomponentes y hooks.
- **Ports & adapters**: `KioskBookingPort` (domain) define el contrato; `OdooKioskAdapter` (infrastructure) lo implementa. La composición ocurre en `main.tsx` y se registra en un singleton.
- **State**: Zustand para estado global (`viajeStore`, stores kiosk), TanStack Query para caché de datos remotos, context para inyección del port.

## Mapa de carpetas

### `src/` (raíz)
- `main.tsx` — entry point. Registra el `OdooKioskAdapter`, monta `KioskQueryProvider` + `KioskBookingProvider`, renderiza `<App/>`.
- `App.tsx` — shell de la SPA: header, stepper, router de pantallas por `screen`, overlays globales (timer, modal de expiración, loading layer, asistente de voz).
- `index.css` — Tailwind + reset.
- `vite-env.d.ts` — tipos de `import.meta.env` (todas las `VITE_*`) + `window.electronKiosk`.

### `domain/` — capa de dominio (pura, sin dependencias de framework)
- `booking/types.ts` — entidades raíz: `Seat`, `Passenger`, `Bus`, `Screen`, `DateInfo`, `ViajeState`, `ViajeAction`.
- `booking/kioskDtos.ts` — DTOs alineados con Odoo (`KioskCatalog`, `KioskSeatMap*`, `KioskSellResult`, `KioskMercadoPago*`, `KioskTicketLookupRow`). Incluye normalizadores (`normalizeKioskCatalog`, `mapOdooSeatMapResponse`).
- `booking/ports/KioskBookingPort.ts` — contrato de aplicación: `ensureSession`, `getCatalog`, `searchServices`, `getSeatMap`, `holdCreate/Release`, `kioskSell`, `mercadoPago*`, `ticket/passengerLookup`.
- `booking/seatMap*.ts` — normalización y contrato del plano de asientos (`seatMapWire`, `seatMapNormalize`, `seatMapMallaNormalized`, `kioskSeatMapMallaContract`).
- `booking/{formatTime,dateInfo,tripSummaryText,tripSchedule}.ts` — helpers de fecha/hora.
- `booking/{paymentContactValidation,yapeFormValidation,emailDomainSuggestions}.ts` — validación pura de entradas de contacto/pago.
- `booking/mercadoPagoRejection.ts` — mapeo de códigos de rechazo MP a mensajes.
- `booking/{odooSellPayload,seatPricing,holdReservation}.ts` — reglas puras de construcción de payloads y precios.

### `application/` — casos de uso y orquestación
- `application/viaje/` — reductor de flujo de reserva.
  - `viajeStore.ts` (Zustand), `viajeReducer*.ts` (reducer + casos), `viajeSelectors.ts`, `useViaje.ts`, `PaymentTimer.tsx` (timer global).
- `application/kiosk/` — estado y orquestación del tótem.
  - Caches: `kioskCatalogCache`, `kioskSeatMapCache`, `kioskServiceSearchCache`, `kioskDataCaches`, `cacheTtl`.
  - Stores UI: `kioskUiStore`, `kioskLoadingLayerStore`, `kioskStaleHelpStore`, `kioskDocumentStore`, `kioskAiHighlightStore`, `kioskVoiceSessionStore`.
  - Providers/componentes infra-lite: `KioskBookingContext.tsx`, `KioskCatalogWarmup.tsx`.
  - Registro del port: `kioskBookingPortRegistry.ts`.
  - Bootstrap: `bootstrapKioskBackend.ts` (abre sesión Odoo al arranque).
  - Telemetría: `kioskTelemetry.ts` (sessionStorage-backed queue).
  - Loader de seat-map: `useSeatMapLoader.ts`, `useBusListingData.ts`.
  - Errores presentables: `kioskUserFacingError.ts`.
  - `application/kiosk/query/` — TanStack Query (`createQueryClient`, `queryKeys`, `KioskQueryProvider`, `useKioskCatalogQuery`).

### `infrastructure/` — adaptadores
- `infrastructure/odoo/odooJsonRpcClient.ts` — cliente JSON-RPC 2.0 (fetch, `credentials: 'include'`).
- `infrastructure/odoo/odooKioskAdapter.ts` — implementa `KioskBookingPort` llamando a `/rapitech/kiosk/*`.
- `infrastructure/odoo/odooSessionErrors.ts` — detección de expiración de sesión para retry.
- `infrastructure/kiosk/kioskBookingFactory.ts` — factoría del adaptador Odoo (composición).

### `config/`
- `config/env.ts` — resolución de `getOdooJsonRpcRoot()` y `getKioskEnv()` según modo (Vite dev, Electron empaquetado, file://). Única fuente de URLs.

### `components/` — UI genérica y screens
- `components/screens/` — pantallas del flujo: `Welcome`, `TerminalSelect`, `Search`, `BusListing`, `SeatSelection`, `PassengerData`, `Payment`, `TicketLookup`. Lazy-loaded desde `App.tsx`.
- `components/layout/` — `Header`, `Sidebar`, `BookingFlowStepper`.
- `components/ui/` — `VirtualKeyboard`, `KioskFullScreenLoadingOverlay`, `KioskBrandedLoading`, `ScrollMoreHint`, `TokenShowcase`.
- `components/branding/` — `KioskCompanyLogo`.
- `components/kiosk/` — overlays de ciclo de vida: `ReservationExpiredModal`, `RouteLoadingBridge`, `KioskLoadingLayer`.
- `components/Language/LanguageSwitcher.tsx` — selector i18n.

### `features/` — lógica por funcionalidad
Cada subcarpeta agrupa hooks, utilidades y componentes propios de la feature:
- `features/search/` — UI + lógica de búsqueda (origen/destino/fechas/ida-y-vuelta, chips rápidos, teclado).
- `features/bus-listing/` — tarjetas de servicios/buses, chips de amenidades, formato de precio.
- `features/seat-selection/` — plano de asientos (malla scrollable, fixtures, heurísticas `pickSeatsByPreference`, leyenda, skeleton).
- `features/passenger-data/` — tarjeta de pasajero, validación (`passengerValidation`), captura HID/OCR de DNI.
- `features/payment/` — orquestación de pago.
  - `mercadoPago/` — carga dinámica del SDK, Brick de tarjeta, token Yape.
  - `components/` — overlays, bloques de checkout, banner de alerta, campos de contacto.
  - `hooks/usePaymentFooterDots.ts` — animación de "loading".
- `features/ticket-lookup/` — consulta/reimpresión de boletos.
- `features/booking/components/CalendarModal.tsx` — modal de calendario compartido.
- `features/kiosk/components/KioskRailPickList.tsx` — lista tipo rail.
- `features/kiosk-stale-help/` — banda de ayuda cuando el usuario se queda inactivo en una pantalla.
- `features/voice-assistant/` — asistente de voz "Moqi".
  - `VoiceRobotAssistant.tsx` — componente principal (flotante + panel + TTS + mic).
  - `voiceGeminiPlanner.ts` — llama a Gemini con system prompt (`voiceGeminiPlanner.prompt.txt`).
  - `voiceExecutor.ts` — ejecuta el plan (setear origen/destino/fechas, seleccionar asientos, etc.).
  - `matchCityFromCatalog.ts`, `voiceBusDepartureMatch.ts`, `voiceUserDepartureTime.ts` — matchers de transcripción → entidades.
  - `useVoiceSpeechRecognition.ts` — wrapper de Web Speech API.
  - `local-tts/` — TTS local (Web Speech `speechSynthesis`): perfiles, provider, engine, hook.
  - `WavingRobot.tsx` — avatar animado.
  - `voiceKioskEvents.ts` — constantes de eventos (pub/sub `window.dispatchEvent`).
  - `moqiSpeakUpEscalation.ts`, `scheduleResumeMicAfterAssistantTts.ts`, `moqiPanelSnapshot.ts`, `voiceMoqiLog.ts` — heurísticas y persistencia de panel.

### `shared/` — utilidades transversales
- `shared/a11y/` — `usePrefersReducedMotion`, `screenTransition` (motion presets).
- `shared/layout/shellClasses.ts` — clases Tailwind del shell.
- `shared/ui/kioskFooterClasses.ts` — clases compartidas del footer.

### `hooks/`
- `hooks/useGSAPAnimation.ts` — wrapper genérico GSAP + cleanup.

### `design-system/`
- `design-system/tokens.ts` — tokens (colores, tipografías, sombras) consumidos por `TokenShowcase` y componentes.

### `i18n/` + `locales/`
- `i18n/i18n.ts` — configuración i18next (detección, fallback es-PE).
- `locales/{en,es}/translation.json` — bundles de traducción.

### `assets/`
- `assets/animations/` — JSON/imagenes de animaciones del asistente/loading.

### `types/`
- `types/index.ts` — barril de tipos legacy / bridge (reexporta de `domain/`).

## Flujo de datos (feliz camino)

1. **Bootstrap** (`main.tsx`): registra `OdooKioskAdapter` → `bootstrapKioskBackend()` autentica sesión Odoo.
2. **Welcome → Search**: `KioskCatalogWarmup` prefetch catálogo (`/rapitech/kiosk/catalog`). Usuario navega con `viajeReducer`.
3. **Bus listing**: `searchServices` en puerto → lista de `Bus`.
4. **Seat selection**: `useSeatMapLoader` → `getSeatMap`. Selecciones en `viajeStore.outboundSelectedSeats`.
5. **Passenger data**: captura/valida (DNI, pasaporte, C.E.). HID capture opcional.
6. **Payment**: `holdCreate` → renderiza `MercadoPagoBrick` (tarjeta) o flujo Yape. Token MP → `mercadoPagoProcessPayment` → `kioskSell`.
7. **Ticket lookup**: consulta por documento + reimpresión.
8. **Voice assistant**: paralelo a todo. Transcripción → Gemini → plan JSON → `voiceExecutor` dispatch `ViajeAction`.

## Decisiones notables

- **Zustand + reducer** en lugar de Redux: el `viajeStore` delega a una función pura `viajeReducer` para facilitar tests.
- **TanStack Query** cachea catálogo y búsquedas con TTLs configurados en `createQueryClient`.
- **Screens como `lazy`** para code-splitting (First Paint más rápido en Welcome).
- **Portrait fijo 1080×1920** (ver memoria del proyecto); `max-w-[1080px]` + `h-dvh`.
- **Electron bridge**: `window.electronKiosk?.apiBaseUrl` permite que el main process proxyfique Odoo sin depender del proxy de Vite.

## Puntos calientes detectados (ver auditoría)

- Secretos en bundle (`VITE_ODOO_PASSWORD`, `VITE_GEMINI_API_KEY`).
- SDK MP sin SRI.
- `VoiceRobotAssistant.tsx` y `Payment.tsx` como god-components.
- `application/` importa de `features/` (dirección inversa).
- Screens fuera de su feature (`components/screens/*` vs `features/*`).
