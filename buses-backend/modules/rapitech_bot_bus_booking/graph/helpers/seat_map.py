# -*- coding: utf-8 -*-
"""
Helpers de mapa de asientos.

- ``seat_map_summary(env, trip_id)``: resumen por piso del trip
  (libres, ocupados, precio).
- ``pending_floor(state)``: piso del primer pasajero sin asiento
  asignado (per-pax o fallback al global).

NOTA: ``seat_map_summary`` usa ``tool_get_seat_map`` de
``rapitech_context_kiosk``. F-ARCH.6 mueve ese tool acá y limpia
el import.
"""

from __future__ import annotations

import logging

_logger = logging.getLogger(__name__)


def seat_map_summary(env, trip_id):
    """Resumen por piso del trip (libres, ocupados, precio).

    Returns:
        Lista de dicts ``{floor, free, taken, price}`` o ``[]``.
    """
    if not trip_id or not env:
        return []
    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            tool_get_seat_map,
        )

        result = tool_get_seat_map(env, trip_id=int(trip_id))
        return result.get("summary") or []
    except Exception as error:
        _logger.warning("seat_map_summary: %s", error)
        return []


def pending_floor(state):
    """Devuelve el piso del primer pasajero sin asiento.

    Si los pax tienen ``floor`` per-pax distinto, usa ese. Sino,
    cae al ``floor_preference`` global. ``None`` si todos los pax
    tienen asiento.
    """
    from ..state import passengers_as_models

    pax = passengers_as_models(state)
    pcount = int(state.get("passenger_count") or len(pax))
    for p in pax[:pcount]:
        if not p.seat_code:
            return p.floor or state.get("floor_preference")
    return None
