# -*- coding: utf-8 -*-
"""
Helpers de lookup de pasajeros por DNI.

- ``do_passenger_lookup(env, dni)``: wrapper de
  ``bus_passenger_lookup``. Cascada DNI → partner / booking / migo.
- ``split_lookup_name(result)``: parsea el resultado a
  ``(first, paternal, maternal)``.
- ``first_pax_without(pax, predicate)``: idx del primer pasajero
  que cumple un predicado.

NOTA: usa ``rapitech.kiosk.service.bus_passenger_lookup`` y
``_split_apellido`` de ``rapitech_context_kiosk``. F-ARCH.6
moverá esos a este módulo y limpiará los imports.
"""

from __future__ import annotations

import logging

_logger = logging.getLogger(__name__)


def first_pax_without(pax, predicate):
    """Devuelve ``(idx, passenger)`` del primero que cumple
    ``predicate(passenger)``. Si ninguno, ``(-1, None)``.
    """
    for i, p in enumerate(pax):
        if predicate(p):
            return i, p
    return -1, None


def do_passenger_lookup(env, dni):
    """Wrapper de ``bus_passenger_lookup``.

    Returns:
        Dict normalizado con ``nombre``, ``apellido``, ``email``,
        ``cellphone``, ``birthday``, ``source`` o ``None``.
    """
    if not env or not dni:
        return None
    try:
        Service = env["rapitech.kiosk.service"].sudo()
        return Service.bus_passenger_lookup(
            document_type="DNI",
            document_number=dni,
        )
    except Exception as error:
        _logger.warning("passenger_lookup: %s", error)
        return None


def split_lookup_name(result):
    """Devuelve ``(first, paternal, maternal)`` desde el resultado
    de lookup.

    Args:
        result: dict del lookup con ``nombre`` y ``apellido``
            (apellido viene como string "PATERNO MATERNO").

    Returns:
        Tupla ``(first, paternal, maternal)``. Cualquier campo
        puede ser ``None`` si falta.
    """
    if not result:
        return None, None, None
    try:
        from odoo.addons.rapitech_bot_bus_booking.models.rapitech_kiosk_tools import (
            _split_apellido,
        )

        paternal, maternal = _split_apellido(result.get("apellido") or "")
    except Exception:
        paternal, maternal = "", None
    first = (result.get("nombre") or "").strip() or None
    return first, paternal or None, maternal
