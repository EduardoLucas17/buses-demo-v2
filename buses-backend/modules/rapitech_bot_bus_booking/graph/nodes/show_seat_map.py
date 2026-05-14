# -*- coding: utf-8 -*-
"""
Nodo SHOW_SEAT_MAP.

NO usa LLM. Carga el seat_map del trip y delega el rendering al
canal vía ``BusBookingRenderer.show_seat_map(...)``.

Soporta pisos mixtos: si los pasajeros tienen ``floor`` por
pasajero distinto, mostramos el mapa del piso del próximo pax sin
asiento. Cuando ese grupo termine de elegir, el router vuelve a
este nodo para mostrar el otro piso.

Comportamiento por canal:

- **WhatsApp** (``WhatsappBusRenderer``): adjunta PNG del plano.
- **Kiosk** (``KioskBusRenderer``): emite ``ui_hints`` para
  que el frontend renderee el mapa nativamente, SIN PNG.
"""

from __future__ import annotations

import logging

from odoo.addons.rapitech_bot_engine.graph.output_renderer import (
    get_renderer,
)

from ..helpers import env_from_config
from ..helpers.seat_map import pending_floor
from ..state import passengers_as_models

_logger = logging.getLogger(__name__)


def show_seat_map(state, config):
    env = env_from_config(config)
    trip_id = state.get("trip_id")
    if not trip_id or not env:
        return {
            "last_outbound": "No tengo el viaje aún para mostrar el plano.",
            "current_step": "SHOW_SEAT_MAP",
        }

    # Lógica de negocio (compartida): determinar piso + cargar seat_map.
    current_floor = pending_floor(state) or state.get("floor_preference")
    if not current_floor:
        current_floor = 1

    pax = passengers_as_models(state)
    pcount = int(state.get("passenger_count") or len(pax))
    pending_in_floor = [
        p for p in pax[:pcount] if not p.seat_code and (p.floor or state.get("floor_preference")) == current_floor
    ]
    n_floor = len(pending_in_floor)

    try:
        seat_map = env["rapitech.kiosk.service"].sudo().bus_seat_map(int(trip_id))
    except Exception as error:
        _logger.warning("show_seat_map seat_map fetch: %s", error)
        return {
            "last_outbound": "Hubo un problema al cargar el plano.",
            "current_step": "SHOW_SEAT_MAP",
        }

    if n_floor <= 1:
        text = f"Te muestro los asientos libres del piso {current_floor}."
    else:
        text = (
            f"Te muestro los asientos libres del piso {current_floor}. Indícame los códigos para {n_floor} pasajeros."
        )

    # Delegar render al canal.
    renderer = get_renderer(config)
    if renderer is None:
        _logger.error("SHOW_SEAT_MAP: sin renderer en config.")
        return {
            "seat_map_sent": True,
            "floor_preference": current_floor,
            "last_outbound": text,
            "current_step": "SHOW_SEAT_MAP",
        }
    return renderer.show_seat_map(state, seat_map, current_floor, text)
