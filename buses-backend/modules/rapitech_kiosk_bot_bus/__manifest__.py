# -*- coding: utf-8 -*-
{
    "name": "Rapitech Kiosk Bot — Bus Booking",
    "version": "18.0.1.0.0",
    "summary": (
        "Bot conversacional kiosko táctil ESPECÍFICO del dominio "
        "venta de pasajes de bus. Hereda dominio bus_booking + "
        "agrega renderers + voice adapter canal kiosk."
    ),
    "description": """
Rapitech Kiosk Bot — Bus Booking
=================================

**Bot kiosko táctil específico del dominio venta de pasajes de bus.**

Hereda el dominio ``rapitech.bot.bus_booking`` (lógica de venta) y
agrega la capa canal kiosk:

- **AbstractModel ``rapitech.bot.kiosk.bus``**: registra
  ``KioskBusRenderer`` en config + resuelve thread_id efímero
  ``f'kiosk:{device_id}:{session_uuid}'``.
- **KioskBusRenderer**: implementación del contrato
  ``BusBookingRenderer`` para kiosk:
  - texto plano sin markdown WhatsApp.
  - sin emojis (TTS-friendly).
  - SIN attachments PNG (frontend tiene UI nativa para seat map).
  - ``ui_hints`` con datos para que el adapter del canal genere
    ``VoiceAction[]``.
  - ``card_checkout_url`` → raise NotImplementedError (kiosk usa
    POS local, no link MP).
- **Voice adapter**: mapea state delta → ``VoiceAction[]`` que el
  frontend React ejecuta.

Threading kiosk: ``kiosk:device_id:session_uuid``. Efímero — reset
por timeout (~30 min). Sin memoria filtrada entre clientes
distintos del mismo kiosko.

Convención de naming:

- ``rapitech_kiosk_bot_bus`` = canal kiosko + dominio bus_booking.
- Si mañana hay otros dominios en kiosko:
  ``rapitech_kiosk_bot_mercado``, etc.
""",
    "category": "Tools",
    "author": "Rapitech",
    "website": "https://rapi.tech",
    "license": "LGPL-3",
    "depends": [
        "rapitech_bot_engine",
        "rapitech_bot_persona",
        "rapitech_bot_bus_booking",
        "rapitech_bus_kiosk_api",
    ],
    "data": [
        "security/ir.model.access.csv",
    ],
    "installable": True,
    "application": False,
    "auto_install": False,
}
