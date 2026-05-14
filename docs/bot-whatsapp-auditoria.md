# Auditoría: Bot WhatsApp no responde a mensajes entrantes

**Fecha:** 2026-05-11  
**Auditor:** backend-analyst (AI agent)  
**Alcance:** Pipeline completo — desde webhook Evolution API hasta respuesta automática del bot

---

## 1. Diagrama del Pipeline WhatsApp

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        EVOLUTION API (externo)                               │
│                                                                              │
│  WhatsApp ──► Evolution API ──► POST webhook a Odoo                          │
│                                                        │                     │
└────────────────────────────────────────────────────────┼─────────────────────┘
                                                         │
                                                         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ① rapitech_whatsapp/controllers/whatsapp_webhook_controller.py              │
│                                                                              │
│  Route: /rapitech/whatsapp/incoming/{token}/messages-upsert                  │
│  ⚠️ TYPO: "messages-upsert" (falta la 's' en "messages")                    │
│                                                                              │
│  messages_upsert(token)                                                      │
│    │                                                                         │
│    └─► dispatch.handle_messages_upsert_payload(payload)                      │
│                                                                              │
└───────────────────────────────────────┬─────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ② rapitech_whatsapp/models/rapitech_whatsapp_dispatch.py (BASE)             │
│     _name = 'rapitech.whatsapp.dispatch'                                     │
│                                                                              │
│  handle_messages_upsert_payload(payload):                                    │
│    ├─ Extrae data/key/message del payload                                    │
│    ├─ Guard clause: if not remote_jid or from_me → return {received: True}   │
│    ├─ Busca config por instance_name (ilike)                                 │
│    ├─ Si no hay config → return (sin log, sin error, silencio total)         │
│    ├─ Crea registro log (rapitech.whatsapp.message)                          │
│    ├─ _handle_incoming_message(log, payload_context)                         │
│    │     └─ msg_type='text' → _handle_incoming_text_message(log, ctx)        │
│    │         └─ [BASE] return False  ← NO hace nada!                        │
│    └─ _after_incoming_message(log, payload_context)                          │
│                                                                              │
└───────────────────────────────────────┬─────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ③ rapitech_whatsapp_bot_bus/models/rapitech_whatsapp_dispatch.py            │
│     _inherit = 'rapitech.whatsapp.dispatch'  ← OVERRIDE de _handle_incoming  │
│                                                                              │
│  _handle_incoming_text_message(log, payload_context):                        │
│    ├─ Obtiene company, remote_contact del payload_context                    │
│    ├─ Guard: if not company or not remote_contact → return False             │
│    ├─ _wa_memory_config(company) → busca config por company_id               │
│    ├─ _wa_memory_state(company, remote_contact) → get-or-create state        │
│    ├─ Guard: if not state → return False                                     │
│    ├─ Dedupe: _wa_memory_is_duplicate_turn(state, log)                       │
│    ├─ ⚠️ Debounce: presence_typing_until > now → return False               │
│    ├─ ⚠️ Lock: state.acquire_lock() → if False → return False               │
│    ├─ _wa_handle_langgraph_turn(...) [PASO ④]                               │
│    ├─ _wa_memory_persist_turn(...)                                           │
│    └─ state.release_lock()                                                   │
│                                                                              │
└───────────────────────────────────────┬─────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ④ rapitech_whatsapp_bot_bus/models/rapitech_whatsapp_dispatch_langgraph.py  │
│                                                                              │
│  _wa_handle_langgraph_turn(company, remote_contact, log, ctx, text):         │
│    ├─ Bot = self.env['rapitech.bot.whatsapp.bus']                            │
│    ├─ out = Bot.invoke(text, state_extra={...}, config_extra={...})          │
│    │     └─ [PASO ⑤]                                                        │
│    ├─ Envía attachments (imágenes) vía _send_image_reply                     │
│    └─ Envía texto vía _send_text_reply                                       │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ⑤ rapitech_bot_engine/models/rapitech_bot_engine.py                         │
│     _name = 'rapitech.bot.engine'  ← Motor LangGraph agnóstico                │
│                                                                              │
│  Bot.invoke(inbound, state_extra, config_extra):                             │
│    ├─ self.build() → compila grafo con 23 nodos + router + checkpointer       │
│    ├─ _get_initial_state(inbound, state_extra) → BookingState                │
│    ├─ _resolve_thread_id(state) → remote_jid (WhatsApp) o session_uuid (kiosk)│
│    ├─ Crea config con thread_id, company_id, env, recursion_limit, renderer  │
│    ├─ Delta mode: si hay checkpoint previo, solo pasa last_inbound como delta│
│    └─ graph.invoke(invocation, config=config) → state final                  │
│                                                                              │
│  El grafo ejecuta:                                                           │
│    INTAKE → router → NODE → router → NODE → ... → __end__                    │
│    Cada nodo retorna {last_outbound, attachments, current_step, ...}          │
│                                                                              │
└───────────────────────────────────────┬─────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ⑥ rapitech_whatsapp_bot_bus/renderers/whatsapp_renderer.py                  │
│                                                                              │
│  Nodos divergentes (SHOW_SEAT_MAP, CREATE_BOOKING, etc) usan el renderer     │
│  para producir output específico de WhatsApp:                                │
│  - Texto con markdown (*bold*, _italic_, emojis)                             │
│  - Attachments: PNG (plano de asientos), PDF (voucher en futuro)             │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Hallazgos por Addon

### 2.1 `rapitech_whatsapp/controllers/` — Recepción de Webhooks

**Archivo:** `whatsapp_webhook_controller.py`

| Hallazgo | Detalle | Severidad |
|----------|---------|-----------|
| **Typo en ruta** | La ruta es `messages-upsert` en vez de `messages-upsert` (falta la 's' en 'messages'). Esto se replica en el `_compute_webhook_url` del configuration model. Es consistente internamente pero frágil si Evolution API espera otra ruta. | ⚠️ MEDIA |
| **Sin validación de payload** | El controller no valida estructura del payload ni verifica signature de Evolution. Si el payload viene malformado, `handle_messages_upsert_payload` lo captura con try/except pero no registra warning visible. | ⚠️ MEDIA |
| **Método público** | `auth='public'` y `csrf=False`. Sin API key ni verificación HMAC en el controller. Depende del `webhook_token` solo para el path. | ℹ️ BAJA |

### 2.2 `rapitech_whatsapp/models/rapitech_whatsapp_dispatch.py` — Dispatch Base

| Hallazgo | Detalle | Severidad |
|----------|---------|-----------|
| **Guard clause from_me** | Si `from_me=True`, retorna inmediatamente sin procesar. Correcto: evita loops. | ✅ |
| **Búsqueda de config por instance_name** | Busca por `instance_name` con `ilike`. Si no encuentra el nombre exacto, no hay configuración. El payload de Evolution incluye el campo `instance`. **Si el nombre de instancia en Evolution no coincide (incluso mayúsculas vs minúsculas con ilike es case-insensitive), el mensaje se pierde silenciosamente.** | 🔴 ALTA |
| **Fallback a primera config** | Si `instance_name` no viene en el payload, toma la primera config encontrada. Esto es peligroso en multi-instancia. | ⚠️ MEDIA |
| **`_handle_incoming_text_message` retorna False en base** | La clase base no hace nada con mensajes de texto. Depende 100% del override en `rapitech_whatsapp_bot_bus`. Si ese módulo no está instalado, incoming messages no tendrán respuesta. | 🔴 ALTA |
| **Silencio ante error** | Si `_handle_incoming_message` lanza excepción, el `except` en `handle_messages_upsert_payload` registra stack trace pero el webhook responde `{'received': True}` de todas formas. Evolution cree que se procesó pero no hubo respuesta. | 🔴 ALTA |

### 2.3 `rapitech_whatsapp_bot_bus/` — Dispatch del Canal, Renderers, Conversation State

| Hallazgo | Detalle | Severidad |
|----------|---------|-----------|
| **Override correcto de `_handle_incoming_text_message`** | El módulo `rapitech_whatsapp_bot_bus` sobrescribe correctamente el método con la pipeline LangGraph completa. | ✅ |
| **`_wa_memory_config` busca por company_id** | La config se busca con `('company_id', '=', company.id)`. Si el cliente de WhatsApp está en una compañía que no tiene `rapitech.whatsapp.configuration`, el dispatch devuelve `False` sin respuesta. | 🔴 ALTA |
| **Dedupe por wamid** | Verifica que el mismo mensaje no se procese dos veces (retry de Evolution). Si el estado tiene un `last_wamid` que coincide, se ignora. | ✅ |
| **Debounce de typing** | Si `state.presence_typing_until > now`, el mensaje se ignora (el cliente sigue escribiendo). Si `presence_typing_until` está mal configurado (valor futuro lejano), bloquea todos los mensajes. | 🔴 ALTA |
| **Lock adquisitivo con timeout** | `state.acquire_lock()` usa `FOR UPDATE` con timeout de 30 segundos. Si otro worker tiene lock, se retorna `False` y el mensaje se pierde **sin encolar ni reintentar**. | 🔴 ALTA |
| **Cron de locks colgados** | `ir_cron_release_dangling_locks` corre cada 5 minutos y libera locks de turnos muertos. Si un worker crashea con lock adquirido, el JID queda bloqueado hasta 5 minutos. | ⚠️ MEDIA |
| **`_wa_handle_langgraph_turn` con fallback** | Si LangGraph crashea, envía mensaje de error genérico al cliente. Buen fallback. | ✅ |
| **Pérdida de mensaje en lock busy** | Cuando `acquire_lock()` retorna `False`, el mensaje se descarta **sin log persistente**. No hay cola, no hay reintento. El cliente nunca recibe respuesta. | 🔴🔴 CRÍTICA |

### 2.4 `rapitech_bot_engine/` — Motor LangGraph (Graph Builder, Checkpointer, Middleware)

| Hallazgo | Detalle | Severidad |
|----------|---------|-----------|
| **Motor agnóstico bien diseñado** | La separación engine → dominio → canal (Strategy pattern) es correcta. | ✅ |
| **Checkpointer PostgreSQL** | Usa `langgraph.checkpoint.postgres.PostgresSaver` con la misma conexión de Odoo. Si hay problemas de conexión, `invoke()` lanza excepción. | ⚠️ MEDIA |
| **Delta mode** | Si existe un checkpoint previo, el engine solo pasa `last_inbound` como delta. Esto es correcto para preservar slots entre turnos. | ✅ |
| **Middleware** | Logging, Retry, Telemetry. El RetryMiddleware reintenta nodos que fallan. | ✅ |
| **No hay Rate Limiting** | El engine no tiene rate limiting. Si llegan muchos mensajes simultáneos, puede saturar workers Odoo. | ℹ️ BAJA |

### 2.5 `rapitech_whatsapp_ai/` — Capa AI

| Hallazgo | Detalle | Severidad |
|----------|---------|-----------|
| **Override de `_handle_incoming_audio_message`** | Solo procesa audio si `ai.whatsapp_automated_reply` es True. Para texto, usa el pipeline normal de bot_bus. | ✅ |
| **No override de `_handle_incoming_text_message`** | El módulo AI no interfiere con el pipeline de texto. El bot_bus lo maneja directamente. | ✅ |

### 2.6 Cron Jobs

| Cron Job | Addon | Frecuencia | Función |
|----------|-------|------------|---------|
| `ir_cron_release_dangling_locks` | `rapitech_whatsapp_bot_bus` | Cada 5 min | Libera locks de turnos muertos |
| `ir_cron_prune_conversation_state` | `rapitech_whatsapp_bot_bus` | Cada 1 hora | Elimina estados de conversación expirados (TTL configurable) |
| `ir_cron_refresh_connection_state` | `rapitech_whatsapp` | Cada 5 min | Actualiza el estado de conexión de todas las instancias Evolution |
| `ir_cron_presence_update` | `rapitech_whatsapp_bot_bus` | Cada 1 min | Actualiza estados de presencia (typing, online) desde cola |

---

## 3. Hipótesis de Por Qué No Responde

### H1: 🔴 EL WEBHOOK DE EVOLUTION API NUNCA FUE CONFIGURADO

**Evidencia:** El método `_set_webhook()` **no existe** en el modelo `rapitech.whatsapp.evolution.api` ni se llama desde `rapitech.whatsapp.configuration`. No hay ningún código que automáticamente configure la URL de webhook en Evolution API.

**Impacto:** Evolution API no sabe a dónde enviar los webhooks. Los mensajes entrantes nunca llegan a Odoo.

**Verificación:**
```bash
# En Evolution API Manager, verificar si la instancia tiene webhook configurado:
curl -X GET "https://{EVOLUTION_URL}/webhook/find/{INSTANCE}" \
  -H "apikey: {API_KEY}"
```
Si `enabled` es `false` o la URL no apunta a Odoo, esta es la causa raíz.

**Fix sugerido:** Crear `_set_webhook()` en el model Evolution API y llamarlo desde `create()` y `write()` de la configuración. El `_compute_webhook_url` ya genera la URL correcta.

---

### H2: 🔴 LA CONFIGURACIÓN DE WHATSAPP NO EXISTE O NO COINCIDE

**Evidencia:** `_wa_memory_config()` busca por `company_id`. Si el cliente está en una compañía sin `rapitech.whatsapp.configuration`, o si el `evolution_instance_name` no coincide con el `instance` del payload, el dispatch termina sin procesar.

**Impacto:** Mensajes entrantes son recibidos por el webhook pero la configuración no se encuentra, resultando en silencio total.

**Verificación:**
- ¿Existe `rapitech.whatsapp.configuration` para la compañía activa?
- ¿El `evolution_instance_name` en Odoo coincide exactamente con el nombre de instancia en Evolution?
- Revisar logs de Odoo: buscar `"No instance name in payload"` o `"Configuration not found"`

---

### H3: 🔴 LOCK CONTENTION — MENSAJES DESCARTADOS SIN REINTENTO

**Evidencia:** `state.acquire_lock()` tiene timeout de 30s. Si falla, `_handle_incoming_text_message` retorna `False` y el mensaje se pierde **para siempre**. No hay cola de reintentos.

**Impacto:** Si un turno anterior crashea con lock, o si dos mensajes llegan muy rápido del mismo JID, uno se descarta. El cliente no recibe respuesta y el mensaje queda sin log.

**Verificación:**
- Revisar logs: `"WA dispatch: lock busy for {JID}, skipping"`
- Verificar si hay locks colgados en `rapitech.whatsapp.conversation.state` con `locked_until > now`

---

### H4: ⚠️ DEBOUNCE DE TYPING BLOQUEANDO RESPUESTAS

**Evidencia:** Si `state.presence_typing_until > now`, el mensaje se ignora y se crea un log diferido (que nadie procesa después). Si el sistema de presencia asigna un timestamp futuro excesivo, **todos los mensajes de ese JID son ignorados permanentemente**.

**Impacto:** El bot nunca responde porque cree que el cliente sigue escribiendo.

**Verificación:**
- Revisar `presence_typing_until` en `rapitech.whatsapp.conversation.state` para el JID problemático
- Revisar logs: `"cliente {JID} aún escribiendo"`

---

### H5: ⚠️ IA NO CONFIGURADA O API KEY INVÁLIDA

**Evidencia:** El engine usa `rapitech.ai.configuration` (vía `rapitech_ai`). Si no hay configuración de IA para la compañía, los nodos que llaman `generate_with_tools` fallan. El `invoke()` del engine lanza `UserError`, que es capturado por `_wa_handle_langgraph_turn` y resulta en `send_ok: False` + mensaje genérico de error.

**Impacto:** El cliente recibe "Disculpa, tuve un problema técnico..." repetidamente. O, si el error ocurre antes de enviar el fallback, silencio total.

**Verificación:**
- ¿Existe `rapitech.ai.configuration` con `is_active=True` para la compañía?
- ¿La API key es válida? ¿Tiene créditos?
- Revisar logs de Odoo: `"LangGraph invoke falló"`

---

## 4. Recomendaciones Priorizadas

### Prioridad 0 (Inmediata — Causa Raíz Más Probable)

| # | Acción | Esfuerzo | Impacto |
|---|--------|----------|---------|
| **P0.1** | **Verificar webhook en Evolution API.** Ir al panel de Evolution, buscar la instancia, y confirmar que el webhook está `enabled: true` y la URL apunta a `{ODOO_URL}/rapitech/whatsapp/incoming/{TOKEN}/messages-upsert`. Si no, configurarlo manualmente **ahora**. | 5 min | 🔴🔴 |
| **P0.2** | **Verificar que `rapitech_whatsapp_bot_bus` esté instalado.** Sin este módulo, el override de `_handle_incoming_text_message` no existe y los mensajes entrantes nunca disparan el bot. | 2 min | 🔴🔴 |
| **P0.3** | **Verificar configuración WhatsApp.** En Odoo, buscar `rapitech.whatsapp.configuration` y confirmar: `is_active=True`, `evolution_instance_name` coincide, `company_id` es correcto. | 2 min | 🔴🔴 |

### Prioridad 1 (Alta — Siguientes Pasos)

| # | Acción | Esfuerzo | Impacto |
|---|--------|----------|---------|
| **P1.1** | **Implementar `_set_webhook` automático** en `rapitech.whatsapp.evolution.api`. Llamarlo desde `create()` y `write()` de la configuración. Así el webhook se configura automáticamente al crear/editar la instancia. | 2h | 🔴🔴 |
| **P1.2** | **Agregar log de "no config encontrada"** en `handle_messages_upsert_payload`. Actualmente si no encuentra config, retorna sin ningún warning útil. Agregar `_logger.warning("No configuration found for instance '%s'", instance_name)`. | 10 min | 🔴 |
| **P1.3** | **Verificar lock contention.** Revisar si hay locks colgados en `rapitech.whatsapp.conversation.state`. Considerar reducir timeout de lock de 30s a 15s para producción. | 30 min | 🔴 |

### Prioridad 2 (Media — Mejoras de Robustez)

| # | Acción | Esfuerzo | Impacto |
|---|--------|----------|---------|
| **P2.1** | **Implementar cola de reintentos para lock busy.** En lugar de descartar el mensaje cuando `acquire_lock()` retorna False, encolarlo para reintentar en 5 segundos. O al menos registrar un log de warning persistente. | 4h | 🟡 |
| **P2.2** | **Agregar mecanismo de dead letter.** Si un mensaje falla 3+ veces (lock busy, error de IA, etc), guardarlo en un modelo de "mensajes fallidos" para revisión manual. | 3h | 🟡 |
| **P2.3** | **Corregir typo `messages-upsert` → `messages-upsert`** en controller y `_compute_webhook_url` (con redirect 301 para backward compatibility). | 1h | 🟡 |
| **P2.4** | **Agregar health check endpoint** que verifique: webhook configurado en Evolution, connection_state='open', AI config activa, locks colgados. | 2h | 🟡 |

### Prioridad 3 (Baja — Mejoras de Observabilidad)

| # | Acción | Esfuerzo | Impacto |
|---|--------|----------|---------|
| **P3.1** | **Agregar métricas de pipeline.** Contadores de: webhooks recibidos, mensajes procesados, locks fallidos, errores IA. Dashboard en Odoo. | 6h | 🟢 |
| **P3.2** | **Unificar formato de logs.** Actualmente algunos logs usan `_logger.info`, otros `_logger.warning`, otros no loguean nada. Estandarizar con prefijo `[whatsapp_bot]`. | 2h | 🟢 |
| **P3.3** | **Agregar trazabilidad end-to-end.** Cada mensaje entrante recibe un `correlation_id` que se propaga por todo el pipeline (log, state, LangGraph, Evolution API). | 4h | 🟢 |

---

## 5. Notas Adicionales

### ¿Por qué Lucas puede enviar manualmente desde Odoo?

El envío manual desde Odoo usa rutas diferentes al pipeline automático:
- Posiblemente `action_send_manual_reply` en `conversation_state` o `send_text` directo en `rapitech.whatsapp.evolution.api`
- Estas rutas **bypassean completamente** el pipeline LangGraph
- Solo prueban que la conexión outbound Odoo → Evolution API funciona
- **NO prueban el webhook entrante, ni el dispatch, ni el engine, ni la IA**

### Módulos revisados

| Módulo | Archivos clave |
|--------|---------------|
| `rapitech_whatsapp` | `controllers/whatsapp_webhook_controller.py`, `models/rapitech_whatsapp_dispatch.py`, `models/rapitech_whatsapp_configuration.py`, `models/rapitech_whatsapp_evolution_api.py` |
| `rapitech_whatsapp_bot_bus` | `models/rapitech_whatsapp_dispatch.py`, `models/rapitech_whatsapp_dispatch_bus_ext.py`, `models/rapitech_whatsapp_dispatch_langgraph.py`, `models/rapitech_whatsapp_conversation_state.py`, `models/rapitech_bot_whatsapp_bus.py`, `models/rapitech_whatsapp_dispatch_presence.py`, `renderers/whatsapp_renderer.py`, `data/ir_cron*.xml` |
| `rapitech_bot_engine` | `models/rapitech_bot_engine.py` |
| `rapitech_bot_bus_booking` | `models/rapitech_bot_bus_booking.py`, `graph/builder.py`, `graph/state.py`, `graph/router.py` |
| `rapitech_whatsapp_ai` | `models/rapitech_whatsapp_dispatch.py` |
| `rapitech_ai` | `models/rapitech_ai_configuration.py` |

### Archivos de configuración

- `.env` en raíz del proyecto (variables de entorno del backend)
- `rapitech.whatsapp.configuration` en Odoo (configuración de instancia Evolution)
- `rapitech.ai.configuration` en Odoo (configuración de IA/LLM)
