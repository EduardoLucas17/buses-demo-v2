# Rapitech — API kiosco (HTTP)

## Purpose

Rutas HTTP JSON para el kiosco + voice planner

## Models

- `rapitech.kiosk.service` — extiende en `models/rapitech_kiosk_service_rich.py`.
- `rapitech.kiosk.voice.service` — define en `models/rapitech_kiosk_voice_service.py`.
- `rapitech.theme` — define en `models/rapitech_theme.py`.

## Dependencies

- `dev_bus_booking_management_system`
- `rapitech_ai`
- `rapitech_kiosk_brand`

## Tests

- `tests/test_voice_langgraph_adapter.py` — ver el archivo para detalles.
- `tests/test_voice_service_model.py` — ver el archivo para detalles.
- `tests/test_voice_tool_calling.py` — ver el archivo para detalles.
