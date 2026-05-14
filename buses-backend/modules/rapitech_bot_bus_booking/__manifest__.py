# -*- coding: utf-8 -*-
{
    "name": "Rapitech Bot — Dominio Bus Booking",
    "version": "18.0.0.0.1",
    "summary": (
        "Dominio bus_booking del bot conversacional: schemas NLU, "
        "nodos del flujo, templates Jinja, helpers de catálogo. "
    ),
    "description": """
Rapitech Bot — Dominio Bus Booking
==================================

Capa **dominio** del bot conversacional para venta de pasajes de bus.
Hereda de ``rapitech.bot.engine`` (runtime LangGraph) y consume
``rapitech.bot.persona`` (personalidad).

Contiene la lógica de negocio compartida entre canales (WhatsApp,
kiosko táctil, web chat futuro). Cada canal hereda este dominio y
sobrescribe SOLO los nodos que rinden output específico de canal
(``CREATE_BOOKING`` con PDF voucher en WhatsApp vs QR pantalla en
kiosko, ``SHOW_SEAT_MAP`` con imagen en WhatsApp vs UI delta en
kiosko).

Componentes:

- **``state.py``**: ``BookingState`` TypedDict con ~40 slots
  (origen, destino, fecha, asientos, pasajeros, contacto, pago).
- **``router.py``**: ``route(state)`` determinístico que decide el
  siguiente nodo según slots vacíos / errores / step actual.
- **``schemas/``**: 14 schemas Pydantic NLU (``BookingIntake`` mega,
  ``JourneyExtraction``, ``DateExtraction``, ``DniExtraction``, etc).
- **``helpers/``**: helpers de catálogo bus (``_resolve_city_canonical``,
  ``_terminals_of_city``, ``_recommend_destinations``), passenger
  lookup, MP, format.
- **``nodes/``**: 23 nodos del flujo (``intake``, ``collect_origin``,
  ``search_trips``, ``pax_loop_*``, ``create_booking``, etc).
- **``templates/``**: 23 templates Jinja para output del bot.
- **``skills/``**: ``peru-spanish``, ``cities-resolver``,
  ``terminal-disambig`` con instrucciones LLM (SKILL.md).

Diseño:

- Nodos son **funciones puras** (``def node(state, config)``) para
  testearlas sin Odoo.
- AbstractModel ``rapitech.bot.bus_booking`` orquesta: registra
  handlers + router + state schema. NO contiene lógica del flujo.
- Channel-aware vía ``config['configurable']['channel']``.
  Templates Jinja por defecto son neutros; renderers canal-específicos
  se inyectan en F-ARCH.4 / F-ARCH.5 vía ``OutputRenderer`` ABC
  (Strategy pattern).

Dependencias:

- ``rapitech_bot_engine``: runtime LangGraph base.
- ``rapitech_bot_persona``: personalidad del bot.
- ``rapitech_context_kiosk``: tools dominio bus
  (``tool_search_trips``, ``_resolve_drop_ids``,
  ``render_seat_map_png``). NOTA: F-ARCH.6 (futuro) moverá esos
  tools a este módulo y eliminará context_kiosk.
- ``dev_bus_booking_management_system``: ``bus.point``, ``bus.route``,
  ``bus.trip`` (modelos del catálogo).
- ``rapitech_mercado_pago``: cobro Yape OTP + checkout tarjeta.
""",
    "category": "Tools",
    "author": "Rapitech",
    "website": "https://rapi.tech",
    "license": "LGPL-3",
    "depends": [
        "rapitech_bot_engine",
        "rapitech_bot_persona",
        # F-ARCH.6: rapitech_context_kiosk eliminado, contenidos absorbidos.
        "dev_bus_booking_management_system",
        "rapitech_mercado_pago",
    ],
    "data": [
        "security/ir.model.access.csv",
        # F-ARCH.6: extension del prompt sistema con contexto bus
        # (movido desde rapitech_context_kiosk eliminado).
        "views/rapitech_ai_configuration_bus_ext_views.xml",
    ],
    "installable": True,
    "application": False,
    "auto_install": False,
}
