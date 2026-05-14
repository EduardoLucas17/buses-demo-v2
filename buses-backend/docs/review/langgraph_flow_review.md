# Revisión READ-ONLY del flujo LangGraph (venta de pasajes + kiosk)

Fecha: 2026-05-11
Reviewer: langgraph-reviewer
Scope: addons rapitech_bot_engine, rapitech_bot_bus_booking, rapitech_bot_persona,
rapitech_kiosk_bot_bus, rapitech_kiosk_brand, rapitech_bus_kiosk_api,
rapitech_whatsapp_ai, rapitech_whatsapp_bot_bus.
Modo: read-only. NO se modificó ningún archivo del proyecto.

---

## 1. Resumen ejecutivo

**El flujo cumple el objetivo de vender pasajes: PARCIAL.**

La arquitectura es sólida: separación engine / dominio / canal por AbstractModel,
router 100% determinístico (no LLM), checkpointer Postgres reusando la conexión
Odoo, INTAKE mega-extractor (1 LLM call llena N slots), Strategy pattern para
renderers por canal (WhatsApp vs kiosk), 23 nodos pequeños fáciles de auditar.
Hay disambig de terminales, modo INQUIRY antes de la compra, refund automático
si bus_sell falla post-cobro Yape.

**Pero** hay 5 problemas BLOQUEANTES que rompen ventas reales hoy (no en
hipotéticos): fechas hardcodeadas a abril 2026 en los few-shots NLU, ausencia
de guard contra fechas pasadas / fuera de rango, OTP Yape persistido para
siempre en checkpoints, monto $0 silencioso si falta `trip_price_pen`,
y desalineación funcional entre el path **legacy** del voice planner (que
tiene un system prompt de 200 líneas finamente afinado) y el path **LangGraph**
(que lo bypassa por completo). Para el canal **kiosk**, este último punto es
casi seguro la raíz del reporte del usuario: "el bot se equivoca al escuchar
o no entiende el flujo".

Recomendación de prioridad: arreglar los 5 BLOQUEANTES antes de exponer el
toggle `rapitech.kiosk_voice.use_langgraph=true` a kioscos en producción.

---

## 2. Diagrama textual del grafo

Topología real (compilada por `compile_booking_graph` en `bus_booking/graph/builder.py:67`):

```
                            ┌─────────────────────┐
                            │       START         │
                            └──────────┬──────────┘
                                       │
                                       ▼
                            ┌─────────────────────┐
                            │      INTAKE         │  (siempre primero)
                            └──────────┬──────────┘
                                       │  add_conditional_edges(route)
                                       ▼
                            ┌──────────────────────┐
                            │  router determinístico │  (state → next node)
                            └──────────┬───────────┘
                                       │
        ┌──────────────┬───────────────┼───────────────┬────────────────┬─────────────┐
        ▼              ▼               ▼               ▼                ▼             ▼
  COLLECT_ORIGIN_CITY  COLLECT_DESTINATION_CITY  COLLECT_DATE  SEARCH_TRIPS  …      NEEDS_HUMAN
        │              │               │               │                │             │
        ▼              ▼               ▼               ▼                ▼             ▼
      _continue_or_end (END si nodo dejó last_outbound o attachments; sino vuelve al router)
```

Cada nodo (excepto INTAKE) usa `_continue_or_end`:
- Si dejó `last_outbound` no vacío → fin de turn (mensaje al cliente).
- Si dejó `attachments` → fin de turn.
- Si NO dejó nada → re-rutea al siguiente nodo (encadena turns silenciosos).

### Orden lógico del router (de `bus_booking/graph/router.py`):

```
needs_human → NEEDS_HUMAN
error_count > 5 → NEEDS_HUMAN
inquiry_mode → INQUIRY
!origin_city → COLLECT_ORIGIN_CITY
!destination_city → COLLECT_DESTINATION_CITY
!travel_date → COLLECT_DATE
!trip_id:
  has_multiple_origin_terminals && !origin_terminal → DISAMBIG_TERMINAL_ORIGIN
  has_multiple_dest_terminals && !destination_terminal → DISAMBIG_TERMINAL_DEST
  trip_options? → PICK_TRIP
  default → SEARCH_TRIPS
!passenger_count → COLLECT_PAX_COUNT
!floor_preference → COLLECT_FLOOR
!seat_map_sent → SHOW_SEAT_MAP
any pax sin seat → COLLECT_SEATS
any pax sin DNI/nombre/confirmación → PAX_LOOP_DNI / LOOKUP / CONFIRM_NAME
!email → COLLECT_EMAIL
!cellphone_confirmed → CONFIRM_CELLPHONE
!verifier_passed → SUMMARY_VERIFIER
!payment_method → CHOOSE_PAYMENT_METHOD
payment_method=yape:
  booking_code → COMPLETE
  !yape_phone_confirmed → CONFIRM_YAPE_PHONE
  !yape_otp → COLLECT_OTP (=YAPE_INSTRUCTIONS)
  → CREATE_BOOKING
payment_method=card:
  booking_code → COMPLETE
  → CARD_CHECKOUT_URL (re-envía URL existente o genera nueva)
booking_code → COMPLETE
default → CREATE_BOOKING
```

### Path multi-canal

- WhatsApp: `rapitech.bot.whatsapp.bus.invoke()` (heredera de `rapitech.bot.bus_booking`) inyecta `WhatsappBusRenderer` en config. Thread_id = remote_jid (JID persistente).
- Kiosk: `rapitech.bot.kiosk.bus.invoke()` inyecta `KioskBusRenderer`. Thread_id = `kiosk:{device_id}:{session_uuid}` (efímero). Pero el adapter de voz hardcodea `device_id='unknown'`.
- Mismos 23 nodos. La divergencia es solo en los métodos del renderer: `show_seat_map`, `create_booking`, `payment_instructions`, `card_checkout_url`.

---

## 3. Issues clasificados

### BLOQUEANTES

**B1. Fechas hardcodeadas en los few-shot NLU**
- Files: `addons/rapitech_bot_bus_booking/graph/schemas.py:389-402`, `nodes/collect_date.py:34`.
- Problema: `DateExtraction.NLU_EXAMPLES` codifica fechas absolutas en abril 2026 (`'mañana' → '2026-04-27'`, `'hoy' → '2026-04-26'`). El hint del nodo dice `'Año actual: 2026'`. Hoy es 2026-05-11; el LLM verá los ejemplos como anclas y devolverá fechas en abril en lugar de mayo.
- Impacto: cliente dice "mañana" → bot agenda fecha pasada → `search_trips` devuelve vacío → cliente cae en loop o `needs_human`.
- Riesgo: ventas perdidas masivas en consultas con fechas relativas (mañana, viernes, próxima semana). En kiosk, el cliente típicamente dice "para hoy" / "ahorita" / "mañana", así que la regresión es 100% en el caso más común.

**B2. No hay validación de fecha contra rango operativo**
- File: `addons/rapitech_bot_bus_booking/graph/nodes/collect_date.py:36-49`.
- Problema: cualquier ISO date que el LLM devuelva se acepta. Sin guard de "no en pasado" ni "no > 90 días futuros" (el hint menciona 90 días pero no lo enforce).
- Impacto: se aceptan fechas absurdas; `search_trips` da vacío y el cliente no recibe explicación clara (ve `no_trips_found.j2` que no menciona "la fecha es del pasado").
- Riesgo: combinado con B1, sella el bug — el cliente nunca sabrá que dijo "mañana" pero el bot agendó abril 27.

**B3. OTP Yape persiste en el checkpoint para siempre**
- File: `addons/rapitech_bot_bus_booking/graph/state.py:171`, `nodes/create_booking.py`.
- Problema: `state['yape_otp']` se setea cuando el cliente da el código. Después del cobro APROBADO, el nodo `create_booking` NO limpia el campo (solo lo nullifica si el cobro fue rechazado, líneas 124-140). El checkpoint Postgres queda con el OTP en claro permanentemente.
- Impacto: si la tabla `checkpoints` o sus blobs filtran (backup, log, replica), un OTP histórico expone una credencial puntual del cliente. Además — independientemente de la breach — guardar OTPs es contra norma PCI-like.
- Riesgo: legal / compliance. CRÍTICO.

**B4. Monto S/ 0.00 silencioso si falta `trip_price_pen`**
- Files: `helpers/format.py:42-55`, `nodes/card_checkout_url.py:69-77`, `nodes/create_booking.py:94-98`.
- Problema: `compute_total_amount` devuelve string `'a confirmar'` cuando no puede calcular. En el nodo de pago, `float('a confirmar')` lanza `ValueError`, capturado por el `except` que setea `amount = 0.0`. MP recibe un pago de S/ 0.00 (que en sandbox PUEDE aprobar — "approved con monto 0").
- Impacto: en condiciones de carrera con el `state` (ej: reinicio entre `SEARCH_TRIPS` que setea `trip_price_pen` y `CREATE_BOOKING`, o si la búsqueda devuelve trips sin `price_pen` o con `0` en el catálogo), se cobra 0 y se emite ticket válido. Pérdida directa de revenue.
- Riesgo: financiero. Difícil de detectar porque el bot dice "Reserva confirmada, total S/ 0".

**B5. Kiosk LangGraph bypassa el system prompt voice_planner (200 líneas afinadas)**
- Files: `addons/rapitech_bus_kiosk_api/data/voice_planner_system_prompt.txt` (legacy), `addons/rapitech_kiosk_bot_bus/models/voice_langgraph_adapter.py` (nuevo path).
- Problema: el voice planner legacy tiene un system prompt finísimo (estilo, brevedad TTS, fallbacks por pantalla, regla anti-autointroducción, manejo de DNI con escaneo no dictado, formato de respuestas comerciales). Cuando `rapitech.kiosk_voice.use_langgraph=true`, la voice_service salta TODO ese prompt y va al adapter LangGraph, que solo pasa `transcript` al INTAKE genérico. Pierde:
  - Brevedad (~15-22 palabras) — los templates Jinja del bus_booking responden con párrafos largos con `*bold*` que el `KioskBusRenderer._strip_markdown` sanitiza pero el TONO sigue siendo "WhatsApp".
  - "No dictes DNI, escanealo" — los templates de PAX_LOOP_DNI dicen "¿Cuál es tu DNI? (8 dígitos)" → el cliente intenta DICTARLO en voz alta y la transcripción falla.
  - Anti-loop "no preguntes ciudad si la pantalla ya pasó SEARCH" — los nodos no saben en qué `screen` del kiosk está el cliente.
  - "voiceProfileId seller-pe" tone — Moqui (persona default) tiene tono whatsapp.
- Impacto: este punto es casi seguro la raíz directa del reporte del usuario ("comete errores al escuchar o no entiende el flujo"). Los templates Jinja, escritos para WhatsApp, suenan extraños en TTS y le piden al cliente cosas (DNI dictado, fechas tipeadas, "elige terminal") que en kiosk son irrelevantes o anti-flujo.
- Riesgo: UX kiosk roto si el feature flag está en true.

### GRAVES

**G1. PII en checkpoint sin cifrado-a-rest a nivel app**
- File: `addons/rapitech_bot_engine/graph/checkpointer.py`.
- Problema: el `PostgresSaver` persiste el state completo (DNIs, nombres completos, emails, números de celular, eventualmente OTPs por B3) en `checkpoints` / `checkpoint_blobs`. Sin cifrado a nivel aplicación. La protección depende del cifrado-a-rest del cluster Postgres (si está activado).
- Mitigación parcial: `LoggingMiddleware._redact_state` redacta solo `last_inbound`/`last_outbound` antes de loguear; el state persistido NO se redacta (no podríamos persistir si lo hiciéramos).
- Recomendación: cifrar columnas sensibles o cifrar el blob completo con una clave gestionada por Odoo (rotable). Mínimo: limpiar `yape_otp` post-aprobación.

**G2. Conexión Postgres del checkpointer sin pool**
- File: `addons/rapitech_bot_engine/graph/checkpointer.py:94-97`.
- Problema: `Connection.connect(dsn, autocommit=True)` se abre una sola vez y se reusa para toda la vida del proceso. Bajo concurrencia (varios workers Odoo + varios usuarios simultáneos), todos comparten 1 socket → contention.
- Impacto: a mediana carga, los `invoke()` se serializan en el checkpointer, no en Odoo. Si Yape responde lento, otros usuarios esperan.
- Mitigación posible: usar `ConnectionPool` de `psycopg_pool` con max_size acorde al worker count.

**G3. Router devuelve siempre `CARD_CHECKOUT_URL` en ambas ramas (dead code)**
- File: `addons/rapitech_bot_bus_booking/graph/router.py:132-139`.
- Problema: el `if not state.get('payment_link_url')` y el else apuntan al mismo nodo. No es bug runtime, pero es código muerto que confunde y oculta intención.
- Impacto: mantenibilidad. Un dev que lo lea pensará que hay un diferencial real.

**G4. `pick_trip` heurística de hora limitada**
- File: `addons/rapitech_bot_bus_booking/graph/nodes/pick_trip.py:20-53`.
- Problema: regex `_TIME_RE` no maneja "9 y media", "9:30 pm" (sí, pero el regex marca `(\d{2})?` solo después de `:`), "21h30", "nueve de la noche" (sí maneja "noche" pero solo si hay número), "9.30am". Cliente con expresiones cotidianas → bot listará 3 cercanos pero no toma decisión.
- Impacto: turn extra por horario, baja conversión.

**G5. Concurrencia: race entre webhook MP y user turn**
- Files: webhook MP (no leí su path completo en esta revisión) + `nodes/card_checkout_url.py` + `nodes/create_booking.py`.
- Problema: el flow card espera el webhook MP. El webhook setea `booking_code` (asumido). Si el cliente escribe entre que el webhook llegó y el next turn, el state puede no estar persistido aún → router cree que sigue esperando y vuelve a `CARD_CHECKOUT_URL` (que verifica `payment_link_url` y reenvía URL viejo). No leí el código de procesado del webhook MP — verificar que use `_update_checkpoint` con el `thread_id` correcto y commit transaccional.
- Recomendación: revisar `rapitech_mercado_pago_whatsapp_buses` para confirmar.

**G6. Adapter kiosk voz: device_id hardcoded a 'unknown'**
- File: `addons/rapitech_kiosk_bot_bus/models/voice_langgraph_adapter.py:102`.
- Problema: `thread_id = f'kiosk:unknown:{sid}'`. Ningún kiosko envía su device_id. Todas las sesiones comparten prefijo `kiosk:unknown:*`. Si se quiere cron-cleanup por device o métricas por device, no es posible.
- Impacto: telemetría/operación. Menor que B5 pero relacionado.

**G7. Modo inquiry: cliente pregunta + se ofrece compra, pero el bot puede repetir SEARCH_TRIPS**
- File: `addons/rapitech_bot_bus_booking/graph/nodes/inquiry.py:74-86`.
- Problema: cuando `needs_terminal_choice=True` en inquiry, el nodo hace una SEGUNDA llamada a `tool_search_trips` con el primer terminal de la lista — pero si no encuentra, devuelve "no tengo viajes" aunque sí hay (con otro terminal). Cliente puede creer que la ruta no existe.
- Impacto: respuesta "no hay" incorrecta. Lost inquiry → menos chances de pull-through a compra.

**G8. `_DESTINATION_TAGS` hardcodeado divergente del catálogo real**
- Files: `bus_booking/graph/schemas.py:374-381` vs `bus_kiosk_api/models/rapitech_kiosk_service_rich.py:30-56`.
- Problema: hay DOS sets de categorías → ciudades hardcodeadas, **distintos**. El de schemas.py se usa para recomendar destinos en bus_booking; el de service_rich.py se usa para el contexto del voice planner legacy. Divergencia silenciosa.
- Impacto: la misma query "playas del norte" puede mapear a diferentes ciudades según qué módulo la atienda. Aún más si una ciudad sale del catálogo `bus.point`.

### MENORES

**M1. `RetryMiddleware.time.sleep` bloquea el thread Odoo.** No es problema en sync engine pero limita capacidad de un worker.

**M2. `LoggingMiddleware` redacta solo last_inbound/last_outbound.** Estado completo en logs si alguien sube level a DEBUG.

**M3. `_get_initial_state` en delta-mode pierde `state_extra` si hay snapshot.** En `rapitech.bot.engine.invoke()` líneas 222-232: cuando hay snapshot existente, se manda solo `{'last_inbound': inbound}`. Si el caller pasó `state_extra` (ej: company_id actualizado), se descarta para el invoke pero NO se hace `update_state` previo. Riesgo bajo (los state_extra suelen ser estables por thread).

**M4. `tool_search_trips` sin time-limit.** Si `bus.trip` tiene millones de filas y el query es lento, no hay timeout — Odoo cuelga.

**M5. `LLM con few-shot examples en español con tildes mezcladas.** Algunos ejemplos del INTAKE usan tildes ("buen día"), otros no ("buen dia"). Inconsistencia menor.

**M6. NameConfirmation: si LLM devuelve `intent='confirm'` y NO hay `full_name` (caso raro), el código cae al `retry_unparsed`.** Bien manejado, pero podría loguear warning.

**M7. `intake.py` "Cambio de pax count" trunca pasajeros existentes** (línea 200-205). Si el cliente sube de 1→3 pasajeros y baja a 2, perdió el pax #3 (esperable); pero si sube de 3→4 y luego dice "2", se pierden los datos de pax 3 y 4 — bien — pero también limpia `seat_map_sent` (correcto, debe re-elegir asientos).

**M8. `confirm_cellphone` parsea remote_jid con regex.** OK porque es identifier técnico, no habla. Bien documentado.

**M9. `PostgresSaver.setup()` ya no se llama si las tablas existen.** OK — pero si el schema de PostgresSaver cambia entre versiones de `langgraph-checkpoint-postgres`, no se migra. Riesgo en update.

**M10. `INQUIRY` arma mensaje con `*Lima*` (markdown WhatsApp).** En kiosk, el `KioskBusRenderer` no envuelve el output de INQUIRY (porque el renderer solo override 4 métodos: show_seat_map, create_booking, payment_instructions, card_checkout_url). El texto de INQUIRY pasa SIN strip de markdown al TTS del kiosk.

**M11. `SUMMARY_VERIFIER` mensaje genérico `needs_human` cuando hay issues.** Pierde el detalle ("falta email", "pax #2 incompleto") — solo loguea. Cliente queda en NEEDS_HUMAN sin explicación.

**M12. `mp_external_reference` usa `int(time.time())` — referencia distinta por llamada.** Si CARD_CHECKOUT_URL llama provider.mercado_pago dos veces (regenerar URL), el segundo `ext_ref` es distinto. El webhook MP que vuelva con el primer `ext_ref` matchea contra el state que TIENE el `mp_external_reference` actual (= segundo). Mismatch. Felizmente el código actual NO regenera URL si ya existe `payment_link_url`. Pero si la lógica cambia, romperá silenciosamente.

**M13. Templates Jinja con markdown WhatsApp ubicuos.** `*bold*`, `_italic_`, emojis. Kiosk los sanitiza vía `_strip_markdown` SOLO en los métodos del renderer; los nodos que llaman `render(...)` directo (la mayoría) salen con markdown al kiosk.

**M14. `IsPersonaResolved` cae a fallback Moqui silenciosamente.** Si el cliente tenía persona custom y la BD pierde la fila, todos los mensajes pasan a Moqui sin alertar.

**M15. `existing_pax = existing_pax[:new_pcount]` en INTAKE corrección** descarta pax sin limpiar `seat_map_sent`. Si el cliente reduce pax_count, los asientos elegidos quedan listed in pax restantes — OK; pero si elimina pax que ya tenían DNI, los DNI se pierden sin confirmar (UX).

---

## 4. Riesgos específicos para venta de pasajes (WhatsApp)

1. **Fechas relativas erróneas (B1+B2)**: alta probabilidad de que cliente reciba "no hay viajes" para fecha que sí tiene viajes, simplemente porque el LLM agendó abril en lugar de mayo. Conversión cae cuando hay frases comunes ("mañana", "el viernes", "para hoy").
2. **Cobro $0 silencioso (B4)**: si bus.trip catalog tiene price_pen=null o 0 para algún viaje, el bot emite ticket con S/ 0. Pérdida 100% del revenue de ese viaje.
3. **PII y OTPs persistentes (B3+G1)**: una incidencia de leak de checkpoints Postgres expone DNIs históricos y OTPs Yape de algún cliente. Mitigable.
4. **Mensajes en loop esperando webhook MP (G5)**: si el webhook MP llega delayed y el cliente vuelve a escribir, el bot puede re-enviar el link MP en lugar de avanzar.
5. **Recomendaciones de destinos inconsistentes (G8)**: WhatsApp y kiosk usan tablas distintas hardcoded.
6. **Markdown roto si Evolution cambia formato (M13)**: si el peer downstream no respeta `*bold*`, el cliente ve `*Lima*` literal.

## 5. Riesgos específicos para kiosk

1. **Path LangGraph activo sin tuning de TTS (B5)** ← raíz casi segura del reporte del usuario. Los templates fueron escritos para WhatsApp; en TTS suenan mal, son largos, piden DNI dictado, no usan `set_screen`, no respetan `voiceSession.moqiAlreadyIntroduced`.
2. **Markdown en INQUIRY y otros nodos no override por renderer (M10, M13)**: TTS dice "asterisco Lima asterisco" si el provider no sanitiza.
3. **Thread_id sin device_id (G6)**: imposible aislar sesiones por kiosko físico. Si dos clientes en kioskos distintos generan el mismo hash de context_json (rarísimo pero posible), comparten state.
4. **Adapter solo emite acciones para 8 slots y los 18 screens del frontend** (`_SLOT_TO_ACTION`, `_STEP_TO_SCREEN`). No emite `set_screen` para SEARCH (origen-search es uno de los iniciales), no maneja `highlight_search_field`, `set_one_way`, `select_first_available_seats`, etc. → frontend recibe `set_origin_search` pero el voice planner legacy esperaba `set_origin` + `set_screen TERMINAL_SELECT`. Posible regresión UX (transiciones de pantalla incompletas).
5. **`feature flag` ON en producción sin rollback rápido**: la flag `rapitech.kiosk_voice.use_langgraph` está en `ir.config_parameter`. Si se prendió por error, no hay alerta — solo se nota cuando el usuario reporta "el bot rompe".
6. **Inquiry mode en kiosk poco útil**: en kiosk el cliente está físicamente frente al tótem para COMPRAR. Inquiry mode probablemente debería forzarse a `False` desde el adapter.

---

## 6. Recomendaciones (sin aplicar nada)

### Para los 5 BLOQUEANTES (prioridad inmediata)

1. **B1 → fecha relativa al hoy real**.
   - Pasar `date.today().isoformat()` como variable al hint del `extract` en `collect_date` Y en INTAKE.
   - Quitar las fechas absolutas de los `NLU_EXAMPLES` de `DateExtraction` (dejarlos como descripción genérica "fecha del próximo X" → "X días en el futuro relativo a hoy"). El few-shot debe enseñar EL FORMATO, no los valores.

2. **B2 → guard explícito**.
   - En `collect_date.py`, después de parsear, validar `parsed.iso_date` con `date.fromisoformat(...)` y rechazar si está en pasado o > 90 días futuro. Mensaje claro: "La fecha {X} ya pasó / es muy lejana. Indícame otra."

3. **B3 → limpiar OTP post-aprobación**.
   - En `nodes/create_booking.py`, después del cobro APROBADO y bus_sell exitoso, agregar `'yape_otp': None` al delta.
   - Además: scrubear el checkpoint via `_update_checkpoint` cuando se marca `COMPLETE`.

4. **B4 → fallar fuerte si monto inválido**.
   - En `helpers/format.py`, `compute_total_amount` retorna `None` cuando no puede calcular (en lugar de string).
   - En `nodes/create_booking.py` y `card_checkout_url.py`, si `amount is None or amount <= 0`, ir a `NEEDS_HUMAN` sin invocar a MP.

5. **B5 → no usar LangGraph en kiosk hasta paridad**.
   - **Decisión de producto**: mantener `rapitech.kiosk_voice.use_langgraph=false` hasta que:
     - Los templates Jinja tengan variantes `kiosk/` (texto breve, sin markdown, TTS-friendly).
     - El `KioskBusRenderer` override TODOS los métodos que producen `last_outbound`, no solo 4.
     - El adapter emita las acciones que el frontend espera (`set_screen TERMINAL_SELECT` después de set_destination, etc).
     - Los nodos que piden DNI usen un mensaje "escanea tu DNI en el lector" cuando el canal es kiosk (vía renderer).
     - Skip de INQUIRY mode en kiosk.
   - **Alternativa rápida**: pasar el system prompt `voice_planner_system_prompt.txt` al INTAKE como `skill` cuando channel=kiosk, para que el LLM module su respuesta. No es óptimo pero recupera buena parte del tono.

### Para los GRAVES

- **G1**: cifrar `checkpoint_blobs` con `Fernet` (key en `ir.config_parameter`, rotable). Caro de implementar — discutir con seguridad.
- **G2**: migrar `Connection` a `psycopg_pool.ConnectionPool(min_size=2, max_size=worker_count*2)`.
- **G3**: simplificar router branch (un solo `return 'CARD_CHECKOUT_URL'`).
- **G4**: completar regex `pick_trip` o derivarlo a NLU.
- **G5**: auditar el handler del webhook MP en `rapitech_mercado_pago_whatsapp_buses` (no parte del scope de esta revisión).
- **G6**: el frontend debe enviar `device_id` (parte de `context_json` ya tiene el `originStopId` — agregar `device_id`).
- **G7**: si `needs_terminal_choice`, intentar ambos terminales (no solo el primero) o sumar resultados.
- **G8**: unificar `_DESTINATION_TAGS` en un solo lugar (`bus_kiosk_api.rapitech_kiosk_service_rich` parece más completo) y consumirlo desde ambos módulos.

### Para los MENORES

- Mover NLU a async / batch para mitigar M1.
- Sanitize markdown en `OutputRenderer.__init_subclass__` para canales no-markdown.
- Agregar timeout SQL en `tool_search_trips` (M4).
- Logging útil en SUMMARY_VERIFIER (M11).

### Observación arquitectónica

- El engine `build_graph()` genérico (`rapitech_bot_engine/graph/builder.py`) **NO se usa**: el dominio bus_booking implementa su propio `compile_booking_graph()`. Es deuda — el engine genérico nunca fue exercised en producción, y si otro dominio quisiera reusarlo, probablemente descubriría que su patrón START→router→handler→router no encaja con el patrón "encadenar nodos silenciosos en el mismo turn" que sí funciona en booking. Recomendación: o eliminar el genérico o reescribirlo basado en el patrón validado del booking.
- El `rapitech_bot_persona` añade una capa que en la práctica solo aporta `bot_name`, `emoji_set` y un `closing_extras`. El tone se ignora en los nodos (no se usa el `tone` ni `persona_prompt` en los templates Jinja). Es overhead conceptual; podría inlinearse en `bus_booking`.

---

## 7. Estado del esfuerzo de migración

Del `__init__.py` de `nodes/` (líneas 9-20), la migración del bot fue planificada en fases F-ARCH.3.d1 a F-ARCH.3.d8 (todas marcadas como completadas en el comentario). Hay referencias a fases futuras F-ARCH.4, F-ARCH.5, F-ARCH.6, F-ARCH.7 mencionando "templates por canal", "PDF voucher", "absorber rapitech_context_kiosk". Algunas de estas tareas siguen pendientes:

- F-ARCH.4/.5 (templates por canal) → NO hecho. Los templates Jinja siguen siendo únicos con markdown WhatsApp.
- F-ARCH.6 (eliminar `rapitech_context_kiosk`) → PARCIAL. El módulo fue absorbido (manifest comentado) pero el código sigue importándose desde `addons/rapitech_bot_bus_booking/models/rapitech_kiosk_tools.py` (renombrado pero con la misma factoría de tools).
- F-ARCH.7 (PDF voucher en booking_complete) → NO hecho.

Esto explica por qué el flujo en kiosk se siente "a mitad de camino": la separación de canal existe a nivel renderer pero no a nivel templates.
