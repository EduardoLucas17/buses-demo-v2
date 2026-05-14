# Rapitech WhatsApp Bot — Bus Booking

## Purpose

Bot conversacional WhatsApp ESPECÍFICO del dominio venta de pasajes de bus. Hereda dominio bus_booking + agrega renderers + dispatch canal WhatsApp.

## Models

- `rapitech.bot.whatsapp.bus` — define en `models/rapitech_bot_whatsapp_bus.py`.
- `rapitech.bot.bus_booking` — extiende en `models/rapitech_bot_whatsapp_bus.py`.
- `rapitech.whatsapp.configuration` — extiende en `models/rapitech_whatsapp_configuration.py`.
- `rapitech.whatsapp.configuration` — extiende en `models/rapitech_whatsapp_configuration_bus_ext.py`.
- `rapitech.whatsapp.conversation.state` — define en `models/rapitech_whatsapp_conversation_state.py`.
- `rapitech.whatsapp.conversation.turn` — define en `models/rapitech_whatsapp_conversation_turn.py`.
- `rapitech.whatsapp.dispatch` — extiende en `models/rapitech_whatsapp_dispatch.py`.
- `rapitech.whatsapp.dispatch` — extiende en `models/rapitech_whatsapp_dispatch_bus_ext.py`.
- `rapitech.whatsapp.dispatch` — extiende en `models/rapitech_whatsapp_dispatch_langgraph.py`.
- `rapitech.whatsapp.dispatch` — extiende en `models/rapitech_whatsapp_dispatch_presence.py`.
- `rapitech.whatsapp.handoff.token` — define en `models/rapitech_whatsapp_handoff_token.py`.
- `rapitech.whatsapp.lookup_quota` — define en `models/rapitech_whatsapp_lookup_quota.py`.

## Dependencies

- `rapitech_bot_engine`
- `rapitech_bot_persona`
- `rapitech_bot_bus_booking`
- `rapitech_whatsapp`
- `rapitech_whatsapp_ai`
- `dev_bus_booking_management_system`
- `rapitech_mercado_pago`

## Tests

- `tests/test_rapitech_whatsapp_bot_bus.py` — smoke test placeholder. Reemplazar por tests reales del módulo.

## Known Issues & Fixes

### 🐛 CRIT-1: Checkpoints LangGraph no se limpian al borrar conversation_state

**Síntoma:** Al borrar un `conversation_state` desde Odoo (o vía SQL), el bot retoma la
conversación desde el último checkpoint de LangGraph con slots viejos. Imposible
"empezar de cero" sin borrar manualmente las tablas `checkpoints*`.

**Fix:** `rapitech_whatsapp_conversation_state` ahora implementa:
- `_cleanup_langgraph_checkpoints()` — elimina filas en `checkpoints`,
  `checkpoint_blobs`, `checkpoint_writes` para el `remote_jid` del estado.
- `unlink()` — llama al cleanup antes de borrar.
- `clear_slots(keys=None)` — llama al cleanup en reset completo.
