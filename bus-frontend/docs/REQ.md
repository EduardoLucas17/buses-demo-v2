# REQ — Contrato de datos para el backend (kiosco de venta)

**Referencia de código:** `src/domain/booking/types.ts`, `src/features/ticket-lookup/types.ts`, `src/application/viaje/viajeReducer.ts`, `src/domain/booking/seatPricing.ts`.  
**Estado actual:** el kiosco **no** llama a API real; usa mocks (`src/data/mockData.ts`, `BusListing`, pago demo, `MOCK_TICKETS`). Este documento lista **qué debe poder pedir y enviar** el cliente cuando exista backend.

**Transporte sugerido:** JSON sobre HTTPS (REST) o **JSON-RPC 2.0** (p. ej. Odoo). Los nombres de campos siguen el modelo del front; el backend puede mapear a su modelo interno.

---

## 1. Resumen de necesidades

| Área | Qué debe resolver el backend |
|------|------------------------------|
| Catálogo | Ciudades/terminales, imágenes opcionales, códigos IATA-like. |
| Calendario | Fechas vendibles, restricciones (mín/máx), zona horaria explícita. |
| Búsqueda | Servicios por origen, destino, fecha ida y opcional ida/vuelta → lista de salidas. |
| Detalle salida | `service_id`, horarios, precios por categoría, amenities, ocupación estimada, andén, etc. |
| Plano de bus | Plantilla (pisos, filas, pasillo) + **asientos** con id estable, categoría, disponibilidad en tiempo casi real. |
| Reserva | Hold temporal (asientos bloqueados), TTL, `hold_id`. |
| Pasajeros | Por asiento: documento, nombres; validaciones acordadas (p. ej. DNI Perú 8 dígitos). |
| Pago | Confirmar método (billetera / POS), monto total del servidor, id de transacción, estado. |
| Post-venta | Consulta de ticket por documento o código de reserva. |

**Límites que ya asume la UI:** máx. **5 asientos** por operación; moneda mostrada **PEN (S/)**; temporizador de pago inicial **300 s** (`PAYMENT_TIMER_INITIAL_SECONDS`) — el backend debe devolver **TTL coherente** con la reserva o el checkout.

---

## 2. Tipos alineados con el cliente (referencia)

### 2.1 Ciudad (`City`)

| Campo | Tipo | Notas |
|-------|------|--------|
| `name` | string | Nombre para mostrar. |
| `code` | string | Código corto (ej. `LIM`). |
| `img` | string (URL) | Opcional; si no hay, el front puede usar placeholder. |

**Solicitar al backend:** lista de ciudades activas para origen/destino.

---

### 2.2 Fechas en búsqueda

El estado usa `DateInfo` (`label`, `day`, `month` en formato abreviado tipo `ENE`). Para API se recomienda:

- **Enviar al backend:** fechas en **ISO 8601** solo fecha (`YYYY-MM-DD`) o con zona (`America/Lima`).
- **Recibir:** lo mismo; el front convierte a etiquetas locales.

Campos lógicos:

| Concepto | Request típico |
|----------|----------------|
| Ida | `departure_date` |
| Vuelta (si `round_trip`) | `return_date` ≥ ida |

---

### 2.3 Servicio / fila de listado (`Bus`)

| Campo | Tipo | Obligatorio UI |
|-------|------|----------------|
| `id` | string | **Sí** — debe ser el **`service_id`** de la salida (persistir al elegir bus). |
| `company` | string | Sí |
| `departureTime` | string | Sí (texto o `HH:mm`) |
| `arrivalTime` | string | Sí |
| `duration` | string | Sí |
| `price.standard` | number | Sí (PEN) |
| `price.premium` | number | Sí (PEN) |
| `amenities` | string[] | Opcional |
| `seatsAvailable` | number | Opcional (barra de ocupación) |
| `totalSeats` | number | Opcional |
| `platform` | string | Opcional (andén) |
| `baggage` | string | Opcional |
| `snackIncluded` | boolean | Opcional |
| `rating` | number | Opcional |
| `reviewsCount` | number | Opcional |
| `direct` | boolean | Opcional (sin escalas) |

**Solicitar al backend:** `GET/POST …/search` con origen, destino, `departure_date`, `round_trip`, `return_date` opcional → array de objetos tipo `Bus`.

Si hay **ida y vuelta**, definir si cada fila incluye solo ida o si el backend devuelve pares; el front hoy modela **un** destino y fechas ida/vuelta en estado global — acordar si hace falta **`return_service_id`** por reserva.

---

### 2.4 Asiento (`Seat`)

| Campo | Tipo | Notas |
|-------|------|--------|
| `id` | string | Id único en el servicio (ej. `5A`, `12A`). |
| `type` | `standard` \| `premium` | Categoría de tarifa. |
| `status` | `available` \| `occupied` | En servidor; `selected` es solo estado local del kiosco. |
| `floor` | `1` \| `2` | Planta del bus. |

**Solicitar al backend:** plano completo para un `service_id` (y `return_service_id` si aplica). Tras **hold**, solo el backend garantiza disponibilidad; el front refresca o recibe push/polling.

**Precios:** deben ser **consistentes** con `price.standard` / `price.premium` del listado (hoy `seatPricing.ts` duplica valores fijos; en integración deben venir del servicio o de reglas del backend).

---

### 2.5 Pasajero (`Passenger`)

| Campo | Tipo | Notas |
|-------|------|--------|
| `seatId` | string | Enlaza con `Seat.id`. |
| `dni` | string | UI: 8 dígitos (Perú); validación final en backend. |
| `nombre` | string | |
| `apellido` | string | |

**Enviar al backend:** array de pasajeros al confirmar datos + pago, con `service_id`, `hold_id` si existe, y asientos finales.

---

### 2.6 Pago (comportamiento actual vs backend)

Hoy el front simula:

- **Tarjeta:** espera lógica de POS (timeout ~10 s) y marca éxito.
- **Celular / Yape:** teléfono 9 dígitos + código de seguridad 6 dígitos; demo fija en código.

**Solicitar al backend (contrato orientativo):**

| Dato | Descripción |
|------|-------------|
| `hold_id` o `order_id` | Reserva previa. |
| `total_amount` | **Monto autoritativo** (PEN); debe coincidir con suma de tarifas por asiento del servidor. |
| `currency` | `PEN` |
| `payment_method` | `card_pos` \| `wallet` \| … |
| Metadatos POS | `terminal_id`, `authorization_code`, `receipt_id` (según proveedor). |
| Metadatos wallet | `phone`, `provider` (Yape/Plin/…), `transaction_id` del gateway. |

**Respuesta:** `payment_status` (`pending` \| `paid` \| `failed`), `ticket_ids` o URLs de tickets, mensaje de error codificado.

---

### 2.7 Consulta de ticket (`TicketInfo`)

| Campo | Tipo |
|-------|------|
| `dni` | string |
| `passengerName` | string |
| `origin`, `destination` | string |
| `departureTime`, `arrivalTime` | string |
| `departureDate` | string |
| `seatNumber` | string |
| `seatType` | `standard` \| `premium` |
| `busCompany` | string |
| `busPlate` | string |
| `gate` | string |
| `duration` | string |
| `status` | `confirmed` \| `used` \| `pending` |

**Solicitar al backend:** búsqueda por **DNI** (8 dígitos) y/o **código de reserva**; devolver uno o varios viajes; errores si no existe o formato inválido.

---

## 3. Flujo de reserva (hold → pasajeros → pago)

1. **Buscar** servicios → guardar `service_id` elegido (y vuelta si aplica).
2. **Plano:** obtener asientos; opcional **crear hold** al seleccionar (o al pulsar “continuar”).
3. **Hold request (ejemplo de carga):**

```json
{
  "service_id": "string",
  "return_service_id": null,
  "seat_ids": ["5A", "5B"],
  "ttl_seconds": 300
}
```

**Respuesta esperada:** `hold_id`, `expires_at`, mismo plano con asientos bloqueados para ese hold, **total** calculado.

4. **Liberar hold** si el usuario cancela o expira.
5. **Confirmar pasajeros** + **pago** en un paso o dos, según diseño del backend.

El cliente debe alinear **`timeLeft`** en pantalla de pago con la caducidad real del hold o de la orden.

---

## 4. Tabla rápida: endpoint ↔ datos

| Necesidad | Entrada mínima | Salida mínima |
|-----------|----------------|---------------|
| Ciudades | — | `{ cities: City[] }` |
| Reglas de calendario | origen/destino opcional | `min_date`, `max_date`, blackout |
| Salidas | origen, destino, fecha ida, ida/vuelta, fecha vuelta | `Bus[]` con `id` = `service_id` |
| Plano + precios | `service_id` | `Seat[]` + totales por categoría si aplica |
| Crear hold | `service_id`, `seat_ids`, opcional vuelta | `hold_id`, `expires_at`, `total_pen` |
| Liberar hold | `hold_id` | ok |
| Registrar pasajeros | `hold_id`, `passengers[]` | validación, errores por campo |
| Cobrar | `hold_id`, datos de pago | tickets, comprobante, estado |
| Consulta ticket | DNI y/o código | `TicketInfo` o lista |

---

## 5. Errores y códigos (pedir al backend)

Definir catálogo estable, por ejemplo:

- Sin asientos / asiento ya vendido  
- Hold expirado o inválido  
- Documento inválido  
- Monto no coincide  
- Pasarela rechazada / timeout POS  
- Servicio cancelado  

Incluir **código máquina** + **mensaje** localizable.

---

## 6. JSON-RPC 2.0 (Odoo u homólogo)

Si el stack es Odoo, las llamadas suelen seguir `execute_kw` sobre modelos/métodos concretos. Ejemplo de **forma** (ajustar DB, uid, modelo y argumentos reales):

```json
{
  "jsonrpc": "2.0",
  "method": "call",
  "params": {
    "service": "object",
    "method": "execute_kw",
    "args": [
      "nombre_base_datos",
      1,
      "contraseña_o_token",
      "nombre.modulo.modelo",
      "metodo_publico",
      [],
      {}
    ]
  },
  "id": 1
}
```

Autenticación (`common.authenticate` o API key) y nombres exactos los define el equipo backend.

---

## 7. Entregables que debe facilitar el equipo backend

1. **URL base** (staging + producción) y **autenticación** (token, API key, OAuth, etc.).  
2. **OpenAPI/Swagger** o documento equivalente con **ejemplos** request/response por operación.  
3. **Catálogo de códigos de error** y política de reintentos (pagos, holds).  
4. **Zona horaria** y formato de fechas acordado (ISO).  
5. Contrato de **webhooks** si hay notificación asíncrona de pago (opcional).  
6. **Entorno de pruebas** con datos ficticios y tarjetas/OTP de sandbox si aplica.

---

## 8. Brecha actual en el código del kiosco (para integración)

- No se guarda **`service_id`** al elegir un bus en `BusListing`.  
- Los asientos vienen de **`INITIAL_SEATS`** genérico, no del servicio elegido.  
- **Precios** en `seatPricing.ts` son constantes locales.  
- **Pago** y **consulta ticket** son demos sin red.  
- El temporizador de pago es local; debe sincronizarse con **expiración del hold** del servidor.

Estos puntos son los que el equipo front cerrará cuando exista el contrato real descrito arriba.
