# Guía de despliegue — kiosco Rapitech

Pasos manuales para pasar de `git clone` a un kiosco corriendo en
producción con voz, pagos y venta. Los automatismos del repo cubren el
resto (build Vite, empaquetado Electron, módulos Odoo).

## 1) Credenciales que **nunca** van en el bundle

El audit de ruflo encontró que el frontend horneaba API keys y login
Odoo en el `.asar` de Electron. Se corrigió en el commit
[`0b037fe`](https://github.com/anthropics/apps) moviéndolos a dos
ubicaciones fuera del bundle. Este es el orden correcto de despliegue:

### 1.1) Clave de IA → módulo Rapitech IA (una sola para toda la empresa)

La clave ahora vive en el **módulo `rapitech_ai`** que ya usan WhatsApp
y otros consumidores — una sola clave por compañía, no dos parámetros
distintos para el mismo proveedor. El voice planner del kiosco la lee
de ahí.

Configuración (una vez por compañía):

```
Odoo → Rapitech IA → Configuración
├── Compañía:      (la tuya; por defecto toma `env.company`)
├── Proveedor:     Google Gemini   (o OpenAI / Anthropic — ver abajo)
├── Clave API:     xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
├── Modelo Gemini: gemini-2.5-flash   (default; cambiá si hace falta)
└── Temperatura:   0.7               (el kiosco ignora este valor cuando
                                      ya definió su propio tono)
```

El endpoint del kiosco (`POST /rapitech/kiosk/voice_plan`) llama a
`rapitech.ai.configuration.generate_structured_reply()` forzando el
modo **JSON estricto** (`responseMimeType: 'application/json'` para
Gemini, `response_format: json_object` para proveedores OpenAI-compatibles;
Anthropic todavía no está soportado en modo JSON — si usás Claude,
cambiá el proveedor a Gemini u OpenAI en ese registro).

Si falta la config o la clave, `/rapitech/kiosk/voice_plan` devuelve
`UserError` explícito y Rumi queda mudo — el kiosco sigue vendiendo sin
voz.

### 1.2) Credenciales Odoo → archivo fuera del bundle en cada kiosco

En cada dispositivo físico, crear/editar este archivo después de
desempaquetar el Electron:

```
electron/odoo-upstream.json
```

Contenido:
```json
{
  "upstream": "https://odoo.tu-dominio.com",
  "login": "kiosco-lima-01@rapitech.com",
  "password": "⟨password del usuario del kiosco⟩",
  "db": "rapitech_bus"
}
```

Consideraciones:
- El usuario **debe** pertenecer al grupo «API kiosco Rapitech»
  (`dev_bus_booking_management_system.group_rapitech_kiosk_api`) — sin
  eso los endpoints `/rapitech/kiosk/*` devuelven `AccessError`.
- Un usuario por kiosco (no compartir credenciales entre dispositivos;
  así si uno se compromete, se revoca solo ese).
- `.gitignore` ya excluye `odoo-upstream.json` — nunca va al repo.
- El build Vite preserva los campos `login`/`password` existentes al
  escribir el `upstream`; podés regenerar el bundle sin perder las
  credenciales.

### 1.3) Desarrollo (dev / localhost)

En dev se acepta la ruta antigua vía `.env`:

```
VITE_ODOO_BASE_PATH=/odoo
VITE_ODOO_PROXY_TARGET=http://127.0.0.1:8021
VITE_ODOO_DB=odoo
VITE_ODOO_LOGIN=admin
VITE_ODOO_PASSWORD=admin
```

**Importante**: no usar `VITE_ODOO_PASSWORD` en builds de producción.
Vite inlina esas variables en el bundle al compilar. El `vite.config.ts`
emite un warning fuerte en `mode === 'production'` cuando detecta
estas vars.

## 2) Módulos Odoo a instalar

Orden (cada uno depende del anterior salvo `rapitech_whatsapp`):
1. `dev_bus_booking_management_system` — core
2. `rapitech_bus_kiosk_api` — endpoints HTTP + proxy de voz Gemini
3. `rapitech_mercado_pago` — Yape + tarjetas
4. `rapitech_mercado_pago_whatsapp` — notificaciones post-venta
5. `rapitech_context_kiosk` — contexto adicional del kiosco
6. `rapitech_whatsapp` — canal WhatsApp

## 3) Ruta feliz para verificar

Después de cargar credenciales y reiniciar el kiosco:

1. Boot → pantalla `WELCOME`.
2. Tocar el robot → panel Rumi abre.
3. Decir «quiero ir a Moquegua hoy a las 9 pm».
4. Rumi debe dispatchear `set_destination` + `set_departure_date` +
   `run_service_search` y mostrar listado.
5. Seleccionar asiento, datos de pasajero, pagar con Yape.

Si Rumi no responde:
- Revisar `docker compose logs web | grep voice_plan` en el backend.
- Verificar `rapitech.gemini.api_key` en Parámetros del sistema.
- Verificar que el usuario del kiosco pertenezca al grupo API.

Si el kiosco no autentica contra Odoo:
- `odoo-upstream.json` existe y tiene `login` + `password`.
- Preload IPC expone `window.electronKiosk.odooCredentials` — chequear
  en DevTools (solo en `--dev`).

## 4) Rotación de credenciales

- **Gemini**: rotar la key en Google AI Studio → actualizar
  `rapitech.gemini.api_key` en Odoo → nada que desplegar en el kiosco.
- **Odoo login**: cambiar password en Odoo → editar
  `odoo-upstream.json` en el kiosco → reiniciar Electron.
- **Mercado Pago**: access token en `ir.config_parameter` de
  `rapitech_mercado_pago` (documentar aparte — no toca este repo).

---

## Hallazgos de auditoría atendidos en este batch

El audit de ruflo (ver [ARCHITECTURE.md](./ARCHITECTURE.md)) dejó una
lista ordenada por severidad. Lo cerrado en este sprint:

| Severidad | Id  | Fix                                                                                                    |
| --------- | --- | ------------------------------------------------------------------------------------------------------ |
| 🔴        | C1  | Gemini key + Odoo creds fuera del bundle (endpoint proxy + Electron runtime config)                    |
| 🔴        | C2  | Starter: `useVoiceRobotDrag` extraído de `VoiceRobotAssistant.tsx` — 1416 → 1251 LoC                   |
| 🟠        | H1  | ReDoS fix en `passengerValidation`: regex con límite de longitud + try/catch + timeout de compilación  |
| 🟠        | H2  | `loadMercadoPagoSdk` ahora pinea versión + SRI integrity                                               |
| 🟠        | H3  | JSON-RPC error ya no filtra los primeros 120 chars del cuerpo del servidor                             |
| 🟡        | M1  | Prompt injection: `system_instruction` separado de `contents` en el endpoint Gemini                    |
| 🟡        | M2  | `Math.random()` fallback eliminado — solo `crypto.randomUUID()` para idempotency                       |
| 🟡        | M6  | Helper compartido `kioskUuid()` reemplaza la duplicación Payment + MercadoPagoBrick                    |
| 🟢        | L1  | Perfil de voz migrado de `localStorage` a `sessionStorage` (no persiste entre usuarios del kiosco)     |

Pendientes para próximos sprints (mayores refactors):

| Id | Qué                                                                                       |
| -- | ----------------------------------------------------------------------------------------- |
| C2 | Terminar de partir `VoiceRobotAssistant` (useVoiceIdleWarmup + lifecycle del panel)       |
| C3 | `Payment.tsx` 1046 LoC → Yape + tarjeta + invoice + countdown como hooks/componentes      |
| H4 | `application/` importando `features/` — invertir dependencias                             |
| H5 | Switch gigante de `voiceExecutor` → registry de handlers (OCP)                            |
| H6 | Screens > 500 LoC (PassengerData, SeatSelection, TerminalSelect) → partir por subdominio  |
| M3 | Providers/Warmup mezclando UI + orquestación                                              |
| M4 | `components/screens/` fuera de su feature → ownership difuso                              |
| M5 | `viajeReducerCases.ts` 440 LoC → partir por subdominio                                    |
| M7 | `kioskBookingPortRegistry` service-locator mutable → Provider injected                    |
| L2 | `voiceExecutor` llama internals de seat-selection / passenger-data cross-feature          |
| L3 | Barrel files grandes (`types.ts`, `kioskDtos.ts` 563 LoC) → partir por subdominio         |
