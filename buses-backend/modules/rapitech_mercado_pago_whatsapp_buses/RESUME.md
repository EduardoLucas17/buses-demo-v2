# Rapitech — Mercado Pago Yape por WhatsApp (buses)

## Purpose

Cobro Yape por WhatsApp con API PCI de Mercado Pago para el kiosco de buses.

## Models

- `payment.provider` — extiende en `models/payment_provider.py`.
- `rapitech.kiosk.service` — extiende en `models/rapitech_kiosk_service.py`.
- `rapitech.whatsapp.yape.payment` — define en `models/rapitech_whatsapp_yape_payment.py`.

## Dependencies

- `dev_bus_booking_management_system`
- `rapitech_mercado_pago`
- `rapitech_whatsapp`

## Tests

- `tests/test_yape_payment_model.py` — ver el archivo para detalles.
