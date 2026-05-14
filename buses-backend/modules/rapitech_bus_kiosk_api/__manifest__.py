# -*- coding: utf-8 -*-
{
    "name": "Rapitech — API kiosco (HTTP)",
    "version": "18.0.3.6",
    "category": "Services/Services",
    "summary": "Rutas HTTP JSON para el kiosco + voice planner",
    "description": """
Rapitech — API kiosco (HTTP)
============================

Expone endpoints HTTP/JSON consumidos por el frontend kiosk
(React+Electron). Delega lógica de negocio a `rapitech.kiosk.service`
y `rapitech.kiosk.voice.service`.

Qué expone
----------

- ``/rapitech/kiosk/*`` — endpoints CRUD del flow kiosk (search,
  trips, hold, booking).
- ``/kiosk/voice/plan`` — proxy al voice planner Gemini con
  ``rapitech.ai.configuration``.
- ``rapitech.theme`` — modelo theme técnico (light/dark MD3 tokens).
- ``rapitech.kiosk.voice.service`` — servicio voice planner que
  inyecta ``bot_name`` desde brand contract si está disponible.

Defensa prompt injection
------------------------

Voice planner usa rol separado para system_instruction vs user
transcript (no concatenado). Límites de length: transcript 1200
chars, context_json 24000 chars.

Brand contract sync (opcional)
------------------------------

Si ``rapitech_kiosk_brand`` está instalado, ``_inject_brand_into_prompt``
reemplaza ``Rumi`` literal en el system prompt por ``bot_name``
configurado por el cliente. Soft-dep — sin él, fallback al prompt
sin reemplazo.
    """,
    "license": "LGPL-3",
    "depends": [
        "dev_bus_booking_management_system",
        "rapitech_ai",
        "rapitech_kiosk_brand",
    ],
    "data": [
        "security/ir.model.access.csv",
        "data/rapitech_theme_data.xml",
        "views/rapitech_theme_views.xml",
    ],
    "assets": {},
    "installable": True,
    "application": False,
    "author": "Rapitech",
    "maintainer": "Rapitech",
    "website": "https://www.rapitech.com",
}
