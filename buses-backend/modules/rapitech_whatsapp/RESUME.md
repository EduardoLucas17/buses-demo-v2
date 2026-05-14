# Rapitech WhatsApp (Evolution API)

## Purpose

Integración WhatsApp mediante Evolution API

## Models

- `rapitech.whatsapp.configuration` — define en `models/rapitech_whatsapp_configuration.py`.
- `mail.thread` — extiende en `models/rapitech_whatsapp_configuration.py`.
- `mail.activity.mixin` — extiende en `models/rapitech_whatsapp_configuration.py`.
- `rapitech.whatsapp.dispatch` — define en `models/rapitech_whatsapp_dispatch.py`.
- `rapitech.whatsapp.evolution.api` — define en `models/rapitech_whatsapp_evolution_api.py`.
- `rapitech.whatsapp.message` — define en `models/rapitech_whatsapp_message.py`.

## Dependencies

- `base`
- `mail`

## Tests

- `tests/test_sanitize_outbound.py` — ver el archivo para detalles.
- `tests/test_send_image.py` — ver el archivo para detalles.
- `tests/test_whatsapp_models.py` — ver el archivo para detalles.
