# Rapitech Bot — Dominio Bus Booking

## Purpose

Dominio bus_booking del bot conversacional: schemas NLU, nodos del flujo, templates Jinja, helpers de catálogo.

## Models

- `rapitech.ai.configuration` — extiende en `models/rapitech_ai_configuration_bus_ext.py`.
- `rapitech.bot.bus_booking` — define en `models/rapitech_bot_bus_booking.py`.
- `rapitech.bot.engine` — extiende en `models/rapitech_bot_bus_booking.py`.

## Dependencies

- `rapitech_bot_engine`
- `rapitech_bot_persona`
- `dev_bus_booking_management_system`
- `rapitech_mercado_pago`

## Tests

- `tests/test_rapitech_bot_bus_booking.py` — smoke test placeholder. Reemplazar por tests reales del módulo.
