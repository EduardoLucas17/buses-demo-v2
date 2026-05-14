# Rapitech Kiosk Bot — Bus Booking

## Purpose

Bot conversacional kiosko táctil ESPECÍFICO del dominio venta de pasajes de bus. Hereda dominio bus_booking + agrega renderers + voice adapter canal kiosk.

## Models

- `rapitech.bot.kiosk.bus` — define en `models/rapitech_bot_kiosk_bus.py`.
- `rapitech.bot.bus_booking` — extiende en `models/rapitech_bot_kiosk_bus.py`.
- `rapitech.kiosk.voice.langgraph.adapter` — define en `models/voice_langgraph_adapter.py`.

## Dependencies

- `rapitech_bot_engine`
- `rapitech_bot_persona`
- `rapitech_bot_bus_booking`
- `rapitech_bus_kiosk_api`

## Tests

- `tests/test_rapitech_kiosk_bot_bus.py` — smoke test placeholder. Reemplazar por tests reales del módulo.
