# -*- coding: utf-8 -*-
"""Tools del voice planner del kiosko.

Frontend tools tienen el mismo `name` que el `type` que espera el
ejecutor React (`voiceExecutor.ts` + `VoiceAction` en
`voicePlanTypes.ts`). Eso evita un mapping innecesario: el LLM emite
`{name: "set_screen", arguments: {screen: "BUS_LISTING"}}` y backend
lo devuelve verbatim como `{type: "set_screen", screen: "BUS_LISTING"}`.

Backend tools tienen prefijo `kiosk_` para no chocar con las del canal
WhatsApp (mismo registry global por proceso).
"""

from __future__ import annotations

import logging

_logger = logging.getLogger(__name__)


_CONSUMER_KIOSK = "kiosk_voice"


# ---------------------------------------------------------------------------
# Frontend tools — name == VoiceAction.type
# ---------------------------------------------------------------------------

KIOSK_FRONTEND_TOOLS = [
    {
        "name": "set_screen",
        "description": (
            "Navega al usuario a una pantalla del kiosko. Llamar cuando el "
            "turno avance en el flujo (ej. tras confirmar viaje → BUS_LISTING)."
        ),
        "schema": {
            "type": "object",
            "properties": {
                "screen": {
                    "type": "string",
                    "enum": [
                        "WELCOME",
                        "TERMINAL_SELECT",
                        "SEARCH",
                        "BUS_LISTING",
                        "SEAT_SELECTION",
                        "PASSENGER_DATA",
                        "PAYMENT",
                    ],
                },
            },
            "required": ["screen"],
        },
    },
    {
        "name": "set_origin",
        "description": "Selecciona la ciudad/terminal de origen.",
        "schema": {
            "type": "object",
            "properties": {"city": {"type": "string"}},
            "required": ["city"],
        },
    },
    {
        "name": "set_destination",
        "description": "Selecciona la ciudad/terminal de destino.",
        "schema": {
            "type": "object",
            "properties": {"city": {"type": "string"}},
            "required": ["city"],
        },
    },
    {
        "name": "set_departure_date",
        "description": "Setea la fecha de salida (día + monthIndex 0-based).",
        "schema": {
            "type": "object",
            "properties": {
                "day": {"type": "integer", "minimum": 1, "maximum": 31},
                "monthIndex": {"type": "integer", "minimum": 0, "maximum": 11},
            },
            "required": ["day", "monthIndex"],
        },
    },
    {
        "name": "set_one_way",
        "description": "Fuerza modo solo ida (recomendado para este asistente).",
        "schema": {"type": "object", "properties": {}},
    },
    {
        "name": "highlight_search_field",
        "description": (
            "Resalta visualmente un campo de la pantalla SEARCH durante 12s. Útil para orientar sin cambiar datos."
        ),
        "schema": {
            "type": "object",
            "properties": {
                "field": {
                    "type": "string",
                    "enum": ["origin", "destination", "departure_date", "round_trip"],
                },
            },
            "required": ["field"],
        },
    },
    {
        "name": "run_service_search",
        "description": "Dispara la búsqueda de servicios con los filtros actuales.",
        "schema": {"type": "object", "properties": {}},
    },
    {
        "name": "select_bus_by_index",
        "description": "Elige el bus por posición 0-based en el listado actual.",
        "schema": {
            "type": "object",
            "properties": {"index": {"type": "integer", "minimum": 0}},
            "required": ["index"],
        },
    },
    {
        "name": "select_bus_by_departure_time",
        "description": (
            "Elige el bus con salida más cercana a la hora indicada (24h). Solo después de run_service_search."
        ),
        "schema": {
            "type": "object",
            "properties": {
                "hour24": {"type": "integer", "minimum": 0, "maximum": 23},
                "minute": {"type": "integer", "minimum": 0, "maximum": 59},
            },
            "required": ["hour24", "minute"],
        },
    },
    {
        "name": "select_first_available_seats",
        "description": "Toma los primeros N asientos libres del plano.",
        "schema": {
            "type": "object",
            "properties": {"count": {"type": "integer", "minimum": 1, "maximum": 9}},
            "required": ["count"],
        },
    },
    {
        "name": "select_seats_by_preference",
        "description": ("Selecciona N asientos en un piso por preferencia (ventana, pasillo, solo, any)."),
        "schema": {
            "type": "object",
            "properties": {
                "floor": {"type": "integer", "minimum": 1},
                "count": {"type": "integer", "minimum": 1, "maximum": 9},
                "preference": {
                    "type": "string",
                    "enum": ["window", "aisle", "solo", "any"],
                },
            },
            "required": ["floor", "count", "preference"],
        },
    },
    {
        "name": "confirm_seats_with_hold",
        "description": (
            "Confirma asientos seleccionados, crea hold en Odoo y avanza al "
            'siguiente paso (equivalente a tocar "Continuar" en el plano).'
        ),
        "schema": {"type": "object", "properties": {}},
    },
    {
        "name": "set_passengers",
        "description": "Llena los datos de los pasajeros (DNI, nombre, apellido, email).",
        "schema": {
            "type": "object",
            "properties": {
                "passengers": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "dni": {"type": "string"},
                            "nombre": {"type": "string"},
                            "apellido": {"type": "string"},
                            "email": {"type": "string"},
                        },
                        "required": ["dni", "nombre", "apellido"],
                    },
                },
            },
            "required": ["passengers"],
        },
    },
    {
        "name": "go_to_payment",
        "description": "Navega a la pantalla de pago con los datos cargados.",
        "schema": {"type": "object", "properties": {}},
    },
    {
        "name": "open_yape_modal",
        "description": "Abre el modal de pago Yape (solo en pantalla PAYMENT).",
        "schema": {"type": "object", "properties": {}},
    },
    {
        "name": "open_card_payment",
        "description": "Inicia flujo de pago con tarjeta (solo en pantalla PAYMENT).",
        "schema": {"type": "object", "properties": {}},
    },
]


# ---------------------------------------------------------------------------
# Backend tools — prefijo `kiosk_` para no chocar con WhatsApp
# ---------------------------------------------------------------------------


def register_kiosk_voice_tools(env):
    """Registra todas las tools que ve el voice planner del kiosko.

    Idempotente. Frontend tools sin handler — el dispatch las acumula
    como acciones para el cliente. Backend tools wrapean métodos del
    `rapitech.kiosk.service`.
    """
    Registry = env["rapitech.ai.tool.registry"]

    for tool in KIOSK_FRONTEND_TOOLS:
        if Registry.has(tool["name"]):
            continue
        Registry.register(
            name=tool["name"],
            schema=tool["schema"],
            handler=None,
            consumer=_CONSUMER_KIOSK,
            description=tool["description"],
            frontend=True,
        )

    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            tool_get_seat_map,
            tool_lookup_passenger,
            tool_search_trips,
        )
    except ImportError:
        _logger.warning(
            "rapitech_bus_kiosk_api: rapitech_context_kiosk no instalado, voice planner sin tools de catálogo.",
        )
        return False

    backend_aliases = [
        (
            "kiosk_search_trips",
            tool_search_trips,
            {
                "type": "object",
                "properties": {
                    "origin_city": {"type": "string"},
                    "destination_city": {"type": "string"},
                    "journey_date": {"type": "string", "description": "YYYY-MM-DD"},
                },
                "required": ["origin_city", "destination_city", "journey_date"],
            },
            "Busca viajes disponibles en el catálogo Odoo (data lookup, no UI).",
        ),
        (
            "kiosk_get_seat_map",
            tool_get_seat_map,
            {
                "type": "object",
                "properties": {"trip_id": {"type": "integer"}},
                "required": ["trip_id"],
            },
            "Devuelve asientos libres y ocupados de un viaje (data lookup).",
        ),
        (
            "kiosk_lookup_passenger",
            tool_lookup_passenger,
            {
                "type": "object",
                "properties": {"dni": {"type": "string"}},
                "required": ["dni"],
            },
            "Busca pasajero por DNI para autocompletar nombre/email/celular.",
        ),
    ]
    for name, handler, schema, description in backend_aliases:
        if Registry.has(name):
            continue
        Registry.register(
            name=name,
            schema=schema,
            handler=handler,
            consumer=_CONSUMER_KIOSK,
            description=description,
        )
    _logger.debug(
        "rapitech_bus_kiosk_api: %d frontend + %d backend tools registered",
        len(KIOSK_FRONTEND_TOOLS),
        len(backend_aliases),
    )
    return True
