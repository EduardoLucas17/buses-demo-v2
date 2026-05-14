# -*- coding: utf-8 -*-
"""
Nodo PAX_LOOP_DNI.

Pide DNI del primer pasajero sin DNI capturado.
"""

from __future__ import annotations

from odoo.addons.rapitech_bot_engine.graph.nlu import extract

from ..helpers import env_from_config
from ..helpers.passenger_lookup import first_pax_without
from ..schemas import DniExtraction
from ..state import (
    Passenger,
    passengers_as_models,
    passengers_to_dicts,
)
from ..templating import render


def pax_loop_dni(state, config):
    env = env_from_config(config)
    user = (state.get("last_inbound") or "").strip()
    pcount = int(state.get("passenger_count") or 1)
    pax = passengers_as_models(state)
    while len(pax) < pcount:
        pax.append(Passenger(seq=len(pax) + 1))

    idx, target = first_pax_without(pax[:pcount], lambda p: not p.dni)
    if target is None:
        return {"last_outbound": "", "current_step": "PAX_LOOP_DNI"}

    if not user:
        seq = idx + 1
        if pcount > 1:
            text = f"¿DNI del pasajero #{seq}? (8 dígitos)"
        else:
            text = "¿Cuál es tu DNI? (8 dígitos)"
        return {
            "current_pax_index": idx,
            "last_outbound": text,
            "current_step": "PAX_LOOP_DNI",
        }

    parsed = extract(env, user, DniExtraction, hint="DNI Perú 8 dígitos.")
    if not parsed or not parsed.dni:
        return {
            "last_outbound": render(
                "retry_unparsed",
                retry_hint="Necesito un DNI de 8 dígitos.",
            ),
            "current_step": "PAX_LOOP_DNI",
        }
    pax[idx].dni = parsed.dni
    return {
        "passengers": passengers_to_dicts(pax),
        "current_pax_index": idx,
        "last_inbound": "",
        "last_outbound": "",
        "current_step": "PAX_LOOP_DNI",
    }
